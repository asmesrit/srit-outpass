"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/notifications";

export type ActionResult = { ok: true } | { ok: false; error: string };

// Both actions only ever touch the signed-in user's own list: the uid comes
// from the session, never from the caller.

export async function markRead(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session expired. Please sign in again." };
  try {
    await markNotificationRead(user.uid, id);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update this notification." };
  }
}

export async function markAllRead(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session expired. Please sign in again." };
  try {
    await markAllNotificationsRead(user.uid);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update your notifications. Please try again." };
  }
}
