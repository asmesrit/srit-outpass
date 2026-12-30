import { fromInputValue, toInputValue } from "@/lib/formatDate";

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_EXPORT_DAYS = 366;

export type ExportRange =
  | { ok: true; start: string; /** Not included. */ end: string }
  | { ok: false; error: string };

/** The moment a day like "2026-12-30" starts in IST, or null if there is no such day. */
function startOfDay(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const iso = fromInputValue(`${day}T00:00`);
  // "2027-02-30" would otherwise become 2 March.
  return iso && toInputValue(new Date(iso)).slice(0, 10) === day ? iso : null;
}

/** Both days are included, in IST. Checked on the page and again on the server. */
export function readExportRange(from: string, to: string): ExportRange {
  const start = startOfDay(from);
  const lastDay = startOfDay(to);
  if (!start || !lastDay) return { ok: false, error: "Choose a start date and an end date." };
  if (lastDay < start) return { ok: false, error: "The end date is before the start date." };
  const end = Date.parse(lastDay) + DAY_MS;
  if (end - Date.parse(start) > MAX_EXPORT_DAYS * DAY_MS) {
    return { ok: false, error: "Choose one year or less at a time." };
  }
  return { ok: true, start, end: new Date(end).toISOString() };
}
