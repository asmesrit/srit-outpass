"use server";

import type { Query } from "firebase-admin/firestore";
import { requireRole } from "@/lib/auth/session";
import { type ActionResult, toActionResult } from "@/lib/admin/result";
import { backupRef, getBackupState, newBackupKey } from "@/lib/backup/state";
import { adminDb } from "@/lib/firebase/admin";
import type { OutpassStatus } from "@/lib/types";

/** Makes a new key and stops the old one. The key is only ever shown this once. */
export async function createBackupKey(): Promise<ActionResult<{ key: string }>> {
  await requireRole(["admin"]);
  try {
    const { key, keyHash, keyEnding } = newBackupKey();
    await backupRef().set(
      { keyHash, keyEnding, keyCreatedAt: new Date().toISOString(), warnedAt: null },
      { merge: true }
    );
    return { ok: true, key };
  } catch (err) {
    return toActionResult(err);
  }
}

// Nothing more can happen to these. A late return without a reason stays
// RETURNED, so it is never removed.
const FINISHED: OutpassStatus[] = [
  "CLOSED_COMPLETED",
  "CLOSED_DECLINED",
  "CLOSED_REJECTED",
  "CANCELLED",
];
const MONTHS = [3, 6, 12];
const BATCH_SIZE = 200;
// Passes may be removed only while backups are clearly working.
const RECENT_BACKUP_MS = 48 * 60 * 60 * 1000;

/** Finished passes last changed over `months` ago that are in the backup. */
async function oldPasses(months: number): Promise<Query> {
  if (!MONTHS.includes(months)) throw new Error("Choose how old the passes should be.");
  const { lastSuccessAt, coveredTo, passes = 0 } = await getBackupState();
  if (!coveredTo || !lastSuccessAt || Date.now() - Date.parse(lastSuccessAt) > RECENT_BACKUP_MS) {
    throw new Error("A backup from the last 2 days is needed first.");
  }
  // Every pass up to that backup must be in its file, or some could be lost.
  const expected = await adminDb.collection("outpasses").where("updatedAt", "<", coveredTo).count().get();
  if (passes < expected.data().count) {
    throw new Error("The last backup is incomplete, so nothing can be removed yet.");
  }
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const before = cutoff.toISOString() < coveredTo ? cutoff.toISOString() : coveredTo;
  return adminDb
    .collection("outpasses")
    .where("status", "in", FINISHED)
    .where("updatedAt", "<", before)
    .orderBy("updatedAt", "desc");
}

export async function countOldPasses(months: number): Promise<ActionResult<{ count: number }>> {
  await requireRole(["admin"]);
  try {
    const snap = await (await oldPasses(months)).count().get();
    return { ok: true, count: snap.data().count };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Removes the next few; the page repeats it until `done`. */
export async function removeOldPasses(
  months: number
): Promise<ActionResult<{ removed: number; done: boolean }>> {
  await requireRole(["admin"]);
  try {
    const snap = await (await oldPasses(months)).limit(BATCH_SIZE).select().get();
    const batch = adminDb.batch();
    // Refused if a pass changed since it was read.
    snap.docs.forEach((doc) => batch.delete(doc.ref, { lastUpdateTime: doc.updateTime }));
    if (!snap.empty) await batch.commit();
    return { ok: true, removed: snap.size, done: snap.size < BATCH_SIZE };
  } catch (err) {
    return toActionResult(err);
  }
}
