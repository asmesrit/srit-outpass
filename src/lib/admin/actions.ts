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
  TutorAssignment,
  UserRole,
  WardenAssignment,
} from "@/lib/types";

// Every exported action here returns an `{ok:true,...}|{ok:false,error}`
// result instead of throwing. Next.js redacts thrown Server Action error
// messages in production (replaced with a generic "Minified React error" +
// digest, visible only in server logs) — so a validation failure like "this
// email already has an account" would otherwise crash the admin UI instead
// of showing a useful inline message. `requireRole()` is always called
// OUTSIDE the try/catch so its redirect-to-/login is never swallowed.

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- intentional "no extra fields" default
export type ActionResult<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

function toActionResult(err: unknown): { ok: false; error: string } {
  if (err instanceof z.ZodError) {
    return { ok: false, error: err.issues[0]?.message ?? "Invalid input." };
  }
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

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

const tutorClassSchema = z.object({
  className: z.string().trim().min(1),
  year: z.enum(["1", "2", "3", "4"]),
});

const createStaffAccountSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(1, "Phone is required"),
  roles: z.array(z.enum(STAFF_ROLES)).min(1, "Select at least one role"),
  hostelIds: z.array(z.string()).optional(),
  tutorClasses: z.array(tutorClassSchema).optional(),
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
): Promise<ActionResult<{ uid: string }>> {
  await requireRole(["admin"]);
  try {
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

    if (parsed.roles.includes("tutor") && parsed.tutorClasses?.length) {
      await Promise.all(
        parsed.tutorClasses.map((c) =>
          adminDb.collection("tutorAssignments").add({
            tutorUid: userRecord.uid,
            className: c.className,
            year: c.year,
          } satisfies Omit<TutorAssignment, "id">)
        )
      );
    }

    return { ok: true, uid: userRecord.uid };
  } catch (err) {
    return toActionResult(err);
  }
}

const setUserActiveSchema = z.object({
  uid: z.string().min(1),
  active: z.boolean(),
});

/** Toggles a user's `active` flag (used by the admin user-management table). */
export async function setUserActive(uid: string, active: boolean): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const parsed = setUserActiveSchema.parse({ uid, active });
    await adminDb.collection("users").doc(parsed.uid).update({ active: parsed.active });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

const updateUserRolesSchema = z.object({
  uid: z.string().min(1),
  roles: z.array(z.enum(STAFF_ROLES)).min(1, "Select at least one role"),
});

/**
 * Changes an existing staff member's roles (e.g. adding deputy_warden to an
 * existing tutor) without recreating their account.
 */
export async function updateUserRoles(uid: string, roles: UserRole[]): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const parsed = updateUserRolesSchema.parse({ uid, roles });
    await adminAuth.setCustomUserClaims(parsed.uid, { roles: parsed.roles });
    await adminDb.collection("users").doc(parsed.uid).update({ roles: parsed.roles });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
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
  tutorClasses: z.array(tutorClassSchema).optional(),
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
): Promise<ActionResult<{ email: string }>> {
  const admin = await requireRole(["admin"]);
  try {
    const parsed = createStaffInviteSchema.parse(input);

    const existingUser = await adminDb
      .collection("users")
      .where("email", "==", parsed.email)
      .limit(1)
      .get();
    if (!existingUser.empty) {
      throw new Error(
        "A user with this email already has an account — edit their roles instead."
      );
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
        ...(parsed.tutorClasses?.length ? { tutorClasses: parsed.tutorClasses } : {}),
        createdAt: new Date().toISOString(),
        createdBy: admin.uid,
      } satisfies StaffInvite);

    return { ok: true, email: parsed.email };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Revokes a pending (not yet claimed) staff invite. */
export async function revokeStaffInvite(email: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (!email) throw new Error("Missing email");
    await adminDb.collection("staffInvites").doc(email.toLowerCase()).delete();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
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
export async function createHostel(
  input: CreateHostelInput
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin"]);
  try {
    const parsed = createHostelSchema.parse(input);

    const docRef = await adminDb.collection("hostels").add({
      name: parsed.name,
      type: parsed.type,
    } satisfies Omit<Hostel, "id">);

    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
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
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin"]);
  try {
    const parsed = createWardenAssignmentSchema.parse(input);

    const docRef = await adminDb.collection("wardenAssignments").add({
      wardenUid: parsed.wardenUid,
      hostelId: parsed.hostelId,
      year: parsed.year as AcademicYear | "all",
      level: parsed.level,
    } satisfies Omit<WardenAssignment, "id">);

    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Deletes a `wardenAssignments` document. */
export async function deleteWardenAssignment(id: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (!id) throw new Error("Missing assignment id");
    await adminDb.collection("wardenAssignments").doc(id).delete();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Tutor-class assignments (see src/lib/tutor/routing.ts)
// ---------------------------------------------------------------------

const createTutorAssignmentSchema = z.object({
  tutorUid: z.string().min(1, "Select a tutor"),
  className: z.string().trim().min(1, "Enter a class"),
  year: z.enum(["1", "2", "3", "4"]),
});

export type CreateTutorAssignmentInput = z.infer<typeof createTutorAssignmentSchema>;

/** Creates a `tutorAssignments` document linking a tutor to a class/year. */
export async function createTutorAssignment(
  input: CreateTutorAssignmentInput
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin"]);
  try {
    const parsed = createTutorAssignmentSchema.parse(input);

    const docRef = await adminDb.collection("tutorAssignments").add({
      tutorUid: parsed.tutorUid,
      className: parsed.className,
      year: parsed.year as AcademicYear,
    } satisfies Omit<TutorAssignment, "id">);

    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Deletes a `tutorAssignments` document. */
export async function deleteTutorAssignment(id: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (!id) throw new Error("Missing assignment id");
    await adminDb.collection("tutorAssignments").doc(id).delete();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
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
export async function updateAppSettings(input: UpdateAppSettingsInput): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const parsed = updateAppSettingsSchema.parse(input);

    await adminDb
      .collection("config")
      .doc("appSettings")
      .set(parsed satisfies AppSettings, { merge: true });

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------

// OVERDUE is counted as active too (it's a flag on an otherwise
// PASS_ISSUED/OUT pass — the student is still out, which is exactly what
// "active" should mean), in addition to its own dedicated stat.
const ACTIVE_STATUSES: OutpassStatus[] = [
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
  "TUTOR_APPROVED",
  "DEPUTY_WARDEN_APPROVED",
  "CHIEF_WARDEN_APPROVED",
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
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
    .select("status", "updatedAt", "studentSnapshot")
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
    // `updatedAt` (not `createdAt`) is the right proxy for "completed at" —
    // it's touched on every status-changing write and stays stable once a
    // pass reaches CLOSED_COMPLETED, whereas `createdAt` reflects when the
    // request was first submitted, not when it finished.
    const updatedAt = data.updatedAt as string | undefined;

    byStatus[status] = (byStatus[status] ?? 0) + 1;
    byHostelCount.set(hostelName, (byHostelCount.get(hostelName) ?? 0) + 1);

    if (ACTIVE_STATUSES.includes(status)) activeCount += 1;
    if (status === "OVERDUE") overdueCount += 1;
    if (
      status === "CLOSED_COMPLETED" &&
      updatedAt &&
      new Date(updatedAt) >= monthStart
    ) {
      completedThisMonth += 1;
    }
  });

  const byHostel = [...byHostelCount.entries()]
    .map(([hostelName, count]) => ({ hostelName, count }))
    .sort((a, b) => b.count - a.count);

  return { activeCount, byStatus, overdueCount, completedThisMonth, byHostel };
}
