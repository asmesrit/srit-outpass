"use server";

import { requireRole } from "@/lib/auth/session";
import { type ActionResult, toActionResult } from "@/lib/admin/result";
import { countFinishedBefore, removeFinishedBefore } from "@/lib/backup/oldPasses";
import { backupRef, newBackupKey } from "@/lib/backup/state";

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

const MONTHS = [3, 6, 12];

function monthsAgo(months: number): string {
  if (!MONTHS.includes(months)) throw new Error("Choose how old the passes should be.");
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff.toISOString();
}

export async function countOldPasses(months: number): Promise<ActionResult<{ count: number }>> {
  await requireRole(["admin"]);
  try {
    return { ok: true, count: await countFinishedBefore(monthsAgo(months)) };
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
    return { ok: true, ...(await removeFinishedBefore(monthsAgo(months))) };
  } catch (err) {
    return toActionResult(err);
  }
}
