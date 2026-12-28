import type { ApprovalRecord, UserProfile, UserRole } from "@/lib/types";

// Shared role utilities. A `UserProfile` can hold more than one role (e.g. a
// faculty member who is both a class tutor and a hostel warden), so anywhere
// that used to do `ROLE_SOMETHING[user.role]` needs either array-membership
// checks (`hasAnyRole`) or, when exactly one "home" needs to be picked (a
// post-login redirect, a "Continue" button), a priority order
// (`pickPrimaryRole`). This is the single source of truth for role display
// labels too — previously duplicated across UserMenu, the admin users page,
// and the account profile page.

export const ROLE_LABELS: Record<UserRole, string> = {
  student: "Student",
  tutor: "Tutor",
  academic_coordinator: "Academic Coordinator",
  hod: "HOD",
  deputy_warden: "Deputy Warden",
  // These two ids don't match their names: see UserRole in types.ts.
  chief_warden: "Associate Warden",
  head_warden: "Chief Warden",
  security: "Security",
  print_shop: "Print Shop",
  admin: "Admin",
};

/** Every role but the student's, in the order the admin's forms show them. */
export const STAFF_ROLES = [
  "tutor",
  "academic_coordinator",
  "hod",
  "deputy_warden",
  "chief_warden",
  "head_warden",
  "security",
  "print_shop",
  "admin",
] as const satisfies readonly UserRole[];

export type StaffRole = (typeof STAFF_ROLES)[number];

export const ALL_ROLES: readonly UserRole[] = ["student", ...STAFF_ROLES];

/** The first page after signing in. Staff start at the scanner. Kept here, not in
 * a "use client" file, because the server needs it too. For someone with several
 * roles, pick one with `pickPrimaryRole()`. */
export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  student: "/student",
  tutor: "/staff/scan",
  academic_coordinator: "/staff/scan",
  hod: "/staff/scan",
  deputy_warden: "/staff/scan",
  chief_warden: "/staff/scan",
  head_warden: "/staff/scan",
  security: "/security/scan",
  print_shop: "/staff/scan",
  admin: "/staff/scan",
};

// Highest-authority role first. Used only to pick a single landing page for
// a multi-role user — it has no bearing on authorization, which always
// checks the full `roles` array via `hasAnyRole`.
export const ROLE_PRIORITY: UserRole[] = [
  "admin",
  "print_shop",
  "security",
  "head_warden",
  "chief_warden",
  "deputy_warden",
  "hod",
  "academic_coordinator",
  "tutor",
  "student",
];

export function pickPrimaryRole(roles: UserRole[]): UserRole {
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? roles[0]!;
}

export function hasAnyRole(userRoles: UserRole[], allowed: readonly UserRole[]): boolean {
  return userRoles.some((r) => allowed.includes(r));
}

/** The admin and the Chief Warden act for every block. Other wardens only for their own. */
export function coversAllBlocks(user: Pick<UserProfile, "roles">): boolean {
  return hasAnyRole(user.roles, ["admin", "head_warden"]);
}

/** Who signed, e.g. "A. Kumar", or "A. Kumar (Admin)" if it was in someone else's place. */
export function signerOf(approval: Pick<ApprovalRecord, "name" | "inPlaceAs">): string {
  if (!approval.name) return "";
  return approval.inPlaceAs
    ? `${approval.name} (${ROLE_LABELS[approval.inPlaceAs]})`
    : approval.name;
}

export function formatRoles(roles: UserRole[]): string {
  return roles.map((r) => ROLE_LABELS[r]).join(", ");
}
