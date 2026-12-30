import type { OutpassStatus } from "@/lib/types";

/** Each step of a pass, in the words people see. */
export const STATUS_LABELS: Record<OutpassStatus, string> = {
  DRAFT: "Draft",
  PENDING_TUTOR: "Waiting for Tutor",
  PENDING_AC: "Waiting for AC",
  PENDING_HOD: "Waiting for HOD",
  PENDING_SLOT: "Awaiting Slot",
  SLOT_ALLOTTED: "Slot Allotted",
  PARENT_VERIFIED: "Parent Verified",
  PARENT_DECLINED: "Parent Declined",
  CLOSED_DECLINED: "Closed (Declined)",
  TUTOR_APPROVED: "Tutor Approved",
  TUTOR_REJECTED: "Tutor Rejected",
  CLOSED_REJECTED: "Closed (Rejected)",
  DEPUTY_WARDEN_APPROVED: "Deputy Warden Approved",
  CHIEF_WARDEN_APPROVED: "Associate Warden Approved",
  PASS_ISSUED: "Pass Issued",
  OUT: "Out of Hostel",
  RETURNED: "Returned",
  CLOSED_COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  OVERDUE: "Overdue",
};
