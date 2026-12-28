import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { isAcademicStaffOf, isLeaveApprover } from "@/lib/academics";
import { BEFORE_WARDENS, leaveStepOf, needsTutor } from "@/lib/outpass/leave";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { coversAllBlocks, hasAnyRole } from "@/lib/roles";
import { getTutorUidsForClass, isTutorResponsibleFor } from "@/lib/tutor/routing";
import { getWardenUidsFor, listWardenLeaves } from "@/lib/warden/routing";
import type { Outpass, UserProfile } from "@/lib/types";

// What a member of staff may see and do on one pass. Decides which buttons the
// pass page shows; every action checks again by itself before changing anything.

export type PassAction =
  | "leave"
  | "slot"
  | "verify"
  | "deputy"
  | "associate"
  | "extension"
  | "override"
  | "exit"
  | "entry"
  | "printed";

export interface PassAccess {
  /** Why this person can't open the pass, or null if they can. */
  refusal: string | null;
  actions: PassAction[];
  /** The gate and the print shop don't need the parent's number. */
  showParentPhone: boolean;
}

export async function getPassAccess(user: UserProfile, outpass: Outpass): Promise<PassAccess> {
  const has = (role: UserProfile["roles"][number]) => user.roles.includes(role);
  const { status, studentSnapshot: s } = outpass;
  const actions = new Set<PassAction>();
  const anyBlock = coversAllBlocks(user);
  let canView = anyBlock || has("security");
  let showParentPhone = anyBlock;

  // Only passes made before the hostel was stored on them need the profile.
  const hostelId =
    s.hostelId ??
    ((await adminDb.collection("users").doc(outpass.studentId).get()).data() as
      | UserProfile
      | undefined)?.hostelId;
  const place = hostelId ? { hostelId, year: s.year, floor: s.floor } : null;
  const isWarden = async (level: "deputy_warden" | "chief_warden") =>
    anyBlock ||
    (has(level) && !!place && (await getWardenUidsFor(place, level)).includes(user.uid));
  const [isDeputy, isAssociate] = await Promise.all([isWarden("deputy_warden"), isWarden("chief_warden")]);
  const isTutor =
    has("admin") || (has("tutor") && (await isTutorResponsibleFor(user.uid, s.className, s.year)));

  const isAcademic =
    (has("academic_coordinator") || has("hod")) &&
    outpass.isLeave === true &&
    (await isAcademicStaffOf(user.uid, s));

  if (isDeputy || isAssociate || isTutor || isAcademic) {
    canView = true;
    showParentPhone = true;
  }
  if ((isDeputy || isAssociate) && status === "PENDING_SLOT") actions.add("slot");
  if ((isDeputy || isAssociate) && status === "SLOT_ALLOTTED") actions.add("verify");
  const leaveStep = leaveStepOf(outpass);
  if (leaveStep && (has("admin") || (await isLeaveApprover(user, leaveStep, outpass)))) {
    actions.add("leave");
  }
  if (isDeputy && (status === "PARENT_VERIFIED" || status === "TUTOR_APPROVED")) {
    const waitsForTutor =
      needsTutor(outpass) && (await getTutorUidsForClass(s.className, s.year)).length > 0;
    if (!waitsForTutor) actions.add("deputy");
  }
  if (isAssociate && status === "DEPUTY_WARDEN_APPROVED") actions.add("associate");
  if (isDeputy && outpass.extensionRequest?.status === "pending") actions.add("extension");
  if (
    has("admin") &&
    [
      ...BEFORE_WARDENS,
      "PENDING_SLOT",
      "SLOT_ALLOTTED",
      "PARENT_VERIFIED",
      "TUTOR_APPROVED",
      "DEPUTY_WARDEN_APPROVED",
    ].includes(status)
  ) {
    actions.add("override");
  }
  if (has("security")) {
    if (status === "PASS_ISSUED") actions.add("exit");
    if (status === "OUT" || status === "OVERDUE") actions.add("entry");
  }
  if (has("print_shop") && outpass.printRequest) {
    canView = true;
    if (outpass.printRequest.status === "requested" && ["PASS_ISSUED", "OUT"].includes(status)) {
      actions.add("printed");
    }
  }

  return {
    refusal: canView ? null : await refusalFor(user),
    actions: [...actions],
    showParentPhone,
  };
}

async function refusalFor(user: UserProfile): Promise<string> {
  const now = new Date().toISOString();
  const leave = (await listWardenLeaves()).find(
    (l) => l.wardenUid === user.uid && l.startsAt <= now
  );
  if (leave) {
    return `${leave.substituteName} is handling your students until ${formatDateTime(leave.endsAt)}.`;
  }
  if (user.roles.includes("print_shop")) return "This pass hasn't been sent to the print shop.";
  return hasAnyRole(user.roles, ["academic_coordinator", "hod"])
    ? "Only leave requests of your own department's students come to you."
    : "This student isn't assigned to you.";
}

/** What a request is waiting for, in words. */
export function waitingFor(outpass: Outpass): string {
  switch (outpass.status) {
    case "PENDING_TUTOR":
      return "Leave: waiting for the class tutor to call the parent and approve.";
    case "PENDING_AC":
      return `Leave: waiting for the Academic Coordinator${
        outpass.leaveForm ? `, ${outpass.leaveForm.acName}` : ""
      }.`;
    case "PENDING_HOD":
      return "Leave: waiting for the HOD.";
    case "PENDING_SLOT":
      return "Waiting for a warden to set the parent call time.";
    case "SLOT_ALLOTTED":
      return `Waiting for the parent call${
        outpass.verificationSlotDateTime ? ` at ${formatDateTime(outpass.verificationSlotDateTime)}` : ""
      }.`;
    case "PARENT_VERIFIED":
    case "TUTOR_APPROVED":
      return needsTutor(outpass)
        ? "Leave: waiting for the class tutor, then the deputy warden."
        : "Waiting for the deputy warden's approval.";
    case "DEPUTY_WARDEN_APPROVED":
      return "Waiting for the associate warden's approval.";
    case "PASS_ISSUED":
      return `Approved. The student can leave from ${formatDateTime(outpass.leavingDateTime)}.`;
    case "OUT":
    case "OVERDUE":
      return "The student is out.";
    case "RETURNED":
      return "Back late. The student still has to explain why.";
    default:
      return isTerminalStatus(outpass.status) ? "This request is finished." : "";
  }
}
