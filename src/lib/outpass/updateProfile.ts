"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";

// Self-service profile edit. Deliberately a narrow allowlist — register
// number, class, year, hostel, floor, and tutor assignment are institutional
// data a student should never be able to change themselves (the floor decides
// which deputy warden approves their requests; same reasoning as
// the Firestore rules' safe-field list for users/{uid}). Any role can call
// this for its own uid; the fields that don't apply to a given role (e.g.
// roomNo for a tutor) are simply ignored if present but empty/unset.
const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  phone: z.string().trim().min(5, "Enter a valid phone number").max(20),
  parentPhone: z.string().trim().max(20).optional().or(z.literal("")),
  roomNo: z.string().trim().max(20).optional().or(z.literal("")),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export type UpdateProfileResult = { ok: true } | { ok: false; error: string };

export async function updateOwnProfile(
  input: UpdateProfileInput
): Promise<UpdateProfileResult> {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);

  // Whoever approves the details must be looking at the ones that get saved.
  if (user.approval) {
    return { ok: false, error: "You can change these once your account is approved." };
  }

  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { name, phone, parentPhone, roomNo } = parsed.data;

  const update: Record<string, string> = { name, phone };
  // Only students have these fields — avoid writing empty strings over
  // other roles' (nonexistent) values.
  if (user.roles.includes("student")) {
    if (parentPhone) update.parentPhone = parentPhone;
    if (roomNo) update.roomNo = roomNo;
  }

  await adminDb.collection("users").doc(user.uid).update(update);

  return { ok: true };
}
