import "server-only";

import type { UpdateData } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import type { Outpass } from "@/lib/types";

/**
 * Saves the next step of a pass that was read a moment ago. Refuses if somebody
 * else has moved it on since, so a pass the student has just cancelled can't be
 * approved back to life, and a student who has just left can't cancel.
 */
export async function saveStep(before: Outpass, changes: UpdateData<Outpass>): Promise<void> {
  const ref = adminDb.collection("outpasses").doc(before.id);
  await adminDb.runTransaction(async (tx) => {
    const now = (await tx.get(ref)).data() as Outpass | undefined;
    if (now?.status !== before.status) {
      throw new Error("Someone else changed this pass a moment ago. Refresh the page and try again.");
    }
    tx.update(ref, changes);
  });
}
