import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { listHostels } from "@/lib/hostels";
import type { UserProfile } from "@/lib/types";
import { isWardenResponsibleFor } from "@/lib/warden/routing";

export interface PhoneChange {
  uid: string;
  name: string;
  details: string;
  oldPhone: string;
  newPhone: string;
  requestedAt: string;
}

/**
 * Parent phone changes waiting for a decision, the oldest first: those of one
 * associate warden's students, or everyone's for the admin (null).
 */
export async function listPhoneChanges(wardenUid: string | null): Promise<PhoneChange[]> {
  const snap = await adminDb
    .collection("users")
    .where("parentPhoneRequest.status", "==", "waiting")
    .limit(200)
    .get();
  if (snap.empty) return [];

  const hostels = new Map((await listHostels()).map((h) => [h.id, h.name]));
  const changes: PhoneChange[] = [];
  for (const doc of snap.docs) {
    const s = { ...doc.data(), uid: doc.id } as UserProfile;
    if (wardenUid) {
      if (!s.hostelId || !s.year) continue;
      const place = { hostelId: s.hostelId, year: s.year, floor: s.floor ?? "" };
      if (!(await isWardenResponsibleFor(wardenUid, place, "chief_warden"))) continue;
    }
    changes.push({
      uid: s.uid,
      name: s.name,
      details: [s.registerNumber, s.className, hostels.get(s.hostelId ?? ""), s.roomNo && `Room ${s.roomNo}`]
        .filter(Boolean)
        .join(" · "),
      oldPhone: s.parentPhone ?? "",
      newPhone: s.parentPhoneRequest!.newPhone,
      requestedAt: s.parentPhoneRequest!.requestedAt,
    });
  }
  return changes.sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
}
