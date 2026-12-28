"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { formatDateTime, isPastTime } from "@/lib/formatDate";
import { needsTutor } from "@/lib/outpass/leave";
import { assertTransition, canTransition } from "@/lib/outpass/stateMachine";
import { signatureForSigning } from "@/lib/signatures";
import { getWardenUidsFor, isWardenResponsibleFor } from "@/lib/warden/routing";
import type { WardenLevel } from "@/lib/warden/coverage";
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

// Enough for a whole hostel leaving on one day. Each transaction may change 500.
const MAX_AT_ONCE = 300;

export type AllotSlotsResult =
  | { ok: true; allotted: number; skipped: number }
  | { ok: false; error: string };

/**
 * Gives one parent-verification call time to one or many students. Either a
 * deputy or a chief warden covering a student may do this. Requests that
 * someone else has dealt with in the meantime are skipped.
 */
export async function allotSlots(
  outpassIds: string[],
  slotDateTime: string
): Promise<AllotSlotsResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "admin"]);
  try {
    const ids = [...new Set(outpassIds)];
    if (ids.length === 0) throw new Error("Choose at least one student.");
    if (ids.length > MAX_AT_ONCE) {
      throw new Error(`Choose ${MAX_AT_ONCE} students or fewer at a time.`);
    }
    if (Number.isNaN(Date.parse(slotDateTime))) throw new Error("Please choose a date and time.");
    if (isPastTime(slotDateTime)) {
      throw new Error("That time has already gone. Choose a time from now onwards.");
    }
    const slot = new Date(slotDateTime).toISOString();
    const isAdmin = user.roles.includes("admin");

    const { studentIds, problem } = await adminDb.runTransaction(async (tx) => {
      const snaps = await tx.getAll(...ids.map((id) => adminDb.collection("outpasses").doc(id)));
      let problem = "";
      const ready: Outpass[] = [];
      for (const snap of snaps) {
        const outpass = { ...snap.data(), id: snap.id } as Outpass;
        if (!snap.exists || !canTransition(outpass.status, "SLOT_ALLOTTED")) {
          problem ||= "This request isn't waiting for a slot any more. Refresh the page.";
        } else if (!isAdmin && !(await coversStudent(user.uid, outpass))) {
          problem ||= NOT_ASSIGNED;
        } else {
          ready.push(outpass);
        }
      }
      const now = new Date().toISOString();
      for (const outpass of ready) {
        tx.update(adminDb.collection("outpasses").doc(outpass.id), {
          status: "SLOT_ALLOTTED",
          slotAllottedBy: user.uid,
          slotAllottedAt: now,
          verificationSlotDateTime: slot,
          updatedAt: now,
        });
      }
      return { studentIds: ready.map((o) => o.studentId), problem };
    });
    if (studentIds.length === 0) throw new Error(problem);

    await notifyUsers([...new Set(studentIds)], {
      title: "Verification slot allotted",
      body: `Your parent verification call is scheduled for ${formatDateTime(slot)}.`,
      data: { url: "/student" },
    });
    return { ok: true, allotted: studentIds.length, skipped: ids.length - studentIds.length };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
    };
  }
}

const NOT_ASSIGNED = "You are not assigned to this student's hostel, year or floor right now.";

