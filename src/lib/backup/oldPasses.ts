import "server-only";

import type { Query } from "firebase-admin/firestore";
import { getBackupState } from "@/lib/backup/state";
import { adminDb } from "@/lib/firebase/admin";
import type { OutpassStatus } from "@/lib/types";

// Removing finished passes, which is only allowed once they are in the backup.

// Nothing more can happen to these. A late return without a reason stays
// RETURNED, so it is never removed.
const FINISHED: OutpassStatus[] = [
  "CLOSED_COMPLETED",
  "CLOSED_DECLINED",
  "CLOSED_REJECTED",
  "CANCELLED",
];
const BATCH_SIZE = 200;
// Passes may be removed only while backups are clearly working.
const RECENT_BACKUP_MS = 48 * 60 * 60 * 1000;

export function hasRecentBackup(lastSuccessAt: string | undefined): boolean {
  return Boolean(lastSuccessAt) && Date.now() - Date.parse(lastSuccessAt!) <= RECENT_BACKUP_MS;
}

/** Finished passes last changed before `cutoff` that are in the backup. */
async function finishedBefore(cutoff: string): Promise<Query> {
  const { lastSuccessAt, coveredTo, passes = 0 } = await getBackupState();
  if (!coveredTo || !hasRecentBackup(lastSuccessAt)) {
    throw new Error("A backup from the last 2 days is needed first.");
  }
  // Every pass up to that backup must be in its file, or some could be lost.
  const expected = await adminDb.collection("outpasses").where("updatedAt", "<", coveredTo).count().get();
  if (passes < expected.data().count) {
    throw new Error("The last backup is incomplete, so nothing can be removed yet.");
  }
  return adminDb
    .collection("outpasses")
    .where("status", "in", FINISHED)
    .where("updatedAt", "<", cutoff < coveredTo ? cutoff : coveredTo)
    .orderBy("updatedAt", "desc");
}

export async function countFinishedBefore(cutoff: string): Promise<number> {
  return (await (await finishedBefore(cutoff)).count().get()).data().count;
}

/** Removes the next few; repeat it until `done`. */
export async function removeFinishedBefore(
  cutoff: string
): Promise<{ removed: number; done: boolean }> {
  const snap = await (await finishedBefore(cutoff)).limit(BATCH_SIZE).select().get();
  const batch = adminDb.batch();
  // Refused if a pass changed since it was read.
  snap.docs.forEach((doc) => batch.delete(doc.ref, { lastUpdateTime: doc.updateTime }));
  if (!snap.empty) await batch.commit();
  return { removed: snap.size, done: snap.size < BATCH_SIZE };
}
