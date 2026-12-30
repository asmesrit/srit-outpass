"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { formatDateTime, isPastTime } from "@/lib/formatDate";
import { needsTutor } from "@/lib/outpass/leave";
import { assertTransition, canTransition } from "@/lib/outpass/stateMachine";
import { inPlace, signDecision } from "@/lib/outpass/approvals";
import { saveStep } from "@/lib/outpass/saveStep";
import { coversAllBlocks } from "@/lib/roles";
import { getWardenUidsFor, isWardenResponsibleFor } from "@/lib/warden/routing";
import type { StudentPlace, WardenLevel } from "@/lib/warden/coverage";
import { getTutorUidsForClass } from "@/lib/tutor/routing";
import type { Outpass, OutpassStatus, UserProfile } from "@/lib/types";

// Server actions for the deputy warden -> associate warden approval chain, plus
// the slot-allotment and manual-parent-verification steps that precede it.
// Leave comes here after the student's department has approved it: see
// ./leaveActions.ts. The Chief Warden and the admin can do every step for any
// student; other wardens only for their own.
//
// Every function here re-fetches the outpass doc fresh (never trusts
// client-supplied status), validates the requested status jump through
// `assertTransition()`, and re-checks the caller's authorization
// server-side via `isWardenResponsibleFor` — the UI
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
 * Where the student lives, which decides their wardens. It is on the pass
 * itself, and is corrected there when the admin moves a student. Only passes
 * made before the hostel was stored on them need the student's profile.
 */
async function placeOf(outpass: Outpass): Promise<StudentPlace> {
  const s = outpass.studentSnapshot;
  let hostelId = s.hostelId;
  if (!hostelId) {
    const snap = await adminDb.collection("users").doc(outpass.studentId).get();
    hostelId = (snap.data() as UserProfile | undefined)?.hostelId;
  }
  if (!hostelId) throw new Error("Student has no assigned hostel; cannot route this outpass.");
  return { hostelId, year: s.year, floor: s.floor };
}

// Every student of the college on one day.
const MAX_AT_ONCE = 2000;
// How many are saved together. A longer list is saved in several parts.
const GROUP_SIZE = 300;

interface SavedGroup {
  studentIds: string[];
  /** Why some were left out. */
  problem: string;
}

/**
 * Saves a long list part by part, telling each part's students straight away. If
 * a later part fails, the earlier ones stay saved and the message says how many.
 */
async function saveInGroups(
  ids: string[],
  save: (group: string[]) => Promise<SavedGroup>,
  message: Parameters<typeof notifyUsers>[1]
): Promise<number> {
  let saved = 0;
  let problem = "";
  for (let i = 0; i < ids.length; i += GROUP_SIZE) {
    let group: SavedGroup;
    try {
      group = await save(ids.slice(i, i + GROUP_SIZE));
    } catch (err) {
      if (saved === 0) throw err;
      console.error("saveInGroups: a later part failed", err);
      throw new Error(`Saved for ${saved} students, but not for the rest. Refresh the page and do the rest again.`);
    }
    saved += group.studentIds.length;
    problem ||= group.problem;
    if (group.studentIds.length > 0) await notifyUsers([...new Set(group.studentIds)], message);
  }
  if (saved === 0) throw new Error(problem);
  return saved;
}

export type AllotSlotsResult =
  | { ok: true; allotted: number; skipped: number }
  | { ok: false; error: string };

/**
 * Gives one parent-verification call time to one or many students. Either a
 * deputy or an associate warden covering a student may do this. Requests that
 * someone else has dealt with in the meantime are skipped.
 */
