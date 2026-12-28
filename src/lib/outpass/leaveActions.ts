"use server";

import { z } from "zod";
import {
  getLeaveApproverUids,
  getLeaveRoute,
  isLeaveApprover,
  type LeaveRoute,
} from "@/lib/academics";
import { getAdminUids } from "@/lib/admin/accounts";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { inPlace, signDecision } from "@/lib/outpass/approvals";
import {
  LEAVE_STEP_LABELS,
  leaveStepOf,
  NEXT_LEAVE_STATUS,
  type LeaveStep,
} from "@/lib/outpass/leave";
import { notifyWardensOfRequest } from "@/lib/outpass/notifyWardens";
import { assertTransition } from "@/lib/outpass/stateMachine";
import type { Outpass, OutpassStatus } from "@/lib/types";
import { getWardenUidsFor } from "@/lib/warden/routing";

// The decisions of the tutor, the Academic Coordinator and the HOD on a leave
// request. See ./leave.ts for the order. The admin can decide in their place,
// which is recorded on the form.

/** Who the signed-in student's leave form will go to. Asked for only when they choose leave. */
export async function getMyLeaveRoute(): Promise<ActionResult<{ route: LeaveRoute }>> {
  const user = await requireRole(["student"]);
  try {
    if (!user.className || !user.year) {
      throw new Error("Your student profile is incomplete. Please contact your warden.");
    }
    return { ok: true, route: await getLeaveRoute(user.className, user.year) };
  } catch (err) {
    return toActionResult(err);
  }
}

const APPROVAL_FIELD: Record<LeaveStep, "tutorApproval" | "acApproval" | "hodApproval"> = {
  tutor: "tutorApproval",
  ac: "acApproval",
  hod: "hodApproval",
};

const decisionSchema = z.object({
  outpassId: z.string().min(1),
  // The step the page was showing. Someone who is both AC and HOD must not
  // approve the second step by pressing the first one's button twice.
  step: z.enum(["tutor", "ac", "hod"]),
  decision: z.enum(["approved", "rejected"]),
  // The reason for rejecting, or the tutor's remarks.
  note: z.string().trim().max(300, "Keep this under 300 letters").default(""),
  parentCalled: z.boolean().default(false),
});

export type LeaveDecisionInput = z.input<typeof decisionSchema>;

export async function decideLeave(input: LeaveDecisionInput): Promise<ActionResult> {
  const user = await requireRole(["tutor", "academic_coordinator", "hod", "admin"]);
  try {
    const { outpassId, step, decision, note, parentCalled } = decisionSchema.parse(input);
    const approved = decision === "approved";
    if (!approved && !note) {
      throw new Error("Give a reason, so that the student knows what to do.");
    }
    if (approved && step === "tutor" && !parentCalled) {
      throw new Error("Call the parent first, then tick the box to confirm it.");
    }
    const signed = await signDecision(user, decision);

    const ref = adminDb.collection("outpasses").doc(outpassId);
    const { before, status } = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("Outpass not found.");
      const outpass = { ...snap.data(), id: snap.id } as Outpass;
      if (leaveStepOf(outpass) !== step) {
        throw new Error("This leave isn't waiting for this approval any more. Refresh the page.");
      }
      const isTheirs = await isLeaveApprover(user, step, outpass);
      if (!isTheirs && !user.roles.includes("admin")) {
        throw new Error(`You are not this student's ${LEAVE_STEP_LABELS[step]}.`);
      }

      // Leave from before the form was added keeps its status when the tutor approves.
      const status: OutpassStatus = approved
        ? (NEXT_LEAVE_STATUS[outpass.status] ?? outpass.status)
        : "CLOSED_REJECTED";
      if (status !== outpass.status) assertTransition(outpass.status, status);
      tx.update(ref, {
        status,
        [APPROVAL_FIELD[step]]: isTheirs ? signed : inPlace(signed, user),
        ...(approved ? {} : { rejectionReason: note }),
        ...(approved && step === "tutor" ? { tutorCalledParentAt: signed.at } : {}),
        ...(approved && step === "tutor" && note ? { tutorRemarks: note } : {}),
        updatedAt: signed.at,
      });
      return { before: outpass, status };
    });

    await tellEveryone(before, step, status, approved ? null : note);
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

const NEXT_PERSON: Partial<Record<OutpassStatus, string>> = {
  PENDING_AC: "It is now with your Academic Coordinator.",
  PENDING_HOD: "It is now with your HOD.",
};

/** Never throws: the decision is already saved. */
async function tellEveryone(
  outpass: Outpass,
  step: LeaveStep,
  status: OutpassStatus,
  reason: string | null
): Promise<void> {
  try {
    const who = LEAVE_STEP_LABELS[step];
    await notifyUser(outpass.studentId, {
      title: reason === null ? `${who} approved your leave` : `${who} rejected your leave`,
      body: reason === null ? (NEXT_PERSON[status] ?? "It is now with your wardens.") : `Reason: ${reason}`,
      data: { url: `/student/pass/${outpass.id}` },
    });
    if (reason !== null) return;

    const { name, hostelId, year, floor } = outpass.studentSnapshot;
    const nextStep = status === "PENDING_AC" ? "ac" : status === "PENDING_HOD" ? "hod" : null;
    if (nextStep) {
      const approvers = await getLeaveApproverUids(nextStep, outpass);
      await notifyUsers(approvers.length > 0 ? approvers : await getAdminUids(), {
        title: "Leave form to approve",
        body: `${name}'s leave form is waiting for the ${LEAVE_STEP_LABELS[nextStep]}`,
        data: { url: `/staff/pass/${outpass.id}` },
      });
    } else if (hostelId) {
      const place = { hostelId, year, floor };
      if (status !== outpass.status) {
        await notifyWardensOfRequest(name, place, true);
      } else if (status === "PARENT_VERIFIED") {
        // Only the tutor was still missing.
        await notifyUsers(await getWardenUidsFor(place, "deputy_warden"), {
          title: "Leave awaiting your approval",
          body: `${name}'s tutor has approved their leave.`,
          data: { url: `/staff/pass/${outpass.id}` },
        });
      }
    }
  } catch (err) {
    console.error("decideLeave: failed to send notifications", err);
  }
}
