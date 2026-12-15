"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { sendPushToUser } from "@/lib/notifications";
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
