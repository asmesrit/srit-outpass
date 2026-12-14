import "server-only";
import { adminDb, adminMessaging } from "@/lib/firebase/admin";

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

async function getTokensForUser(uid: string): Promise<string[]> {
  const snap = await adminDb.collection("users").doc(uid).get();
  const tokens = snap.data()?.fcmTokens as string[] | undefined;
  return Array.isArray(tokens) ? tokens : [];
}

async function pruneInvalidTokens(uid: string, invalidTokens: string[]) {
  if (invalidTokens.length === 0) return;
  const ref = adminDb.collection("users").doc(uid);
  const snap = await ref.get();
  const tokens = (snap.data()?.fcmTokens as string[] | undefined) ?? [];
  const remaining = tokens.filter((t) => !invalidTokens.includes(t));
  if (remaining.length !== tokens.length) {
    await ref.update({ fcmTokens: remaining });
  }
}

/** Sends a push notification to every device registered for a single user. Never throws — a failed push must not break the caller's Firestore write. */
export async function sendPushToUser(uid: string, payload: PushPayload): Promise<void> {
  try {
    const tokens = await getTokensForUser(uid);
    if (tokens.length === 0) return;

    const response = await adminMessaging.sendEachForMulticast({
      tokens,
      notification: { title: payload.title, body: payload.body },
      data: payload.data,
      webpush: {
        fcmOptions: {
          link: payload.data?.url ?? "/",
        },
      },
    });

    const invalidTokens: string[] = [];
    response.responses.forEach((r, i) => {
      if (!r.success) invalidTokens.push(tokens[i]);
    });
    await pruneInvalidTokens(uid, invalidTokens);
  } catch (err) {
    console.error(`sendPushToUser failed for uid=${uid}`, err);
  }
}

/** Sends the same push notification to multiple users (e.g. every warden assigned to a year). */
export async function sendPushToUsers(uids: string[], payload: PushPayload): Promise<void> {
  await Promise.all(uids.map((uid) => sendPushToUser(uid, payload)));
}
