"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { saveStep } from "@/lib/outpass/saveStep";
import { notifyUser } from "@/lib/notifications";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { needsTutor } from "@/lib/outpass/leave";
import { inPlace, signDecision } from "@/lib/outpass/approvals";
import type { Outpass } from "@/lib/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

function toActionResult(err: unknown): ActionResult {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

const ALREADY_ISSUED_OR_LATER: Outpass["status"][] = [
  "PASS_ISSUED",
  "OUT",
  "RETURNED",
  "CLOSED_COMPLETED",
  "OVERDUE",
];

/**
 * Admin's one-click override: walks whatever's left of the approval chain
 * straight to PASS_ISSUED in a single call, instead of the granular
 * per-step actions (allotSlots/markVerified/decideLeave/
 * approveAsDeputyWarden/approveAsAssociateWarden — all of which admin is also
 * independently authorized to use one at a time, see wardenActions.ts and
 * leaveActions.ts).
 * Any step not already recorded is attributed to the admin's own uid +
 * signature, clearly marked as an override rather than a real
 * tutor/warden/parent action.
 */
export async function adminOverrideApprove(outpassId: string): Promise<ActionResult> {
  const user = await requireRole(["admin"]);
  try {
    const ref = adminDb.collection("outpasses").doc(outpassId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new Error("Outpass not found.");
    }
    const outpass = { id: snap.id, ...snap.data() } as Outpass;

    if (isTerminalStatus(outpass.status)) {
      throw new Error("This outpass is already closed and can't be fast-tracked.");
    }
    if (ALREADY_ISSUED_OR_LATER.includes(outpass.status)) {
      throw new Error("This pass has already been issued.");
    }

    const adminApproval = inPlace(await signDecision(user), user);
    const now = adminApproval.at;

    const updates: Record<string, unknown> = {
      status: "PASS_ISSUED",
      updatedAt: now,
    };

    if (!outpass.slotAllottedAt) {
      updates.slotAllottedBy = user.uid;
      updates.slotAllottedAt = now;
      updates.verificationSlotDateTime = now;
    }
    if (outpass.verification?.parentResponse !== "approved") {
      updates.verification = {
        mode: "manual_call",
        verifiedBy: user.uid,
        verifiedAt: now,
        parentResponse: "approved",
      };
    }
    if (needsTutor(outpass)) {
      updates.tutorApproval = adminApproval;
    }
    if (outpass.leaveForm) {
      if (!outpass.acApproval) updates.acApproval = adminApproval;
      if (!outpass.hodApproval) updates.hodApproval = adminApproval;
    }
    if (!outpass.deputyWardenApproval) {
      updates.deputyWardenApproval = adminApproval;
    }
    if (!outpass.chiefWardenApproval) {
      updates.chiefWardenApproval = adminApproval;
    }

    await saveStep(outpass, updates);

    await notifyUser(outpass.studentId, {
      title: "Outpass approved!",
      body: "Your outpass was approved by the admin. Download your pass.",
      data: { url: "/student" },
    });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
