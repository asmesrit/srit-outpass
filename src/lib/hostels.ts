import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { findName, isSameName } from "@/lib/names";
import type { Hostel } from "@/lib/types";

/** Every hostel, sorted by name. There are only ever a handful. */
export async function listHostels(): Promise<Hostel[]> {
  const snap = await adminDb.collection("hostels").get();
  return snap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as Hostel)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Finds the hostel a profile's `hostelId` refers to. Normally that's the
 * document id, but students who signed up when the field was free text have
 * the hostel's typed name there instead — accept it when it matches exactly
 * one hostel, ignoring case and extra spaces. Returns null otherwise.
 */
export function matchHostel(hostels: Hostel[], value: string): Hostel | null {
  const byId = hostels.find((h) => h.id === value);
  if (byId) return byId;

  const byName = hostels.filter((h) => isSameName(h.name, value));
  return byName.length === 1 ? byName[0]! : null;
}

/**
 * The floor to save for a typed or picked `value`, spelled as in the admin's
 * list. Null means the hostel doesn't have that floor. Until the admin has
 * added the hostel's floors, whatever was typed is accepted.
 */
export function resolveFloor(hostel: Hostel, value: string): string | null {
  return hostel.floors?.length ? findName(hostel.floors, value) : value.trim() || null;
}