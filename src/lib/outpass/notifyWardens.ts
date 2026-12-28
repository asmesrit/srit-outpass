import "server-only";

import { notifyUsers } from "@/lib/notifications";
import type { StudentPlace } from "@/lib/warden/coverage";
import { getWardenUidsFor } from "@/lib/warden/routing";

/**
 * Tells the deputy warden that a request needs a call time. The associate
 * warden hears about it when it needs their approval, or now if there is no
 * deputy. Never throws: the request itself is already saved.
 */
export async function notifyWardensOfRequest(
  studentName: string,
  place: StudentPlace,
  isLeave: boolean
): Promise<void> {
  try {
    const deputies = await getWardenUidsFor(place, "deputy_warden");
    const uids = deputies.length > 0 ? deputies : await getWardenUidsFor(place, "chief_warden");
    if (uids.length === 0) return;
    await notifyUsers(uids, {
      title: isLeave ? "New leave request" : "New outpass request",
      body: `${studentName} requested ${isLeave ? "leave" : "an outpass"}`,
      data: { url: "/warden/dashboard" },
    });
  } catch (err) {
    console.error("notifyWardensOfRequest failed", err);
  }
}
