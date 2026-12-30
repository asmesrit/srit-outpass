// Shared date/time formatting for display. This app is India-only (SRIT is
// in Coimbatore), so every timestamp should always render in IST —
// regardless of where it's rendered.
//
// Several of these formatters run inside Server Components, where
// `new Date(iso).toLocaleString()` executes on the Vercel serverless
// function (UTC), not the viewer's browser — the resulting string is sent
// as-is, so every visitor saw UTC times with no way to get IST without an
// explicit `timeZone` option. Always use these helpers instead of calling
// `toLocaleString`/`toLocaleDateString` directly on a date derived from
// stored ISO timestamps.

const IST_TIME_ZONE = "Asia/Kolkata";

/** e.g. "15 Dec 2026, 10:47 am" */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    timeZone: IST_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** e.g. "15 Dec 2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    timeZone: IST_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * UTC instant bounds for "today" in IST, as ISO strings — i.e. the range
 * to use in a Firestore query so that a `leavingDateTime` stored as a UTC
 * ISO string is matched against the calendar day it falls on *in IST*, not
 * in UTC. IST has a fixed +5:30 offset with no DST, so this is plain
 * arithmetic: shift "now" into IST wall-clock time, floor it to midnight,
 * then shift that midnight back to the UTC instant it represents.
 */
export function getISTDayRange(now: Date = new Date()): { start: string; end: string } {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const istMidnight = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate()
  );
  const start = new Date(istMidnight - IST_OFFSET_MS);
  const end = new Date(istMidnight + 24 * 60 * 60 * 1000 - IST_OFFSET_MS);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** e.g. "Tue, 29 Dec 2026" */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    timeZone: IST_TIME_ZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** A date and time as a `datetime-local` input holds it, in IST. */
export function toInputValue(date: Date = new Date()): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/**
 * The moment typed into a `datetime-local` input. Always read as IST, so a
 * phone set to another time zone can't shift it. Null if it isn't a date.
 */
export function fromInputValue(value: string): string | null {
  const ms = Date.parse(`${value.slice(0, 16)}:00+05:30`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** The year in IST. The server's own clock is still in last year until 5:30 am on 1 January. */
export function thisYear(now: Date = new Date()): number {
  return Number(toInputValue(now).slice(0, 4));
}

/** The calendar day in IST, e.g. "2026-12-29". */
export function dayKey(iso: string): string {
  return toInputValue(new Date(iso)).slice(0, 10);
}

/**
 * True for a time that has already gone. Inputs only hold whole minutes, so the
 * current minute counts as now, and one more allows for a slow connection.
 */
export function isPastTime(iso: string, now: number = Date.now()): boolean {
  const minute = 60 * 1000;
  return Date.parse(iso) < Math.floor(now / minute) * minute - minute;
}
