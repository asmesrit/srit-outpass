import "server-only";

import { adminDb } from "@/lib/firebase/admin";

const KEEP_NOTIFICATIONS_DAYS = 30;
const BATCH_SIZE = 400;

/**
 * Deletes the next few notifications older than 30 days; they take up most of
 * the free storage. Returns how many went. The backup program repeats this
 * after saving its file. Needs the `notifications.createdAt` index in
 * firestore.indexes.json.
 */
export async function deleteOldNotifications(): Promise<{ deleted: number; done: boolean }> {
  const before = new Date(Date.now() - KEEP_NOTIFICATIONS_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const snap = await adminDb
    .collectionGroup("notifications")
    .where("createdAt", "<", before)
    .orderBy("createdAt")
    .limit(BATCH_SIZE)
    .select()
    .get();
  const batch = adminDb.batch();
  snap.docs.forEach((doc) => batch.delete(doc.ref));
  if (!snap.empty) await batch.commit();
  return { deleted: snap.size, done: snap.size < BATCH_SIZE };
}
