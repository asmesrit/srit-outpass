"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { sendPushToUser } from "@/lib/notifications";
import { PRINTABLE_STATUSES } from "@/lib/outpass/printStatuses";
import type { Outpass } from "@/lib/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

function toActionResult(err: unknown): ActionResult {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

/**
 * Marks a print request as done and notifies the student to come collect
 * their printed pass. See requestPrint() in src/lib/outpass/studentActions.ts
 * for the other half of this flow.
 */
export async function markPrinted(outpassId: string): Promise<ActionResult> {
  const user = await requireRole(["print_shop"]);
  try {
    const ref = adminDb.collection("outpasses").doc(outpassId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new Error("Outpass not found.");
    }

    const outpass = { id: snap.id, ...snap.data() } as Outpass;

    if (outpass.printRequest?.status !== "requested") {
      throw new Error("This pass isn't awaiting printing.");
    }

    // Belt-and-suspenders: cancelOutpass() clears printRequest on cancel,
    // but this also guards against any other way the pass could have left
    // a printable state (e.g. OVERDUE/RETURNED) between being requested
    // and the print shop picking it up.
    if (!PRINTABLE_STATUSES.includes(outpass.status)) {
      throw new Error("This pass is no longer available to print.");
    }

    const now = new Date().toISOString();
    await ref.update({
      printRequest: {
        ...outpass.printRequest,
        status: "printed",
        printedAt: now,
        printedBy: user.uid,
      },
      updatedAt: now,
    });

    await sendPushToUser(outpass.studentId, {
      title: "Pass printed",
      body: `Your pass (${outpass.passCode}) has been printed — come collect it.`,
      data: { url: `/student/pass/${outpass.id}` },
    });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
