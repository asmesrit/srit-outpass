import type { OutpassStatus } from "@/lib/types";
import clsx from "clsx";

const STATUS_LABELS: Record<OutpassStatus, string> = {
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

type StatusTone = "warning" | "primary" | "accent" | "success" | "danger";

const STATUS_TONES: Record<OutpassStatus, StatusTone> = {
  DRAFT: "warning",
  PENDING_TUTOR: "warning",
  PENDING_AC: "warning",
  PENDING_HOD: "warning",
  PENDING_SLOT: "warning",
  SLOT_ALLOTTED: "warning",
  PARENT_VERIFIED: "primary",
  PARENT_DECLINED: "danger",
  CLOSED_DECLINED: "danger",
  TUTOR_APPROVED: "primary",
  TUTOR_REJECTED: "danger",
  CLOSED_REJECTED: "danger",
  DEPUTY_WARDEN_APPROVED: "primary",
  CHIEF_WARDEN_APPROVED: "primary",
  PASS_ISSUED: "accent",
  OUT: "accent",
  RETURNED: "success",
  CLOSED_COMPLETED: "success",
  CANCELLED: "danger",
  OVERDUE: "danger",
};

const TONE_CLASSES: Record<StatusTone, string> = {
  warning: "bg-warning/15 text-warning border-warning/30",
  primary: "bg-primary/10 text-primary border-primary/25",
  accent: "bg-accent/15 text-accent-dark border-accent/30",
  success: "bg-success/15 text-success border-success/30",
  danger: "bg-danger/10 text-danger border-danger/25",
};

export function StatusBadge({ status, className }: { status: OutpassStatus; className?: string }) {
  const tone = STATUS_TONES[status];
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        TONE_CLASSES[tone],
        className
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
