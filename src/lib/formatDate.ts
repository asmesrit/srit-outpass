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
