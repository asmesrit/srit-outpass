"use server";

import { AggregateField } from "firebase-admin/firestore";
import type { Transaction } from "firebase-admin/firestore";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { isEmbeddedSignature, signatureRecord } from "@/lib/signatures";
import type { Outpass, UserProfile } from "@/lib/types";

// The "Storage" section of the admin's Settings page: roughly how full the
// free database is, and moving old embedded signatures out of passes and
// profiles (see src/lib/signatures.ts).

const FREE_BYTES = 1024 ** 3;

// Firestore can't tell the app its exact size on the free plan, so this is an
// estimate. Each figure includes the indexes Firestore builds for every field.
const PASS_BYTES = 8_000;
const PROFILE_BYTES = 5_000;
const NOTIFICATION_BYTES = 1_200;
const SIGNATURE_EXTRA_BYTES = 4_000;
// A pass that still holds its own copies of up to four signatures.
const OLD_PASS_EXTRA_BYTES = 200_000;
const OLD_PROFILE_EXTRA_BYTES = 60_000;

// One request's worth of work; the page repeats it until nothing is left.
const BATCH_SIZE = 20;

/** Documents whose `field` still holds an image ("data:...") rather than an address. */
function withEmbedded(collection: string, field: string) {
  return adminDb.collection(collection).where(field, ">=", "data:").where(field, "<", "data;");
}

const oldPasses = () => withEmbedded("outpasses", "studentSnapshot.signatureUrl");
const oldProfiles = () => withEmbedded("users", "signatureUrl");

export interface StorageSummary {
  passes: number;
  users: number;
  oldSignatures: number;
  estimatedBytes: number;
  freeBytes: number;
}

/** Costs only a handful of reads: Firestore counts without reading each document. */
export async function getStorageSummary(): Promise<StorageSummary> {
  await requireRole(["admin"]);

  const [passes, users, notifications, signatures, oldPassCount, oldProfileCount] =
    await Promise.all([
      adminDb.collection("outpasses").count().get(),
      adminDb.collection("users").count().get(),
      adminDb.collectionGroup("notifications").count().get(),
      adminDb
        .collection("signatures")
        .aggregate({ count: AggregateField.count(), bytes: AggregateField.sum("bytes") })
        .get(),
      oldPasses().count().get(),
      oldProfiles().count().get(),
    ]);

  const passCount = passes.data().count;
  const userCount = users.data().count;
  const inOldPasses = oldPassCount.data().count;
  const inOldProfiles = oldProfileCount.data().count;

  return {
    passes: passCount,
    users: userCount,
    oldSignatures: inOldPasses + inOldProfiles,
    estimatedBytes:
      passCount * PASS_BYTES +
      userCount * PROFILE_BYTES +
      notifications.data().count * NOTIFICATION_BYTES +
      signatures.data().bytes +
      signatures.data().count * SIGNATURE_EXTRA_BYTES +
      inOldPasses * OLD_PASS_EXTRA_BYTES +
      inOldProfiles * OLD_PROFILE_EXTRA_BYTES,
    freeBytes: FREE_BYTES,
  };
}

export type MoveSignaturesResult =
  | { ok: true; moved: number; done: boolean }
  | { ok: false; error: string };

/**
 * Moves the next few old embedded signatures to their own documents. Nothing
 * is lost: each image is saved in the same step that replaces it with its
 * address, so either both happen or neither does. `updatedAt` is left alone,
 * because the pass itself hasn't changed.
 */
export async function moveOldSignatures(): Promise<MoveSignaturesResult> {
  await requireRole(["admin"]);
  try {
    const saved = new Set<string>();
    let moved = 0;

    const passDocs = (await oldPasses().limit(BATCH_SIZE).select().get()).docs;
    for (const { ref } of passDocs) {
      const ids = await adminDb.runTransaction(async (tx) => {
        const outpass = (await tx.get(ref)).data() as Outpass | undefined;
        if (!outpass) return [];
        const move = mover(tx, saved);
        const updates: Record<string, string> = {};

        const student = move(outpass.studentId, outpass.studentSnapshot.signatureUrl);
        if (student) updates["studentSnapshot.signatureUrl"] = student;
        for (const step of ["tutorApproval", "deputyWardenApproval", "chiefWardenApproval"] as const) {
          const approval = outpass[step];
          const url = approval && move(approval.by, approval.signatureUrl);
          if (url) updates[`${step}.signatureUrl`] = url;
        }

        if (Object.keys(updates).length > 0) tx.update(ref, updates);
        return move.ids;
      });
      ids.forEach((id) => saved.add(id));
      moved += 1;
    }

    const profileDocs = (
      await oldProfiles()
        .limit(BATCH_SIZE - passDocs.length)
        .select()
        .get()
    ).docs;
    for (const { ref } of profileDocs) {
      await adminDb.runTransaction(async (tx) => {
        const user = (await tx.get(ref)).data() as UserProfile | undefined;
        const url = user && mover(tx, saved)(ref.id, user.signatureUrl);
        if (url) tx.update(ref, { signatureUrl: url });
      });
      moved += 1;
    }

    return { ok: true, moved, done: moved < BATCH_SIZE };
  } catch (err) {
    console.error("moveOldSignatures failed", err);
    return { ok: false, error: "Some signatures could not be moved. Please try again." };
  }
}

/** Saves an embedded signature within `tx` (once per image) and returns its address. */
function mover(tx: Transaction, alreadySaved: Set<string>) {
  const ids: string[] = [];
  const move = (uid: string, dataUrl: string | null): string | null => {
    if (!isEmbeddedSignature(dataUrl)) return null;
    const { ref, url, data } = signatureRecord(uid, dataUrl);
    if (!alreadySaved.has(ref.id) && !ids.includes(ref.id)) {
      tx.set(ref, data);
      ids.push(ref.id);
    }
    return url;
  };
  return Object.assign(move, { ids });
}
