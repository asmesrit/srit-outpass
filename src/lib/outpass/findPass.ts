import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import type { Outpass } from "@/lib/types";

/** Finds a pass by the code in its QR (or typed), falling back to its document id. */
export async function findOutpassByCode(code: string): Promise<Outpass> {
  const byCode = await adminDb
    .collection("outpasses")
    .where("passCode", "==", code.trim().toUpperCase())
    .limit(1)
    .get();
  if (!byCode.empty) {
    const doc = byCode.docs[0]!;
    return { ...doc.data(), id: doc.id } as Outpass;
  }
  // Document ids are letters and digits; anything else isn't one.
  if (/^[\w-]+$/.test(code)) {
    const byId = await adminDb.collection("outpasses").doc(code).get();
    if (byId.exists) return { ...byId.data(), id: byId.id } as Outpass;
  }
  throw new Error("No outpass found for that code");
}
