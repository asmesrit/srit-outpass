import type { OutpassStatus } from "@/lib/types";

// Canonical outpass lifecycle state machine.
// Server actions MUST call assertTransition() before writing any `status`
// change to Firestore so illegal jumps are rejected consistently everywhere.
//
// Tutor approval is a pure side-channel signature — it never gates the
// deputy/chief warden chain. A tutor can approve or reject at any point
// from submission up to (and even after) the parent-verification call,
// but the ONLY thing that ever unblocks the deputy warden is the parent
// being verified; the warden never waits on the tutor (tutors aren't
// always reachable — holidays, weekends, etc). Tutor rejection is the one
// exception that still closes the whole request (see approveAsTutor in
// wardenActions.ts) — rejecting is a real stop, just approving isn't a
// real "go".
//
// Happy path:
//   DRAFT -> PENDING_SLOT -> SLOT_ALLOTTED -> PARENT_VERIFIED
//   -> DEPUTY_WARDEN_APPROVED -> CHIEF_WARDEN_APPROVED -> PASS_ISSUED
//   -> OUT -> RETURNED -> CLOSED_COMPLETED
// (tutorApproval can be written at any point in PENDING_SLOT/SLOT_ALLOTTED/
// PARENT_VERIFIED without ever appearing in the above — see
// TUTOR_ACTIONABLE_STATUSES in wardenActions.ts.)
//
// Decline/reject branches terminate into their CLOSED_* state directly, from
// whichever of PENDING_SLOT/SLOT_ALLOTTED/PARENT_VERIFIED the request was at
// when the decline/reject happened.
// CANCELLED is reachable from every non-terminal status up to OUT. An OVERDUE
// or RETURNED pass can't be cancelled — that would erase a late return
// without the explanation the student owes.
// OVERDUE is set on an OUT pass once its return time plus the grace period
// has passed (see lifecycle.ts), and resolves forward into RETURNED /
// CLOSED_COMPLETED when the student is scanned back in.
// RETURNED means "back, but late and not yet explained". An on-time return,
// or a late one once explained, goes on to CLOSED_COMPLETED.
//
// TUTOR_APPROVED is kept in the enum/map below ONLY so any outpass that
// reached it under the old (pre tutor-gate-removal) logic can still be
// carried forward by a warden — no action sets this status anymore.
export const ALLOWED_TRANSITIONS: Record<OutpassStatus, OutpassStatus[]> = {
  DRAFT: ["PENDING_SLOT", "CANCELLED"],
  PENDING_SLOT: ["SLOT_ALLOTTED", "CLOSED_REJECTED", "CANCELLED"],
  SLOT_ALLOTTED: ["PARENT_VERIFIED", "PARENT_DECLINED", "CLOSED_REJECTED", "CANCELLED"],
  PARENT_VERIFIED: ["DEPUTY_WARDEN_APPROVED", "CLOSED_REJECTED", "CANCELLED"],
  PARENT_DECLINED: ["CLOSED_DECLINED", "CANCELLED"],
  CLOSED_DECLINED: [],
  // Legacy-only — see the comment above the whole map.
  TUTOR_APPROVED: ["DEPUTY_WARDEN_APPROVED", "CANCELLED"],
  TUTOR_REJECTED: ["CLOSED_REJECTED", "CANCELLED"],
  CLOSED_REJECTED: [],
  DEPUTY_WARDEN_APPROVED: ["CHIEF_WARDEN_APPROVED", "CANCELLED"],
  CHIEF_WARDEN_APPROVED: ["PASS_ISSUED", "CANCELLED"],
  PASS_ISSUED: ["OUT", "OVERDUE", "CANCELLED"],
  OUT: ["RETURNED", "OVERDUE", "CANCELLED"],
  RETURNED: ["CLOSED_COMPLETED"],
  CLOSED_COMPLETED: [],
  CANCELLED: [],
  OVERDUE: ["RETURNED", "CLOSED_COMPLETED"],
};

/** Returns true if `status` is a terminal state (no further transitions
 * allowed) — closed/completed/rejected/declined/cancelled. Useful for
 * "do I have an active outpass right now" checks. */
export function isTerminalStatus(status: OutpassStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}

/** Returns true if `from -> to` is a legal status transition. */
export function canTransition(from: OutpassStatus, to: OutpassStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Throws a descriptive Error if `from -> to` is not a legal status
 * transition. Call this before every Firestore `status` write.
 */
export function assertTransition(from: OutpassStatus, to: OutpassStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(
      `Illegal outpass status transition: ${from} -> ${to}. Allowed from ${from}: [${ALLOWED_TRANSITIONS[from]?.join(", ") ?? ""}]`
    );
  }
}

/**
 * Generates a human-facing pass code: SRIT-{currentYear}-{sequence padded to 6 digits}
 * e.g. generatePassCode(482) -> "SRIT-2026-000482"
 */
export function generatePassCode(sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequenceNumber).padStart(6, "0");
  return `SRIT-${year}-${padded}`;
}
