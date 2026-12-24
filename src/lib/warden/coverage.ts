import { findName } from "@/lib/names";
import type { AcademicYear, WardenAssignment } from "@/lib/types";

// Who looks after which students. Pure functions, shared by the server-side
// permission checks (src/lib/warden/routing.ts) and the admin's Hostels page.

export type WardenLevel = "deputy_warden" | "chief_warden";
export type Assignment = Omit<WardenAssignment, "id">;

/** Where a student lives and which year they are in. */
export interface StudentPlace {
  hostelId: string;
  year: AcademicYear;
  floor: string | undefined;
}

export const YEARS: AcademicYear[] = ["1", "2", "3", "4"];

/** No floors listed means the whole hostel. */
export function coversFloor(assignment: Assignment, floor: string | undefined): boolean {
  return !assignment.floors?.length || findName(assignment.floors, floor) !== null;
}

/**
 * The wardens responsible for a student at one level.
 *
 * Chief wardens cover the whole hostel. Deputy wardens may cover only some
 * floors. If nobody covers the student's floor (none assigned yet, or an older
 * profile with a hand-typed floor), every deputy warden of that hostel and
 * year is responsible, so a request always reaches someone.
 */
export function wardensFor(
  assignments: Assignment[],
  place: StudentPlace,
  level: WardenLevel
): string[] {
  const covering = assignments.filter(
    (a) =>
      a.hostelId === place.hostelId &&
      a.level === level &&
      (a.year === place.year || a.year === "all")
  );
  const forFloor = level === "chief_warden" ? [] : covering.filter((a) => coversFloor(a, place.floor));
  return [...new Set((forFloor.length > 0 ? forFloor : covering).map((a) => a.wardenUid))];
}

/** The years that have nobody assigned, for a hostel's chief or one floor's deputy. */
export function yearsWithoutWarden(assignments: Assignment[]): AcademicYear[] {
  return YEARS.filter((year) => !assignments.some((a) => a.year === "all" || a.year === year));
}