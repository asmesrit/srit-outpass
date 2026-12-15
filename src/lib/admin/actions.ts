"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type {
  AcademicYear,
  AppSettings,
  Hostel,
  OutpassStatus,
  StaffInvite,
  UserRole,
  WardenAssignment,
} from "@/lib/types";

// ---------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------

const STAFF_ROLES = [
  "tutor",
  "deputy_warden",
  "chief_warden",
  "security",
  "print_shop",
  "admin",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

const createStaffAccountSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(1, "Phone is required"),
  roles: z.array(z.enum(STAFF_ROLES)).min(1, "Select at least one role"),
  hostelIds: z.array(z.string()).optional(),
});

export type CreateStaffAccountInput = z.infer<typeof createStaffAccountSchema>;

/**
 * Provisions a new staff account (any mix of tutor / deputy_warden /
 * chief_warden / security / print_shop) with a password — for staff without
 * a college Google account (e.g. an outsourced print shop). Creates the
 * Firebase Auth user, sets their roles as a custom claim (defense-in-depth
 * for Firestore rules; the app's actual authorization reads the Firestore
 * doc directly, see requireRole()), and writes the matching `users/{uid}`
 * Firestore profile. For faculty with a college email, prefer
 * `createStaffInvite` instead — no password needed.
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

  await adminAuth.setCustomUserClaims(userRecord.uid, { roles: parsed.roles });

  await adminDb
    .collection("users")
    .doc(userRecord.uid)
    .set({
      uid: userRecord.uid,
      roles: parsed.roles,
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

const updateUserRolesSchema = z.object({
  uid: z.string().min(1),
  roles: z.array(z.enum(STAFF_ROLES)).min(1, "Select at least one role"),
});

/**
 * Changes an existing staff member's roles (e.g. adding deputy_warden to an
 * existing tutor) without recreating their account.
 */
export async function updateUserRoles(uid: string, roles: UserRole[]): Promise<void> {
  await requireRole(["admin"]);
  const parsed = updateUserRolesSchema.parse({ uid, roles });
  await adminAuth.setCustomUserClaims(parsed.uid, { roles: parsed.roles });
  await adminDb.collection("users").doc(parsed.uid).update({ roles: parsed.roles });
}

// ---------------------------------------------------------------------
// Staff invites (faculty self-provisioning via Google sign-in — see
// src/lib/auth/staffOnboarding.ts)
// ---------------------------------------------------------------------

const createStaffInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  roles: z.array(z.enum(STAFF_ROLES)).min(1, "Select at least one role"),
  name: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  hostelIds: z.array(z.string()).optional(),
});

export type CreateStaffInviteInput = z.infer<typeof createStaffInviteSchema>;

/**
 * Pre-approves a faculty/staff email for the given role(s), with no
 * password. The first time that email signs in with Google, their profile
 * is auto-provisioned from this invite (see provisionStaffFromInvite) and
 * the invite is consumed.
 */
export async function createStaffInvite(
  input: CreateStaffInviteInput
): Promise<{ email: string }> {
  const admin = await requireRole(["admin"]);
  const parsed = createStaffInviteSchema.parse(input);

  const existingUser = await adminDb
    .collection("users")
    .where("email", "==", parsed.email)
    .limit(1)
    .get();
  if (!existingUser.empty) {
    throw new Error("A user with this email already has an account — edit their roles instead.");
  }

  await adminDb
    .collection("staffInvites")
    .doc(parsed.email)
    .set({
      email: parsed.email,
      roles: parsed.roles,
      ...(parsed.name ? { name: parsed.name } : {}),
      ...(parsed.phone ? { phone: parsed.phone } : {}),
      ...(parsed.hostelIds ? { hostelIds: parsed.hostelIds } : {}),
      createdAt: new Date().toISOString(),
      createdBy: admin.uid,
    } satisfies StaffInvite);

  return { email: parsed.email };
}

/** Revokes a pending (not yet claimed) staff invite. */
export async function revokeStaffInvite(email: string): Promise<void> {
  await requireRole(["admin"]);
  if (!email) throw new Error("Missing email");
  await adminDb.collection("staffInvites").doc(email.toLowerCase()).delete();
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

// ---------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------

const ACTIVE_STATUSES: OutpassStatus[] = [
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
  "TUTOR_APPROVED",
  "DEPUTY_WARDEN_APPROVED",
  "CHIEF_WARDEN_APPROVED",
  "PASS_ISSUED",
  "OUT",
];

export interface InsightsSummary {
  activeCount: number;
  byStatus: Partial<Record<OutpassStatus, number>>;
  overdueCount: number;
  completedThisMonth: number;
  byHostel: { hostelName: string; count: number }[];
}

/**
 * One full `outpasses` scan (projected to just the fields needed) plus JS
 * aggregation — the same "fine at pilot scale" pattern already used by
 * `getOutpassesForWarden`/the tutor queue, instead of many separate
 * aggregation queries.
 */
export async function getInsightsSummary(): Promise<InsightsSummary> {
  await requireRole(["admin"]);

  const snap = await adminDb
    .collection("outpasses")
    .select("status", "createdAt", "studentSnapshot")
    .get();

  const byStatus: Partial<Record<OutpassStatus, number>> = {};
  const byHostelCount = new Map<string, number>();
  let activeCount = 0;
  let overdueCount = 0;
  let completedThisMonth = 0;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  snap.docs.forEach((doc) => {
    const data = doc.data();
    const status = data.status as OutpassStatus;
    const hostelName = (data.studentSnapshot?.hostelName as string | undefined) ?? "Unknown";
    const createdAt = data.createdAt as string | undefined;

    byStatus[status] = (byStatus[status] ?? 0) + 1;
    byHostelCount.set(hostelName, (byHostelCount.get(hostelName) ?? 0) + 1);

    if (ACTIVE_STATUSES.includes(status)) activeCount += 1;
    if (status === "OVERDUE") overdueCount += 1;
    if (
      status === "CLOSED_COMPLETED" &&
      createdAt &&
      new Date(createdAt) >= monthStart
    ) {
      completedThisMonth += 1;
    }
  });

  const byHostel = [...byHostelCount.entries()]
    .map(([hostelName, count]) => ({ hostelName, count }))
    .sort((a, b) => b.count - a.count);

  return { activeCount, byStatus, overdueCount, completedThisMonth, byHostel };
}
