import { findName, floorLabel, isSameName } from "@/lib/names";
import type { Department, Hostel, TutorAssignment, UserProfile } from "@/lib/types";
import { coversFloor, type Assignment } from "@/lib/warden/coverage";

// Finds students whose requests have nobody to go to. Pure functions.

export interface GapInput {
  students: Pick<UserProfile, "year" | "className" | "hostelId" | "floor">[];
  hostels: Hostel[];
  departments: Department[];
  firstYearHodUid: string | null;
  wardenAssignments: Assignment[];
  tutorAssignments: Omit<TutorAssignment, "id">[];
  // Everyone whose login is on.
  activeStaff: Set<string>;
}

export interface Gaps {
  hostels: string[];
  academics: string[];
}

const years = (found: Set<string>) =>
  `${found.size === 1 ? "year" : "years"} ${[...found].sort().join(", ")}`;

/** Collects the years a problem applies to, so that it takes one line. */
class Lines {
  private readonly found = new Map<string, Set<string>>();
  add(text: string, year: string) {
    this.found.set(text, (this.found.get(text) ?? new Set()).add(year));
  }
  list(): string[] {
    return [...this.found].map(([text, y]) => `${text}, ${years(y)}`).sort();
  }
}

export function findGaps(input: GapInput): Gaps {
  const works = (uid: string | null | undefined) => Boolean(uid) && input.activeStaff.has(uid!);
  const wardens = input.wardenAssignments.filter((a) => works(a.wardenUid));
  const tutors = input.tutorAssignments.filter((a) => works(a.tutorUid));
  const hostelLines = new Lines();
  const academicLines = new Lines();
  const departmentLines = new Set<string>();
  const seen = new Set<string>();

  for (const { year, className = "", hostelId = "", floor = "" } of input.students) {
    if (!year) continue;
    const key = [year, className, hostelId, floor].join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    const hostel = input.hostels.find((h) => h.id === hostelId);
    if (!hostel) {
      hostelLines.add("Students without a hostel block", year);
    } else {
      const here = wardens.filter(
        (a) => a.hostelId === hostel.id && (a.year === "all" || a.year === year)
      );
      if (!here.some((a) => a.level === "deputy_warden" && coversFloor(a, floor))) {
        hostelLines.add(
          `${hostel.name}, ${floor ? floorLabel(floor) : "no floor"}: no deputy warden`,
          year
        );
      }
      if (!here.some((a) => a.level === "chief_warden")) {
        hostelLines.add(`${hostel.name}: no associate warden`, year);
      }
    }

    const department = input.departments.find((d) => findName(d.classes, className));
    if (!department) {
      academicLines.add(`${className || "No class"}: not in any department`, year);
      continue;
    }
    if (!tutors.some((a) => a.year === year && isSameName(a.className, className))) {
      academicLines.add(`${className}: no tutor`, year);
    }
    if (!department.acUids?.some(works)) {
      departmentLines.add(`${department.name}: no Academic Coordinator`);
    }
    if (year === "1" ? !works(input.firstYearHodUid) : !works(department.hodUid)) {
      departmentLines.add(year === "1" ? "First years: no HOD" : `${department.name}: no HOD`);
    }
  }
  return {
    hostels: hostelLines.list(),
    academics: [...[...departmentLines].sort(), ...academicLines.list()],
  };
}
