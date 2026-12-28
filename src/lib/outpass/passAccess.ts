import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { needsTutor } from "@/lib/outpass/leave";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { getTutorUidsForClass, isTutorResponsibleFor } from "@/lib/tutor/routing";
import { getWardenUidsFor, listWardenLeaves } from "@/lib/warden/routing";
import type { Outpass, UserProfile } from "@/lib/types";

// What a member of staff may see and do on one pass. Decides which buttons the
// pass page shows; every action checks again by itself before changing anything.

export type PassAction =
  | "slot"
  | "verify"
  | "tutor"
  | "deputy"
  | "chief"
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
  let canView = has("admin") || has("security");
  let showParentPhone = has("admin");

  // Only passes made before the hostel was stored on them need the profile.
  const hostelId =
    s.hostelId ??
    ((await adminDb.collection("users").doc(outpass.studentId).get()).data() as
      | UserProfile
      | undefined)?.hostelId;
  const place = hostelId ? { hostelId, year: s.year, floor: s.floor } : null;
  const isWarden = async (level: "deputy_warden" | "chief_warden") =>
    has("admin") ||
    (has(level) && !!place && (await getWardenUidsFor(place, level)).includes(user.uid));
  const [isDeputy, isChief] = await Promise.all([isWarden("deputy_warden"), isWarden("chief_warden")]);
  const isTutor =
    has("admin") || (has("tutor") && (await isTutorResponsibleFor(user.uid, s.className, s.year)));

  if (isDeputy || isChief || isTutor) {
    canView = true;
    showParentPhone = true;
  }
  if ((isDeputy || isChief) && status === "PENDING_SLOT") actions.add("slot");
  if ((isDeputy || isChief) && status === "SLOT_ALLOTTED") actions.add("verify");
  if (
    isTutor &&
    needsTutor(outpass) &&
    ["PENDING_SLOT", "SLOT_ALLOTTED", "PARENT_VERIFIED"].includes(status)
  ) {
    actions.add("tutor");
  }
  if (isDeputy && (status === "PARENT_VERIFIED" || status === "TUTOR_APPROVED")) {
    const waitsForTutor =
      needsTutor(outpass) && (await getTutorUidsForClass(s.className, s.year)).length > 0;
    if (!waitsForTutor) actions.add("deputy");
  }
  if (isChief && status === "DEPUTY_WARDEN_APPROVED") actions.add("chief");
  if (isDeputy && outpass.extensionRequest?.status === "pending") actions.add("extension");
  if (
    has("admin") &&
    ["PENDING_SLOT", "SLOT_ALLOTTED", "PARENT_VERIFIED", "TUTOR_APPROVED", "DEPUTY_WARDEN_APPROVED"].includes(status)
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
  return user.roles.includes("print_shop")
    ? "This pass hasn't been sent to the print shop."
    : "This student isn't assigned to you.";
}

/** What a request is waiting for, in words. */
export function waitingFor(outpass: Outpass): string {
  switch (outpass.status) {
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
      return "Waiting for the chief warden's approval.";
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
