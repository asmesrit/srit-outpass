import type { OutpassStatus } from "@/lib/types";

// Once the chief warden has already signed off, cancelling means backing
// out of a trip everyone (tutor, parent, both wardens) already signed off
// on — the student owes a reason at that point, not just a confirm click.
// Shared between src/lib/outpass/studentActions.ts (cancelOutpass) and the
// pass detail page/CancelButton — pulled out of studentActions.ts because
// that file has a top-level "use server" directive, which requires every
// one of its exports to be an async function (a plain array export breaks
// the build).
export const REASON_REQUIRED_STATUSES: OutpassStatus[] = [
  "CHIEF_WARDEN_APPROVED",
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
];