export async function allotSlots(
  outpassIds: string[],
  slotDateTime: string
): Promise<AllotSlotsResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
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
    const anyBlock = coversAllBlocks(user);

    const saveGroup = (group: string[]) => adminDb.runTransaction(async (tx) => {
      const snaps = await tx.getAll(...group.map((id) => adminDb.collection("outpasses").doc(id)));
      let problem = "";
      const ready: Outpass[] = [];
      for (const snap of snaps) {
        const outpass = { ...snap.data(), id: snap.id } as Outpass;
        if (!snap.exists || !canTransition(outpass.status, "SLOT_ALLOTTED")) {
          problem ||= "This request isn't waiting for a slot any more. Refresh the page.";
        } else if (!anyBlock && !(await coversStudent(user.uid, outpass))) {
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
    const allotted = await saveInGroups(ids, saveGroup, {
      title: "Verification slot allotted",
      body: `Your parent verification call is scheduled for ${formatDateTime(slot)}.`,
      data: { url: "/student" },
    });
    return { ok: true, allotted, skipped: ids.length - allotted };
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
  const place = await placeOf(outpass);
  for (const level of levels) {
    if (await isWardenResponsibleFor(uid, place, level)) return true;
  }
  return false;
}

/**
 * Records the outcome of the manual parent-verification phone call. Either
 * a deputy warden or an associate warden covering this student's (hostelId,
 * year) may record this.
 */
export async function markVerified(
  outpassId: string,
  decision: "approved" | "declined"
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);

    // Parent verification is the ONLY thing that unblocks the deputy
    // warden — tutor approval never gates this (see stateMachine.ts).
    const target = decision === "declined" ? "PARENT_DECLINED" : "PARENT_VERIFIED";
    assertTransition(outpass.status, target);

    const place = await placeOf(outpass);
    if (!coversAllBlocks(user) && !(await coversStudent(user.uid, outpass))) {
      throw new Error(NOT_ASSIGNED);
    }

    const now = new Date().toISOString();
    let finalStatus: OutpassStatus = target;
    if (decision === "declined") {
      // Validate the full hop (PARENT_DECLINED -> CLOSED_DECLINED) but only
      // ever persist the final resulting status.
      assertTransition("PARENT_DECLINED", "CLOSED_DECLINED");
      finalStatus = "CLOSED_DECLINED";
    }

    await saveStep(outpass, {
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
      // Whoever made the call knows already.
      const deputyWardenUids = (await getWardenUidsFor(place, "deputy_warden")).filter(
        (uid) => uid !== user.uid
      );
      if (deputyWardenUids.length > 0) {
        await notifyUsers(deputyWardenUids, {
          title: "Outpass awaiting your approval",
          body: `${outpass.studentSnapshot.name}'s outpass is awaiting deputy warden approval.`,
          data: { url: "/warden/dashboard" },
        });
      }
      // Remind the tutor if leave is still waiting for them.
      if (needsTutor(outpass)) {
        const { className, year } = outpass.studentSnapshot;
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

/**
 * Deputy warden's approval step. Caller must be assigned to this student's
 * (hostelId, year) at the deputy_warden level.
 */
export async function approveAsDeputyWarden(
  outpassId: string,
  remarks = ""
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "head_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    const place = await placeOf(outpass);

    const isTheirs = await isWardenResponsibleFor(user.uid, place, "deputy_warden");
    if (!isTheirs && !coversAllBlocks(user)) {
      throw new Error(NOT_ASSIGNED);
    }

    assertTransition(outpass.status, "DEPUTY_WARDEN_APPROVED");

    // A class nobody is assigned to would otherwise be stuck for good.
    if (needsTutor(outpass)) {
      const { className, year } = outpass.studentSnapshot;
      if ((await getTutorUidsForClass(className, year)).length > 0) {
        throw new Error("This is a leave request. The class tutor has to approve it first.");
      }
    }

    const approval = await signDecision(user);

    await saveStep(outpass, {
      status: "DEPUTY_WARDEN_APPROVED",
      deputyWardenApproval: isTheirs ? approval : inPlace(approval, user),
      updatedAt: approval.at,
      ...(remarks.trim() ? { deputyWardenRemarks: remarks.trim().slice(0, 300) } : {}),
    });

    await notifyUser(outpass.studentId, {
      title: "Deputy warden approved",
      body: "Your outpass was approved by the deputy warden. Awaiting associate warden approval.",
      data: { url: "/student" },
    });

    const associateUids = await getWardenUidsFor(place, "chief_warden");
    if (associateUids.length > 0) {
      await notifyUsers(associateUids, {
        title: "Outpass awaiting your approval",
        body: `${outpass.studentSnapshot.name}'s outpass is awaiting associate warden approval.`,
        data: { url: "/warden/dashboard" },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Associate warden's final sign-off. This is the last step of the digital
 * approval chain — on approval the outpass jumps straight to PASS_ISSUED.
 * Caller must be assigned to this student's (hostelId, year) at the
 * chief_warden level.
 */
export async function approveAsAssociateWarden(outpassId: string): Promise<ActionResult> {
  const user = await requireRole(["chief_warden", "head_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    const place = await placeOf(outpass);

    const isTheirs = await isWardenResponsibleFor(user.uid, place, "chief_warden");
    if (!isTheirs && !coversAllBlocks(user)) {
      throw new Error(NOT_ASSIGNED);
    }

    assertTransition(outpass.status, "CHIEF_WARDEN_APPROVED");
    assertTransition("CHIEF_WARDEN_APPROVED", "PASS_ISSUED");

    const approval = await signDecision(user);

    await saveStep(outpass, {
      status: "PASS_ISSUED",
      chiefWardenApproval: isTheirs ? approval : inPlace(approval, user),
      updatedAt: approval.at,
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
 * The associate warden's final sign-off on many requests at once. The page sends
 * the requests it was showing, so one that arrives meanwhile is never approved
 * unseen. Requests that someone else has dealt with are skipped.
 */
export async function approveManyAsAssociateWarden(outpassIds: string[]): Promise<ApproveManyResult> {
  const user = await requireRole(["chief_warden", "head_warden", "admin"]);
  try {
    const ids = [...new Set(outpassIds)];
    if (ids.length === 0) throw new Error("Choose at least one student.");
    if (ids.length > MAX_AT_ONCE) {
      throw new Error(`Choose ${MAX_AT_ONCE} students or fewer at a time.`);
    }
    const approval = await signDecision(user);
    const anyBlock = coversAllBlocks(user);

    const saveGroup = (group: string[]) => adminDb.runTransaction(async (tx) => {
      const snaps = await tx.getAll(...group.map((id) => adminDb.collection("outpasses").doc(id)));
      let problem = "";
      const ready: { outpass: Outpass; isTheirs: boolean }[] = [];
      for (const snap of snaps) {
        const outpass = { ...snap.data(), id: snap.id } as Outpass;
        if (!snap.exists || !canTransition(outpass.status, "CHIEF_WARDEN_APPROVED")) {
          problem ||= "These requests aren't waiting for approval any more. Refresh the page.";
          continue;
        }
        const isTheirs = await coversStudent(user.uid, outpass, ["chief_warden"]);
        if (isTheirs || anyBlock) ready.push({ outpass, isTheirs });
        else problem ||= NOT_ASSIGNED;
      }
      assertTransition("CHIEF_WARDEN_APPROVED", "PASS_ISSUED");
      for (const { outpass, isTheirs } of ready) {
        tx.update(adminDb.collection("outpasses").doc(outpass.id), {
          status: "PASS_ISSUED",
          chiefWardenApproval: isTheirs ? approval : inPlace(approval, user),
          updatedAt: approval.at,
        });
      }
      return { studentIds: ready.map((r) => r.outpass.studentId), problem };
    });
    const approved = await saveInGroups(ids, saveGroup, {
      title: "Outpass approved!",
      body: "Your outpass is approved! Download your pass.",
      data: { url: "/student" },
    });
    return { ok: true, approved, skipped: ids.length - approved };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
    };
  }
}
