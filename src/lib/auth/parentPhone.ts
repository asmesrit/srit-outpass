"use server";

import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getAdminUids } from "@/lib/admin/accounts";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { getUnfinishedPasses } from "@/lib/auth/studentRecords";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { BEFORE_WARDENS } from "@/lib/outpass/leave";
import { coversAllBlocks } from "@/lib/roles";
import { phoneSchema } from "@/lib/studentDetails";
import type { AcademicYear, OutpassStatus, ParentPhoneRequest, UserProfile } from "@/lib/types";
import { getWardenUidsFor, isWardenResponsibleFor } from "@/lib/warden/routing";

// Wardens call the parent's number before a student may leave, so a student
// can't simply change it: the associate warden accepts the new number first. Until
// then the old number stays in use everywhere.

const placeOf = (student: UserProfile) =>
  student.hostelId && student.year
    ? { hostelId: student.hostelId, year: student.year as AcademicYear, floor: student.floor ?? "" }
    : null;

/** The student asks for a new number. Asking again replaces the earlier request. */
export async function requestParentPhoneChange(input: string): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
    if (user.approval) throw new Error("You can change this once your account is approved.");
    const newPhone = phoneSchema("Enter a valid parent phone number").parse(input);
    if (newPhone === user.parentPhone) throw new Error("That is already your parent's number.");
    if (newPhone === user.phone) {
      throw new Error("The parent's number must be different from yours.");
    }
    const waiting = user.parentPhoneRequest;
    if (waiting?.status === "waiting" && waiting.newPhone === newPhone) {
      throw new Error("This number is already waiting for the associate warden.");
    }

    const place = placeOf(user);
    if (!place) throw new Error("Your student profile is incomplete. Please contact your warden.");
    await adminDb.collection("users").doc(user.uid).update({
      parentPhoneRequest: {
        newPhone,
        requestedAt: new Date().toISOString(),
        status: "waiting",
      } satisfies ParentPhoneRequest,
    });

    const associates = await getWardenUidsFor(place, "chief_warden");
    await notifyUsers(associates.length > 0 ? associates : await getAdminUids(), {
      title: "Parent's phone change",
      body: `${user.name} (${user.registerNumber}) asks to change the parent's phone number`,
      // Its own address, so the dashboard is loaded afresh when this is opened.
      data: { url: associates.length > 0 ? "/warden/dashboard?show=phones" : "/staff/students" },
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

const BEFORE_PARENT_CALL: OutpassStatus[] = [...BEFORE_WARDENS, "PENDING_SLOT", "SLOT_ALLOTTED"];

/** Accepts or refuses the request made at `requestedAt`. */
export async function decideParentPhoneChange(
  uid: string,
  requestedAt: string,
  accept: boolean
): Promise<ActionResult> {
  const staff = await requireRole(["chief_warden", "head_warden", "admin"]);
  try {
    const ref = adminDb.collection("users").doc(z.string().min(1).parse(uid));
    const passes = accept ? await getUnfinishedPasses(uid) : [];

    await adminDb.runTransaction(async (tx) => {
      const student = (await tx.get(ref)).data() as UserProfile | undefined;
      const request = student?.parentPhoneRequest;
      // The time shows that the number is still the one on the page.
      if (!student || request?.status !== "waiting" || request.requestedAt !== requestedAt) {
        throw new Error("This has changed since you opened the page. Refresh it and check again.");
      }
      const place = placeOf(student);
      if (
        !coversAllBlocks(staff) &&
        !(place && (await isWardenResponsibleFor(staff.uid, place, "chief_warden")))
      ) {
        throw new Error("You are not the associate warden of this student right now.");
      }
      if (!accept) {
        tx.update(ref, { "parentPhoneRequest.status": "rejected" });
        return;
      }

      const snaps = passes.length > 0 ? await tx.getAll(...passes) : [];
      tx.update(ref, {
        parentPhone: request.newPhone,
        parentPhoneRequest: FieldValue.delete(),
      });
      const updatedAt = new Date().toISOString();
      for (const snap of snaps) {
        // Later than this, the pass records the number that was really called.
        const status = snap.data()?.status as OutpassStatus | undefined;
        if (!status || !BEFORE_PARENT_CALL.includes(status)) continue;
        tx.update(snap.ref, { "studentSnapshot.parentPhone": request.newPhone, updatedAt });
      }
    });

    await notifyUser(uid, {
      title: accept ? "Parent's phone changed" : "Parent's phone not changed",
      body: accept
        ? "The new number was accepted and is now used for your outpasses."
        : "The new number was not accepted. Please speak to the associate warden.",
      data: { url: "/account/profile" },
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
