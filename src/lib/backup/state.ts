import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUsers } from "@/lib/notifications";

// The nightly backup, saved as an Excel and a JSON file. A small program on the college's server PC
// (backup-program/) reads the data through /api/backup with a key the admin
// creates, then reports here that the file was saved. The security rules don't
// open the `backup` collection to anyone; only this server uses it.

export interface BackupState {
  // Only a fingerprint of the key is kept, so it can't be read back.
  keyHash?: string;
  keyEnding?: string;
  keyCreatedAt?: string; // ISO timestamp
  lastSuccessAt?: string; // ISO timestamp
  // Every pass changed before this moment is in the backup.
  coveredTo?: string; // ISO timestamp
  // The names of the Excel and the JSON file.
  file?: string;
  passes?: number;
  computer?: string;
  // Something the admin should look at, although the backup was saved.
  warning?: string | null;
  lastError?: string | null;
  lastErrorAt?: string | null;
  // When the admins were last told that a backup was missed.
  warnedAt?: string | null;
}

export const backupRef = () => adminDb.collection("backup").doc("state");

export async function getBackupState(): Promise<BackupState> {
  return ((await backupRef().get()).data() as BackupState | undefined) ?? {};
}

// One night plus two hours.
const LATE_AFTER_MS = 26 * 60 * 60 * 1000;

/** True once a night has passed without a backup. */
export function isBackupLate(state: BackupState, now: number = Date.now()): boolean {
  if (!state.keyCreatedAt) return false;
  // A new key gets a day to be set up on the PC.
  const last = Math.max(Date.parse(state.keyCreatedAt), Date.parse(state.lastSuccessAt ?? "") || 0);
  return now - last > LATE_AFTER_MS;
}

const KEY_PATTERN = /^obk_[\w-]{43}$/;
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function newBackupKey(): { key: string; keyHash: string; keyEnding: string } {
  const key = `obk_${randomBytes(32).toString("base64url")}`;
  return { key, keyHash: hashKey(key), keyEnding: key.slice(-4) };
}

/** Checks the `Authorization: Bearer <key>` header the backup program sends. */
export async function hasBackupKey(request: Request): Promise<boolean> {
  const key = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  // Refused without a database read, so strangers can't use those up.
  if (!KEY_PATTERN.test(key)) return false;
  const { keyHash } = await getBackupState();
  return Boolean(keyHash) && timingSafeEqual(Buffer.from(hashKey(key)), Buffer.from(keyHash!));
}

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;
let lastCheckAt = 0;

/**
 * Tells the admins, once a day, while backups are being missed. Runs off
 * normal use of the app like syncPassLifecycle, and never throws.
 */
export async function warnIfBackupMissed(): Promise<void> {
  const now = Date.now();
  if (now - lastCheckAt < CHECK_INTERVAL_MS) return;
  lastCheckAt = now;
  try {
    const due = (state: BackupState) =>
      isBackupLate(state, now) && now - (Date.parse(state.warnedAt ?? "") || 0) > REMIND_AFTER_MS;
    if (!due(await getBackupState())) return;

    // Only one server gets to send it.
    const mine = await adminDb.runTransaction(async (tx) => {
      const state = ((await tx.get(backupRef())).data() as BackupState | undefined) ?? {};
      if (!due(state)) return false;
      tx.update(backupRef(), { warnedAt: new Date(now).toISOString() });
      return true;
    });
    if (!mine) return;

    const admins = await adminDb
      .collection("users")
      .where("roles", "array-contains", "admin")
      .where("active", "==", true)
      .select()
      .get();
    await notifyUsers(
      admins.docs.map((doc) => doc.id),
      {
        title: "Daily backup missed",
        body: "No backup was saved last night. Check that the backup PC is on and connected.",
        data: { url: "/admin/backup" },
      }
    );
  } catch (err) {
    console.error("warnIfBackupMissed failed", err);
  }
}
