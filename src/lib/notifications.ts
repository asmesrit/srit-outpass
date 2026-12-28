import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import type { AppNotification } from "@/lib/types";

// In-app notifications, stored at `users/{uid}/notifications/{id}`. Users see
// an unread count on the bell in the header and the full list at
// /account/notifications. A subcollection per user means every query here
// filters or sorts on a single field, so no extra Firestore index has to be
// deployed. Only ever accessed through firebase-admin on the server; the
// security rules don't open it to clients.

export interface NotificationPayload {
  title: string;
  body: string;
  data?: { url?: string };
}

function notificationsOf(uid: string) {
  return adminDb.collection("users").doc(uid).collection("notifications");
}

/** Adds the same notification to several users' lists. Never throws — a failed notification must not break the caller's own work. */
export async function notifyUsers(uids: string[], payload: NotificationPayload): Promise<void> {
  if (uids.length === 0) return;
  try {
    const notification: Omit<AppNotification, "id"> = {
      title: payload.title,
      body: payload.body,
      url: payload.data?.url ?? null,
      read: false,
      createdAt: new Date().toISOString(),
    };
    const batch = adminDb.batch();
    uids.forEach((uid) => batch.create(notificationsOf(uid).doc(), notification));
    await batch.commit();
    uids.forEach((uid) => unreadCounts.delete(uid));
  } catch (err) {
    console.error("notifyUsers failed", err);
  }
}

export async function notifyUser(uid: string, payload: NotificationPayload): Promise<void> {
  await notifyUsers([uid], payload);
}

/** Tells every admin who can sign in. */
export async function notifyAdmins(payload: NotificationPayload): Promise<void> {
  const admins = await adminDb
    .collection("users")
    .where("roles", "array-contains", "admin")
    .where("active", "==", true)
    .select()
    .get();
  await notifyUsers(
    admins.docs.map((doc) => doc.id),
    payload
  );
}

/** Changes whenever this user gets a new notification. */
export async function getLatestNotificationId(uid: string): Promise<string> {
  const snap = await notificationsOf(uid).orderBy("createdAt", "desc").limit(1).select().get();
  return snap.docs[0]?.id ?? "";
}

// People open several pages in a row, and each one shows the bell.
const UNREAD_MAX_AGE_MS = 20 * 1000;
const unreadCounts = new Map<string, { at: number; count: number }>();

/** For the header bell, up to 20 seconds old. Returns 0 on failure so a count can never take the whole app down. */
export async function getUnreadCount(uid: string): Promise<number> {
  const at = Date.now();
  const known = unreadCounts.get(uid);
  if (known && at - known.at < UNREAD_MAX_AGE_MS) return known.count;
  try {
    const snap = await notificationsOf(uid).where("read", "==", false).count().get();
    const { count } = snap.data();
    unreadCounts.set(uid, { at, count });
    return count;
  } catch (err) {
    console.error("getUnreadCount failed", err);
    return 0;
  }
}

export async function getRecentNotifications(uid: string): Promise<AppNotification[]> {
  const snap = await notificationsOf(uid).orderBy("createdAt", "desc").limit(50).get();
  return snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as AppNotification);
}

export async function markNotificationRead(uid: string, id: string): Promise<void> {
  await notificationsOf(uid).doc(id).update({ read: true });
  unreadCounts.delete(uid);
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  // 500 is Firestore's limit for one batch.
  const snap = await notificationsOf(uid).where("read", "==", false).limit(500).get();
  const batch = adminDb.batch();
  snap.docs.forEach((doc) => batch.update(doc.ref, { read: true }));
  await batch.commit();
  unreadCounts.delete(uid);
}
