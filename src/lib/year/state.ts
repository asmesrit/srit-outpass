import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import type { ImportedStudent } from "@/lib/studentImport";
import type { AcademicYear, TutorAssignment } from "@/lib/types";
import { DEFAULT_YEAR_MONTH } from "@/lib/year/academicYear";

/**
 * How far the latest change of academic year has got. It works through a few
 * students at a time, so it can be stopped by a lost connection and continued.
 */
export interface YearRun {
  id: string;
  label: string; // "2027-28"
  startedAt: string; // ISO timestamp
  stage: "moving" | "done" | "undoing" | "undone";
  // How many of `total` are done in this stage.
  position: number;
  total: number;
}

export interface YearState {
  month: number;
  run: YearRun | null;
}

/**
 * What a change does, saved before it starts so that it can be continued and
 * undone. Kept in `yearChanges`, which the security rules don't open to anyone.
 */
export interface YearPlan {
  items: YearItem[];
  // As they were before the change.
  tutors: TutorAssignment[];
}

export type YearItem =
  | { uid: string; year: AcademicYear }
  // Imported, but never signed in. Final years are taken off the list, so
  // everything about them is kept here.
  | { email: string; year: AcademicYear; removed?: ImportedStudent };

export const yearStateRef = () => adminDb.collection("config").doc("academicYear");
export const yearPlanRef = (id: string) => adminDb.collection("yearChanges").doc(id);

export function toYearState(data: Partial<YearState> | undefined): YearState {
  return { month: data?.month ?? DEFAULT_YEAR_MONTH, run: data?.run ?? null };
}

export async function getYearState(): Promise<YearState> {
  return toYearState((await yearStateRef().get()).data());
}

/** When the academic year last changed, or null if never (or undone). */
export function lastChangeAt({ run }: YearState): string | null {
  return run && run.stage !== "undone" ? run.startedAt : null;
}
