"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { sendPushToUser, sendPushToUsers } from "@/lib/notifications";
import { assertTransition } from "@/lib/outpass/stateMachine";
import { getWardenUidsFor, isWardenResponsibleFor } from "@/lib/warden/routing";
import { getTutorUidsForClass, isTutorResponsibleFor } from "@/lib/tutor/routing";
import type {
  AcademicYear,
  ApprovalRecord,
  Outpass,
  OutpassStatus,
  UserProfile,
} from "@/lib/types";

// Server actions for the tutor -> deputy warden -> chief warden digital
// approval chain, plus the deputy-warden-only slot-allotment and
// manual-parent-verification steps that precede it.
//
// Every function here re-fetches the outpass doc fresh (never trusts
// client-supplied status), validates the requested status jump through
// `assertTransition()`, and re-checks the caller's authorization
// server-side via `isWardenResponsibleFor` / tutor-id matching — the UI
// only ever hides buttons for UX, it never gates anything on its own.
//
// Every exported action returns an `{ ok: true } | { ok: false; error }`
// result instead of throwing. Next.js redacts the message of any error that
// escapes a Server Action in production (replaced with a generic
// "Minified React error" + digest, visible only in server logs) — so a
// validation failure like "please set up your signature first" would
// otherwise crash the whole page instead of showing a friendly inline
// message. `requireRole()` is always called OUTSIDE the try/catch so its
// redirect-to-/login (itself implemented via a thrown Next.js redirect
// signal) is never accidentally swallowed by our own catch block.

export type ActionResult = { ok: true } | { ok: false; error: string };

function toActionResult(err: unknown): ActionResult {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

async function getOutpassOrThrow(outpassId: string): Promise<Outpass> {
  const ref = adminDb.collection("outpasses").doc(outpassId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new Error("Outpass not found.");
  }
  return { id: snap.id, ...snap.data() } as Outpass;
}

/**
 * Looks up the student's current `hostelId`/`year`/`className` from their
 * `users/{uid}` profile. `studentSnapshot` on the outpass only stores
 * `hostelName` (not `hostelId`), so this extra read is required for any
 * warden/tutor-routing check or notification fan-out.
 */
async function getStudentProfile(studentId: string): Promise<UserProfile> {
  const snap = await adminDb.collection("users").doc(studentId).get();
  if (!snap.exists) {
    throw new Error("Student profile not found.");
  }
  return snap.data() as UserProfile;
}

/**
 * Allots the parent-verification call slot. Either a deputy warden or a
 * chief warden covering this student's (hostelId, year) may do this.
 */
export async function allotSlot(
  outpassId: string,
  slotDateTime: string
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);

    assertTransition(outpass.status, "SLOT_ALLOTTED");

    const student = await getStudentProfile(outpass.studentId);
    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this outpass.");
    }

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "deputy_warden")) ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "chief_warden"));
    if (!responsible) {
      throw new Error("You are not assigned to this student's hostel/year.");
    }

    const now = new Date().toISOString();
    await adminDb.collection("outpasses").doc(outpassId).update({
      status: "SLOT_ALLOTTED",
      slotAllottedBy: user.uid,
      slotAllottedAt: now,
      verificationSlotDateTime: slotDateTime,
      updatedAt: now,
    });

    await sendPushToUser(outpass.studentId, {
      title: "Verification slot allotted",
      body: `Your verification slot is ${slotDateTime}`,
      data: { url: "/student" },
    });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Records the outcome of the manual parent-verification phone call. Either
 * a deputy warden or a chief warden covering this student's (hostelId,
 * year) may record this.
 */
