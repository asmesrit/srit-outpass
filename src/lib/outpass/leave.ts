import type { Outpass, OutpassStatus, UserRole } from "@/lib/types";

// A student who takes leave fills in the college's HL2 leave form as well. The
// class tutor approves the form and the outpass together, then the Academic
// Coordinator (AC) and the HOD approve the form, and only then do the wardens
// get the request. An ordinary outpass goes straight to the wardens.

export type LeaveStep = "tutor" | "ac" | "hod";

export const LEAVE_STEP_LABELS: Record<LeaveStep, string> = {
  tutor: "Tutor",
  ac: "Academic Coordinator",
  hod: "HOD",
};

export const LEAVE_STEP_ROLES: Record<LeaveStep, UserRole> = {
  tutor: "tutor",
  ac: "academic_coordinator",
  hod: "hod",
};

/** Where each step leads once it is approved. */
export const NEXT_LEAVE_STATUS: Partial<Record<OutpassStatus, OutpassStatus>> = {
  PENDING_TUTOR: "PENDING_AC",
  PENDING_AC: "PENDING_HOD",
  PENDING_HOD: "PENDING_SLOT",
};

/** The statuses in which the wardens have nothing to do yet. */
export const BEFORE_WARDENS = Object.keys(NEXT_LEAVE_STATUS) as OutpassStatus[];

export function needsTutor(outpass: Pick<Outpass, "isLeave" | "tutorApproval">): boolean {
  return outpass.isLeave === true && !outpass.tutorApproval;
}

/** Whose decision a leave request is waiting for, or null if it is nobody's of these. */
export function leaveStepOf(
  outpass: Pick<Outpass, "status" | "isLeave" | "tutorApproval">
): LeaveStep | null {
  switch (outpass.status) {
    case "PENDING_TUTOR":
      return "tutor";
    case "PENDING_AC":
      return "ac";
    case "PENDING_HOD":
      return "hod";
    // Leave requested before the form was added went to the tutor and the
    // wardens at the same time.
    case "PENDING_SLOT":
    case "SLOT_ALLOTTED":
    case "PARENT_VERIFIED":
      return needsTutor(outpass) ? "tutor" : null;
    default:
      return null;
  }
}

/** The leave form can be printed once everyone in the department has approved it. */
export const isLeaveFormApproved = (outpass: Pick<Outpass, "leaveForm" | "hodApproval">) =>
  Boolean(outpass.leaveForm) && outpass.hodApproval?.decision === "approved";

export const requestTypeLabel = (outpass: Pick<Outpass, "isLeave">) =>
  outpass.isLeave ? "Leave" : "Outpass";
