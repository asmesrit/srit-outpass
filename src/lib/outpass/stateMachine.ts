import type { OutpassStatus } from "@/lib/types";

// Canonical outpass lifecycle state machine.
// Server actions MUST call assertTransition() before writing any `status`
// change to Firestore so illegal jumps are rejected consistently everywhere.
//
// Happy path:
//   DRAFT -> PENDING_SLOT -> SLOT_ALLOTTED -> PARENT_VERIFIED
//         -> TUTOR_APPROVED -> DEPUTY_WARDEN_APPROVED -> CHIEF_WARDEN_APPROVED
//         -> PASS_ISSUED -> OUT -> RETURNED -> CLOSED_COMPLETED
//
// Decline/reject branches terminate into their CLOSED_* state.
// CANCELLED is reachable from every non-terminal status.
// OVERDUE is reachable from PASS_ISSUED and OUT (a late-return flag), and can
// still resolve forward into RETURNED / CLOSED_COMPLETED, or CANCELLED.
export const ALLOWED_TRANSITIONS: Record<OutpassStatus, OutpassStatus[]> = {
  DRAFT: ["PENDING_SLOT", "CANCELLED"],
  PENDING_SLOT: ["SLOT_ALLOTTED", "CANCELLED"],
  SLOT_ALLOTTED: ["PARENT_VERIFIED", "PARENT_DECLINED", "CANCELLED"],
  PARENT_VERIFIED: ["TUTOR_APPROVED", "TUTOR_REJECTED", "CANCELLED"],
  PARENT_DECLINED: ["CLOSED_DECLINED", "CANCELLED"],
  CLOSED_DECLINED: [],
  TUTOR_APPROVED: ["DEPUTY_WARDEN_APPROVED", "CANCELLED"],
  TUTOR_REJECTED: ["CLOSED_REJECTED", "CANCELLED"],
  CLOSED_REJECTED: [],
  DEPUTY_WARDEN_APPROVED: ["CHIEF_WARDEN_APPROVED", "CANCELLED"],
  CHIEF_WARDEN_APPROVED: ["PASS_ISSUED", "CANCELLED"],
  PASS_ISSUED: ["OUT", "OVERDUE", "CANCELLED"],
  OUT: ["RETURNED", "OVERDUE", "CANCELLED"],
  RETURNED: ["CLOSED_COMPLETED", "CANCELLED"],
  CLOSED_COMPLETED: [],
  CANCELLED: [],
  OVERDUE: ["RETURNED", "CLOSED_COMPLETED", "CANCELLED"],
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
