import { findName } from "@/lib/names";
import type { AcademicYear, WardenAssignment, WardenLeave } from "@/lib/types";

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
 * Associate wardens cover the whole hostel. Deputy wardens may cover only some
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

/**
 * The assignments as they stand at `now`: while a warden is away, everything
 * of theirs belongs to the substitute instead. If the substitute goes away too,
 * it passes on to their own substitute.
 */
export function applyLeaves(
  assignments: Assignment[],
  leaves: Pick<WardenLeave, "wardenUid" | "substituteUid" | "startsAt" | "endsAt">[],
  now: string
): Assignment[] {
  const substitutes = new Map(
    leaves
      .filter((l) => l.startsAt <= now && now < l.endsAt)
      .map((l) => [l.wardenUid, l.substituteUid])
  );
  if (substitutes.size === 0) return assignments;
  const standIn = (uid: string): string => {
    const seen = new Set<string>();
    while (substitutes.has(uid) && !seen.has(uid)) {
      seen.add(uid);
      uid = substitutes.get(uid)!;
    }
    return uid;
  };
  return assignments.map((a) => ({ ...a, wardenUid: standIn(a.wardenUid) }));
}

/** The years that have nobody assigned, for a hostel's associate warden or one floor's deputy. */
export function yearsWithoutWarden(assignments: Assignment[]): AcademicYear[] {
  return YEARS.filter((year) => !assignments.some((a) => a.year === "all" || a.year === year));
}