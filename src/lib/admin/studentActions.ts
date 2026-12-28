"use server";

import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { getManagedBlockIds, managesBlock, notifyApprovers } from "@/lib/auth/studentApproval";
import {
  asProfileUpdate,
  checkStudentDetails,
  getUnfinishedPasses,
  preparePersonalEmail,
} from "@/lib/auth/studentRecords";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUser } from "@/lib/notifications";
import type { StudentDetailsInput } from "@/lib/studentDetails";
import type { StudentApproval, UserProfile } from "@/lib/types";

// Approving, rejecting and correcting students, for the admin and the Chief
// Warden, and for deputy wardens within their own blocks.

const NOT_YOURS = "You can only do this for students in your own block.";

/** Approves or rejects the details that were sent at `submittedAt`. */
async function decide(
  uid: string,
  submittedAt: string,
  change: (now: string, staffUid: string) => Record<string, unknown>
): Promise<void> {
  const staff = await requireRole(["admin", "head_warden", "deputy_warden"]);
  const blockIds = await getManagedBlockIds(staff);
  const ref = adminDb.collection("users").doc(z.string().min(1).parse(uid));
  await adminDb.runTransaction(async (tx) => {
    const student = (await tx.get(ref)).data() as UserProfile | undefined;
    if (!student) throw new Error("That student no longer exists. Refresh the page.");
    if (!managesBlock(blockIds, student.hostelId)) throw new Error(NOT_YOURS);
    // The time shows that nobody decided, and nothing was sent again, since the
    // page was opened.
    if (student.approval?.status !== "waiting" || student.approval.submittedAt !== submittedAt) {
      throw new Error("This has changed since you opened the page. Refresh it and check again.");
    }
    tx.update(ref, change(new Date().toISOString(), staff.uid));
  });
}

export async function approveStudent(uid: string, submittedAt: string): Promise<ActionResult> {
  await requireRole(["admin", "head_warden", "deputy_warden"]);
  try {
    await decide(uid, submittedAt, (now, staffUid) => ({
      approval: FieldValue.delete(),
      approvedBy: staffUid,
      approvedAt: now,
    }));
    await notifyUser(uid, {
      title: "You're approved",
      body: "Your details were approved. You can now request outpasses.",
      data: { url: "/student" },
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

const reasonSchema = z
  .string()
  .trim()
  .min(1, "Tell the student what to correct")
  .max(300, "Keep the reason under 300 letters");

export async function rejectStudent(
  uid: string,
  submittedAt: string,
  reasonText: string
): Promise<ActionResult> {
  await requireRole(["admin", "head_warden", "deputy_warden"]);
  try {
    const reason = reasonSchema.parse(reasonText);
    await decide(uid, submittedAt, () => ({
      approval: { status: "rejected", submittedAt, reason } satisfies StudentApproval,
    }));
    await notifyUser(uid, {
      title: "Please correct your details",
      body: reason,
      data: { url: "/student" },
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Corrects a student's details, whether or not they are approved yet. The
 * copies on their unfinished requests are corrected too, so those move to the
 * right warden and tutor.
 */
export async function correctStudent(
  uid: string,
  input: StudentDetailsInput
): Promise<ActionResult> {
  const staff = await requireRole(["admin", "head_warden", "deputy_warden"]);
  try {
    const ref = adminDb.collection("users").doc(z.string().min(1).parse(uid));
    const [blockIds, { details, hostel }, passes] = await Promise.all([
      getManagedBlockIds(staff),
      checkStudentDetails(input, uid),
      getUnfinishedPasses(uid),
    ]);

    const movedWhileWaiting = await adminDb.runTransaction(async (tx) => {
      const student = (await tx.get(ref)).data() as UserProfile | undefined;
      if (!student?.roles.includes("student")) {
        throw new Error("Only a student's details can be corrected here.");
      }
      if (!managesBlock(blockIds, student.hostelId)) throw new Error(NOT_YOURS);
      const moved = student.hostelId !== hostel.id;
      // Someone waiting may have picked the wrong block: the right block's
      // deputy warden then approves them. An approved student has no such check.
      if (moved && !student.approval && !managesBlock(blockIds, hostel.id)) {
        throw new Error("Only the admin can move a student to a block that isn't yours.");
      }
      const reserveEmail = await preparePersonalEmail(
        tx,
        uid,
        details.personalEmail,
        student.personalEmail
      );

      tx.update(ref, {
        ...asProfileUpdate(details),
        // Settled by hand, so an open request for another number is over.
        ...(details.parentPhone !== student.parentPhone
          ? { parentPhoneRequest: FieldValue.delete() }
          : {}),
      });
      reserveEmail();
      const { name, registerNumber, className, year, roomNo, floor, parentPhone } = details;
      const copy = {
        name,
        registerNumber,
        className,
        year,
        roomNo,
        floor,
        parentPhone,
        hostelId: hostel.id,
        hostelName: hostel.name,
      };
      const updatedAt = new Date().toISOString();
      for (const pass of passes) {
        tx.update(pass, {
          ...Object.fromEntries(
            Object.entries(copy).map(([field, value]) => [`studentSnapshot.${field}`, value])
          ),
          updatedAt,
        });
      }
      return moved && student.approval?.status === "waiting";
    });

    if (movedWhileWaiting) await notifyApprovers(details.name, details);
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}