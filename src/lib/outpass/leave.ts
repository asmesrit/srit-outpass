import type { Outpass } from "@/lib/types";

// The class tutor is only involved when a student takes leave. An ordinary
// outpass goes straight through the wardens.

export function needsTutor(outpass: Pick<Outpass, "isLeave" | "tutorApproval">): boolean {
  return outpass.isLeave === true && !outpass.tutorApproval;
}

export const requestTypeLabel = (outpass: Pick<Outpass, "isLeave">) =>
  outpass.isLeave ? "Leave" : "Outpass";
