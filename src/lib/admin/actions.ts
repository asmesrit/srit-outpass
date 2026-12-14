"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { AcademicYear, AppSettings, Hostel, WardenAssignment } from "@/lib/types";

// ---------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------

const STAFF_ROLES = ["tutor", "deputy_warden", "chief_warden", "security"] as const;

const createStaffAccountSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(1, "Phone is required"),
  role: z.enum(STAFF_ROLES),
  hostelIds: z.array(z.string()).optional(),
});

export type CreateStaffAccountInput = z.infer<typeof createStaffAccountSchema>;

/**
 * Provisions a new staff account (tutor / deputy_warden / chief_warden /
 * security): creates the Firebase Auth user, sets their role as a custom
 * claim (read by security rules / middleware-adjacent checks), and writes
 * the matching `users/{uid}` Firestore profile.
 */
export async function createStaffAccount(
  input: CreateStaffAccountInput
): Promise<{ uid: string }> {
  await requireRole(["admin"]);

  const parsed = createStaffAccountSchema.parse(input);

  const userRecord = await adminAuth.createUser({
    email: parsed.email,
    password: parsed.password,
    displayName: parsed.name,
  });

  await adminAuth.setCustomUserClaims(userRecord.uid, { role: parsed.role });

  await adminDb
    .collection("users")
    .doc(userRecord.uid)
    .set({
      uid: userRecord.uid,
      role: parsed.role,
      name: parsed.name,
      email: parsed.email,
      phone: parsed.phone,
      signatureUrl: null,
      active: true,
      hostelIds: parsed.hostelIds ?? [],
      createdAt: new Date().toISOString(),
    });

  return { uid: userRecord.uid };
}

const setUserActiveSchema = z.object({
  uid: z.string().min(1),
  active: z.boolean(),
});

/** Toggles a user's `active` flag (used by the admin user-management table). */
export async function setUserActive(uid: string, active: boolean): Promise<void> {
  await requireRole(["admin"]);
  const parsed = setUserActiveSchema.parse({ uid, active });
  await adminDb.collection("users").doc(parsed.uid).update({ active: parsed.active });
}

// ---------------------------------------------------------------------
// Hostels
// ---------------------------------------------------------------------

const createHostelSchema = z.object({
  name: z.string().trim().min(1, "Hostel name is required"),
  type: z.enum(["boys", "girls"]),
});

export type CreateHostelInput = z.infer<typeof createHostelSchema>;

/** Creates a new `hostels` document. */
export async function createHostel(input: CreateHostelInput): Promise<{ id: string }> {
  await requireRole(["admin"]);
  const parsed = createHostelSchema.parse(input);

  const docRef = await adminDb.collection("hostels").add({
    name: parsed.name,
    type: parsed.type,
  } satisfies Omit<Hostel, "id">);

  return { id: docRef.id };
}

// ---------------------------------------------------------------------
// Warden-year assignments
// ---------------------------------------------------------------------

const createWardenAssignmentSchema = z.object({
  wardenUid: z.string().min(1, "Select a warden"),
  hostelId: z.string().min(1, "Select a hostel"),
  year: z.enum(["1", "2", "3", "4", "all"]),
  level: z.enum(["deputy_warden", "chief_warden"]),
});

export type CreateWardenAssignmentInput = z.infer<typeof createWardenAssignmentSchema>;

/** Creates a `wardenAssignments` document linking a warden to a hostel/year/level. */
export async function createWardenAssignment(
  input: CreateWardenAssignmentInput
): Promise<{ id: string }> {
  await requireRole(["admin"]);
  const parsed = createWardenAssignmentSchema.parse(input);

  const docRef = await adminDb.collection("wardenAssignments").add({
    wardenUid: parsed.wardenUid,
    hostelId: parsed.hostelId,
    year: parsed.year as AcademicYear | "all",
    level: parsed.level,
  } satisfies Omit<WardenAssignment, "id">);

  return { id: docRef.id };
}

/** Deletes a `wardenAssignments` document. */
export async function deleteWardenAssignment(id: string): Promise<void> {
  await requireRole(["admin"]);
  if (!id) throw new Error("Missing assignment id");
  await adminDb.collection("wardenAssignments").doc(id).delete();
}

// ---------------------------------------------------------------------
// App settings
// ---------------------------------------------------------------------

const updateAppSettingsSchema = z.object({
  currentPhase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  slotDurationMinutes: z.number().int().positive(),
  whatsappVerificationEnabled: z.boolean(),
});

export type UpdateAppSettingsInput = z.infer<typeof updateAppSettingsSchema>;

/** Reads/replaces the singleton `config/appSettings` document. */
export async function updateAppSettings(input: UpdateAppSettingsInput): Promise<void> {
  await requireRole(["admin"]);
  const parsed = updateAppSettingsSchema.parse(input);

  await adminDb
    .collection("config")
    .doc("appSettings")
    .set(parsed satisfies AppSettings, { merge: true });
}