export async function markVerified(
  outpassId: string,
  decision: "approved" | "declined"
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);

    const tutorAlreadyApproved = outpass.tutorApproval?.decision === "approved";
    // Tutor approval and parent verification are independent tracks (see
    // stateMachine.ts) — if the tutor already approved, this call finishes
    // both tracks at once and jumps straight to TUTOR_APPROVED instead of
    // stopping at the PARENT_VERIFIED waypoint.
    const target =
      decision === "declined"
        ? "PARENT_DECLINED"
        : tutorAlreadyApproved
          ? "TUTOR_APPROVED"
          : "PARENT_VERIFIED";
    assertTransition(outpass.status, target);

    const student = await getStudentProfile(outpass.studentId);
    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this outpass.");
    }

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "deputy_warden")) ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "chief_warden"));
    if (!responsible) {
      throw new Error("You are not assigned to this student's hostel/year.");
    }

    const now = new Date().toISOString();
    let finalStatus = target;
    if (decision === "declined") {
      // Validate the full hop (PARENT_DECLINED -> CLOSED_DECLINED) but only
      // ever persist the final resulting status.
      assertTransition("PARENT_DECLINED", "CLOSED_DECLINED");
      finalStatus = "CLOSED_DECLINED";
    }

    await adminDb
      .collection("outpasses")
      .doc(outpassId)
      .update({
        status: finalStatus,
        verification: {
          ...outpass.verification,
          verifiedBy: user.uid,
          verifiedAt: now,
          parentResponse: decision === "approved" ? "approved" : "declined",
        },
        updatedAt: now,
      });

    if (decision === "approved") {
      if (tutorAlreadyApproved) {
        await sendPushToUser(outpass.studentId, {
          title: "Parent verified",
          body: "Your tutor and parent have both approved. Awaiting deputy warden approval.",
          data: { url: "/student" },
        });
        const deputyWardenUids = await getWardenUidsFor(hostelId, year, "deputy_warden");
        if (deputyWardenUids.length > 0) {
          await sendPushToUsers(deputyWardenUids, {
            title: "Outpass awaiting your approval",
            body: `${outpass.studentSnapshot.name}'s outpass is awaiting deputy warden approval.`,
            data: { url: "/warden/dashboard" },
          });
        }
      } else {
        await sendPushToUser(outpass.studentId, {
          title: "Parent verified",
          body: "Your parent verification is complete. Awaiting tutor approval.",
          data: { url: "/student" },
        });
        const className = student.className ?? outpass.studentSnapshot.className;
        const tutorUids = await getTutorUidsForClass(className, year);
        if (tutorUids.length > 0) {
          await sendPushToUsers(tutorUids, {
            title: "Outpass awaiting your approval",
            body: `${outpass.studentSnapshot.name}'s outpass is awaiting tutor approval.`,
            data: { url: "/tutor/queue" },
          });
        }
      }
    } else {
      await sendPushToUser(outpass.studentId, {
        title: "Parent declined",
        body: "Your parent did not verify this outpass request. It has been closed.",
        data: { url: "/student" },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// Statuses in which the tutor still has an open decision to make. The
// tutor can act on a request the moment it's submitted — they don't wait
// on the warden's slot allotment or parent-verification call.
const TUTOR_ACTIONABLE_STATUSES: OutpassStatus[] = [
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
];

/**
 * Tutor's approval/rejection step. Only the tutor assigned to this
 * student's (className, year) — via the `tutorAssignments` collection,
 * see src/lib/tutor/routing.ts — may act, verified server-side here.
 *
 * Tutor approval and parent verification (the warden's telephonic check)
 * are independent tracks — the tutor can sign before or after the parent
 * is verified. If the parent track isn't done yet, this only records
 * `tutorApproval` and leaves `status` untouched; `markVerified()` is what
 * advances `status` to TUTOR_APPROVED once both tracks are complete.
 */
export async function approveAsTutor(
  outpassId: string,
  decision: "approved" | "rejected",
  remarks?: string
): Promise<ActionResult> {
  const user = await requireRole(["tutor", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    const student = await getStudentProfile(outpass.studentId);

    const className = student.className ?? outpass.studentSnapshot.className;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    const isAdmin = user.roles.includes("admin");
    if (!isAdmin && !(await isTutorResponsibleFor(user.uid, className, year))) {
      throw new Error("You are not the assigned tutor for this student.");
    }

    if (outpass.tutorApproval) {
      throw new Error("You have already reviewed this outpass.");
    }

    if (!TUTOR_ACTIONABLE_STATUSES.includes(outpass.status)) {
      throw new Error("This outpass is not awaiting tutor approval.");
    }

    if (!user.signatureUrl) {
      throw new Error("Please set up your signature first.");
    }

    const now = new Date().toISOString();
    const approvalRecord: ApprovalRecord = {
      by: user.uid,
      at: now,
      decision,
      signatureUrl: user.signatureUrl,
    };

    const parentAlreadyVerified = outpass.verification?.parentResponse === "approved";
    const willAdvance = decision === "approved" && parentAlreadyVerified;
    const newStatus: OutpassStatus | null =
      decision === "rejected" ? "CLOSED_REJECTED" : willAdvance ? "TUTOR_APPROVED" : null;

    if (newStatus) {
      assertTransition(outpass.status, newStatus);
    }

    await adminDb
      .collection("outpasses")
      .doc(outpassId)
      .update({
        tutorApproval: approvalRecord,
        updatedAt: now,
        ...(newStatus ? { status: newStatus } : {}),
        ...(remarks ? { tutorRemarks: remarks } : {}),
      });

    if (decision === "approved") {
      if (willAdvance) {
        await sendPushToUser(outpass.studentId, {
          title: "Tutor approved",
          body: "Your tutor and parent have both approved. Awaiting deputy warden approval.",
          data: { url: "/student" },
        });

        const hostelId = student.hostelId;
        const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
        if (hostelId) {
          const deputyWardenUids = await getWardenUidsFor(hostelId, year, "deputy_warden");
          if (deputyWardenUids.length > 0) {
            await sendPushToUsers(deputyWardenUids, {
              title: "Outpass awaiting your approval",
              body: `${outpass.studentSnapshot.name}'s outpass is awaiting deputy warden approval.`,
              data: { url: "/warden/dashboard" },
            });
          }
        }
      } else {
        await sendPushToUser(outpass.studentId, {
          title: "Tutor approved",
          body: "Your tutor approved your outpass. Awaiting parent verification by the warden.",
          data: { url: "/student" },
        });
      }
    } else {
      await sendPushToUser(outpass.studentId, {
        title: "Tutor rejected",
        body: "Your tutor rejected your outpass request. It has been closed.",
        data: { url: "/student" },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Deputy warden's approval step. Caller must be assigned to this student's
 * (hostelId, year) at the deputy_warden level.
 */
export async function approveAsDeputyWarden(
  outpassId: string,
  remarks?: string
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    const student = await getStudentProfile(outpass.studentId);

    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this outpass.");
    }

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "deputy_warden"));
    if (!responsible) {
      throw new Error("You are not assigned to this student's hostel/year.");
    }

    if (!user.signatureUrl) {
      throw new Error("Please set up your signature first.");
    }

    assertTransition(outpass.status, "DEPUTY_WARDEN_APPROVED");

    const now = new Date().toISOString();
    const approvalRecord: ApprovalRecord = {
      by: user.uid,
      at: now,
      decision: "approved",
      signatureUrl: user.signatureUrl,
    };

    await adminDb.collection("outpasses").doc(outpassId).update({
      status: "DEPUTY_WARDEN_APPROVED",
      deputyWardenApproval: approvalRecord,
      updatedAt: now,
      ...(remarks ? { deputyWardenRemarks: remarks } : {}),
    });

    await sendPushToUser(outpass.studentId, {
      title: "Deputy warden approved",
      body: "Your outpass was approved by the deputy warden. Awaiting chief warden approval.",
      data: { url: "/student" },
    });

    const chiefWardenUids = await getWardenUidsFor(hostelId, year, "chief_warden");
    if (chiefWardenUids.length > 0) {
      await sendPushToUsers(chiefWardenUids, {
        title: "Outpass awaiting your approval",
        body: `${outpass.studentSnapshot.name}'s outpass is awaiting chief warden approval.`,
        data: { url: "/warden/dashboard" },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Chief warden's final sign-off. This is the last step of the digital
 * approval chain — on approval the outpass jumps straight to PASS_ISSUED.
 * Caller must be assigned to this student's (hostelId, year) at the
 * chief_warden level.
 */
export async function approveAsChiefWarden(
  outpassId: string,
  remarks?: string
): Promise<ActionResult> {
  const user = await requireRole(["chief_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    const student = await getStudentProfile(outpass.studentId);

    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this outpass.");
    }

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "chief_warden"));
    if (!responsible) {
      throw new Error("You are not assigned to this student's hostel/year.");
    }

    if (!user.signatureUrl) {
      throw new Error("Please set up your signature first.");
    }

    assertTransition(outpass.status, "CHIEF_WARDEN_APPROVED");
    assertTransition("CHIEF_WARDEN_APPROVED", "PASS_ISSUED");

    const now = new Date().toISOString();
    const approvalRecord: ApprovalRecord = {
      by: user.uid,
      at: now,
      decision: "approved",
      signatureUrl: user.signatureUrl,
    };

    await adminDb.collection("outpasses").doc(outpassId).update({
      status: "PASS_ISSUED",
      chiefWardenApproval: approvalRecord,
      updatedAt: now,
      ...(remarks ? { chiefWardenRemarks: remarks } : {}),
    });

    await sendPushToUser(outpass.studentId, {
      title: "Outpass approved!",
      body: "Your outpass is approved! Download your pass.",
      data: { url: "/student" },
    });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
