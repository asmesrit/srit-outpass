"use server";

import { z } from "zod";
import type { Query } from "firebase-admin/firestore";
import { requireRole } from "@/lib/auth/session";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { listDepartments, resolveClass } from "@/lib/departments";
import { listHostels } from "@/lib/hostels";
import { syncPassLifecycle } from "@/lib/outpass/lifecycle";
import type {
  AppSettings,
  OutpassStatus,
  StaffInvite,
  TutorAssignment,
  UserRole,
} from "@/lib/types";

// Every exported action here returns an `{ok:true,...}|{ok:false,error}`
// result instead of throwing. Next.js redacts thrown Server Action error
// messages in production (replaced with a generic "Minified React error" +
// digest, visible only in server logs) — so a validation failure like "this
// email already has an account" would otherwise crash the admin UI instead
// of showing a useful inline message. `requireRole()` is always called
// OUTSIDE the try/catch so its redirect-to-/login is never swallowed.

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

type TutorClass = z.infer<typeof tutorClassSchema>;

/** Refuses a class that isn't on the admin's list, and fixes its spelling. */
async function checkTutorClasses(classes: TutorClass[] | undefined): Promise<TutorClass[]> {
  if (!classes?.length) return [];
  const departments = await listDepartments();
  return classes.map((c) => {
    const className = resolveClass(departments, c.className);
    if (!className) throw new Error(`"${c.className}" isn't on the class list.`);
    return { ...c, className };
  });
}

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
    const tutorClasses = await checkTutorClasses(parsed.tutorClasses);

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

    if (parsed.roles.includes("tutor")) {
      await Promise.all(
        tutorClasses.map((c) =>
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

/**
 * Switches an account on or off (admin user-management table). Off blocks
 * the app immediately (getCurrentUser() rejects inactive profiles) and also
 * disables the Firebase Auth login, so no new sign-in can start either.
 */
export async function setUserActive(uid: string, active: boolean): Promise<ActionResult> {
  const admin = await requireRole(["admin"]);
  try {
    const parsed = setUserActiveSchema.parse({ uid, active });
    if (!parsed.active && parsed.uid === admin.uid) {
      throw new Error("You can't deactivate your own account.");
    }
    await adminAuth.updateUser(parsed.uid, { disabled: !parsed.active });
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
    const tutorClasses = await checkTutorClasses(parsed.tutorClasses);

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
        ...(tutorClasses.length ? { tutorClasses } : {}),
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

// Hostels, wardens, departments and classes are in ./setupActions.ts.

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

const ALL_STATUSES: OutpassStatus[] = [
  ...ACTIVE_STATUSES,
  "DRAFT",
  "PARENT_DECLINED",
  "CLOSED_DECLINED",
  "TUTOR_REJECTED",
  "CLOSED_REJECTED",
  "RETURNED",
  "CLOSED_COMPLETED",
  "CANCELLED",
];

/**
 * Uses Firestore's count queries, which cost one read per 1,000 passes
 * counted, so this stays cheap however many passes there are.
 */
export async function getInsightsSummary(): Promise<InsightsSummary> {
  await requireRole(["admin"]);
  await syncPassLifecycle();

  const passes = adminDb.collection("outpasses");
  const countOf = async (query: Query) => (await query.count().get()).data().count;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const hostels = await listHostels();
  const hostelNames = [...new Set(hostels.map((h) => h.name))];

  const [statusCounts, hostelCounts, completedThisMonth] = await Promise.all([
    Promise.all(ALL_STATUSES.map((status) => countOf(passes.where("status", "==", status)))),
    Promise.all(
      hostelNames.map((name) => countOf(passes.where("studentSnapshot.hostelName", "==", name)))
    ),
    // `updatedAt` (not `createdAt`) is the right proxy for "completed at" —
    // it's touched on every status-changing write and stays stable once a
    // pass reaches CLOSED_COMPLETED. The sort order matches the index the
    // All Passes page already uses.
    countOf(
      passes
        .where("status", "==", "CLOSED_COMPLETED")
        .where("updatedAt", ">=", monthStart)
        .orderBy("updatedAt", "desc")
    ),
  ]);

  const byStatus: Partial<Record<OutpassStatus, number>> = {};
  ALL_STATUSES.forEach((status, i) => {
    if (statusCounts[i]) byStatus[status] = statusCounts[i];
  });
  const total = statusCounts.reduce((sum, n) => sum + n, 0);

  const byHostel = hostelNames.map((hostelName, i) => ({ hostelName, count: hostelCounts[i]! }));
  // Passes under a hostel name that has since been renamed or typed by hand.
  const other = total - hostelCounts.reduce((sum, n) => sum + n, 0);
  if (other > 0) byHostel.push({ hostelName: "Other", count: other });

  return {
    activeCount: ACTIVE_STATUSES.reduce((sum, status) => sum + (byStatus[status] ?? 0), 0),
    byStatus,
    overdueCount: byStatus.OVERDUE ?? 0,
    completedThisMonth,
    byHostel: byHostel.filter((h) => h.count > 0).sort((a, b) => b.count - a.count),
  };
}
