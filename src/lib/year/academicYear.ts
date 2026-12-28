import { dayKey } from "@/lib/formatDate";
import type { AcademicYear } from "@/lib/types";

// When the academic year changes, and what it is called. Pure functions.

export const DEFAULT_YEAR_MONTH = 6;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// A change made up to this long before the chosen month counts for that year.
const EARLY_MONTHS = 3;
const DUE_MONTHS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "2027-28" for a change made during 2027. */
export function yearLabel(iso: string): string {
  const year = Number(dayKey(iso).slice(0, 4));
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

/** True for four months from the 1st of the chosen month, until it is done. */
export function isYearChangeDue(month: number, lastChangeAt: string | null, now: string): boolean {
  const [year, current] = dayKey(now).split("-").map(Number) as [number, number];
  if (current < month || current >= month + DUE_MONTHS) return false;
  const counts = Date.UTC(year, month - 1 - EARLY_MONTHS, 1);
  return !lastChangeAt || Date.parse(lastChangeAt) < counts;
}

/** The next year of study, or null for final years, who leave. */
export function nextYear(year: AcademicYear): AcademicYear | null {
  return year === "4" ? null : (String(Number(year) + 1) as AcademicYear);
}

// New first years may be added just before the change. They belong to the new
// year already, so they are left where they are.
const NEWCOMER_DAYS = 60;

export function isNewcomer(year: AcademicYear, addedAt: string | undefined, now: number): boolean {
  return year === "1" && Boolean(addedAt) && now - Date.parse(addedAt!) < NEWCOMER_DAYS * DAY_MS;
}