/** Whether this warden looks after the student, at any of the given levels. */
async function coversStudent(
  uid: string,
  outpass: Outpass,
  levels: WardenLevel[] = ["deputy_warden", "chief_warden"]
): Promise<boolean> {
  const s = outpass.studentSnapshot;
  // Only passes made before the hostel was stored on them need the profile.
  const hostelId = s.hostelId ?? (await getStudentProfile(outpass.studentId)).hostelId;
  if (!hostelId) return false;
  const place = { hostelId, year: s.year, floor: s.floor };
  for (const level of levels) {
    if (await isWardenResponsibleFor(uid, place, level)) return true;
  }
  return false;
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

    // Parent verification is the ONLY thing that unblocks the deputy
    // warden — tutor approval never gates this (see stateMachine.ts).
    const target = decision === "declined" ? "PARENT_DECLINED" : "PARENT_VERIFIED";
    assertTransition(outpass.status, target);

    const student = await getStudentProfile(outpass.studentId);
    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this outpass.");
    }
    const place = { hostelId, year, floor: outpass.studentSnapshot.floor };

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, place, "deputy_warden")) ||
      (await isWardenResponsibleFor(user.uid, place, "chief_warden"));
    if (!responsible) {
      throw new Error(NOT_ASSIGNED);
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
      // Parent verification alone unblocks the deputy warden now — notify
      // them right away, regardless of whether the tutor has signed yet.
      await notifyUser(outpass.studentId, {
        title: "Parent verified",
        body: "Your parent verification is complete. Awaiting deputy warden approval.",
        data: { url: "/student" },
      });
      const deputyWardenUids = await getWardenUidsFor(place, "deputy_warden");
      if (deputyWardenUids.length > 0) {
        await notifyUsers(deputyWardenUids, {
          title: "Outpass awaiting your approval",
          body: `${outpass.studentSnapshot.name}'s outpass is awaiting deputy warden approval.`,
          data: { url: "/warden/dashboard" },
        });
      }
      // Remind the tutor if leave is still waiting for them.
      if (needsTutor(outpass)) {
        const className = student.className ?? outpass.studentSnapshot.className;
        const tutorUids = await getTutorUidsForClass(className, year);
        if (tutorUids.length > 0) {
          await notifyUsers(tutorUids, {
            title: "Leave awaiting your approval",
            body: `${outpass.studentSnapshot.name}'s leave is awaiting your approval.`,
            data: { url: `/staff/pass/${outpassId}` },
          });
        }
      }
    } else {
      await notifyUser(outpass.studentId, {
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
 * Only leave needs a tutor. Approving records `tutorApproval` at any point
 * before the deputy warden has acted, without moving the main `status`; the
 * deputy warden waits for it. Rejecting closes the whole request.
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

    if (!outpass.isLeave) {
      throw new Error("Only leave needs a tutor's approval.");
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
      signatureUrl: await signatureForSigning(user),
    };

    const newStatus: OutpassStatus | null = decision === "rejected" ? "CLOSED_REJECTED" : null;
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
      // The parent was reached first, so the deputy warden was waiting for this.
      if (outpass.status === "PARENT_VERIFIED" && student.hostelId) {
        const place = { hostelId: student.hostelId, year, floor: outpass.studentSnapshot.floor };
        await notifyUsers(await getWardenUidsFor(place, "deputy_warden"), {
          title: "Leave awaiting your approval",
          body: `${outpass.studentSnapshot.name}'s tutor has approved their leave.`,
          data: { url: `/staff/pass/${outpassId}` },
        });
      }
      await notifyUser(outpass.studentId, {
        title: "Tutor approved",
        body: "Your tutor approved your outpass.",
        data: { url: "/student" },
      });
    } else {
      await notifyUser(outpass.studentId, {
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
    const place = { hostelId, year, floor: outpass.studentSnapshot.floor };

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, place, "deputy_warden"));
    if (!responsible) {
      throw new Error(NOT_ASSIGNED);
    }

    if (!user.signatureUrl) {
      throw new Error("Please set up your signature first.");
    }

    assertTransition(outpass.status, "DEPUTY_WARDEN_APPROVED");

    // A class nobody is assigned to would otherwise be stuck for good.
    if (needsTutor(outpass)) {
      const className = student.className ?? outpass.studentSnapshot.className;
      if ((await getTutorUidsForClass(className, year)).length > 0) {
        throw new Error("This is a leave request. The class tutor has to approve it first.");
      }
    }

    const now = new Date().toISOString();
    const approvalRecord: ApprovalRecord = {
      by: user.uid,
      at: now,
      decision: "approved",
      signatureUrl: await signatureForSigning(user),
    };

    await adminDb.collection("outpasses").doc(outpassId).update({
      status: "DEPUTY_WARDEN_APPROVED",
      deputyWardenApproval: approvalRecord,
      updatedAt: now,
      ...(remarks ? { deputyWardenRemarks: remarks } : {}),
    });

    await notifyUser(outpass.studentId, {
      title: "Deputy warden approved",
      body: "Your outpass was approved by the deputy warden. Awaiting chief warden approval.",
      data: { url: "/student" },
    });

    const chiefWardenUids = await getWardenUidsFor(place, "chief_warden");
    if (chiefWardenUids.length > 0) {
      await notifyUsers(chiefWardenUids, {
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
    const place = { hostelId, year, floor: outpass.studentSnapshot.floor };

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, place, "chief_warden"));
    if (!responsible) {
      throw new Error(NOT_ASSIGNED);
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
      signatureUrl: await signatureForSigning(user),
    };

    await adminDb.collection("outpasses").doc(outpassId).update({
      status: "PASS_ISSUED",
      chiefWardenApproval: approvalRecord,
      updatedAt: now,
      ...(remarks ? { chiefWardenRemarks: remarks } : {}),
    });

    await notifyUser(outpass.studentId, {
      title: "Outpass approved!",
      body: "Your outpass is approved! Download your pass.",
      data: { url: "/student" },
    });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

export type ApproveManyResult =
  | { ok: true; approved: number; skipped: number }
  | { ok: false; error: string };

/**
 * The chief warden's final sign-off on many requests at once. The page sends
 * the requests it was showing, so one that arrives meanwhile is never approved
 * unseen. Requests that someone else has dealt with are skipped.
 */
export async function approveManyAsChiefWarden(outpassIds: string[]): Promise<ApproveManyResult> {
  const user = await requireRole(["chief_warden", "admin"]);
  try {
    const ids = [...new Set(outpassIds)];
    if (ids.length === 0) throw new Error("Choose at least one student.");
    if (ids.length > MAX_AT_ONCE) {
      throw new Error(`Choose ${MAX_AT_ONCE} students or fewer at a time.`);
    }
    const signatureUrl = await signatureForSigning(user);
    const isAdmin = user.roles.includes("admin");

    const { studentIds, problem } = await adminDb.runTransaction(async (tx) => {
      const snaps = await tx.getAll(...ids.map((id) => adminDb.collection("outpasses").doc(id)));
      let problem = "";
      const ready: Outpass[] = [];
      for (const snap of snaps) {
        const outpass = { ...snap.data(), id: snap.id } as Outpass;
        if (!snap.exists || !canTransition(outpass.status, "CHIEF_WARDEN_APPROVED")) {
          problem ||= "These requests aren't waiting for approval any more. Refresh the page.";
        } else if (!isAdmin && !(await coversStudent(user.uid, outpass, ["chief_warden"]))) {
          problem ||= NOT_ASSIGNED;
        } else {
          ready.push(outpass);
        }
      }
      assertTransition("CHIEF_WARDEN_APPROVED", "PASS_ISSUED");
      const now = new Date().toISOString();
      const approval: ApprovalRecord = { by: user.uid, at: now, decision: "approved", signatureUrl };
      for (const outpass of ready) {
        tx.update(adminDb.collection("outpasses").doc(outpass.id), {
          status: "PASS_ISSUED",
          chiefWardenApproval: approval,
          updatedAt: now,
        });
      }
      return { studentIds: ready.map((o) => o.studentId), problem };
    });
    if (studentIds.length === 0) throw new Error(problem);

    await notifyUsers([...new Set(studentIds)], {
      title: "Outpass approved!",
      body: "Your outpass is approved! Download your pass.",
      data: { url: "/student" },
    });
    return { ok: true, approved: studentIds.length, skipped: ids.length - studentIds.length };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
    };
  }
}
