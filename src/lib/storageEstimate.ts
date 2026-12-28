import "server-only";

import { AggregateField } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";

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

/** Documents whose `field` still holds an image ("data:...") rather than an address. */
function withEmbedded(collection: string, field: string) {
  return adminDb.collection(collection).where(field, ">=", "data:").where(field, "<", "data;");
}

export const oldPasses = () => withEmbedded("outpasses", "studentSnapshot.signatureUrl");
export const oldProfiles = () => withEmbedded("users", "signatureUrl");

export interface StorageSummary {
  passes: number;
  users: number;
  oldSignatures: number;
  estimatedBytes: number;
  freeBytes: number;
}

/** Costs only a handful of reads: Firestore counts without reading each document. */
export async function estimateStorage(): Promise<StorageSummary> {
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
