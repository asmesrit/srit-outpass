import "server-only";

import { signatureForSigning } from "@/lib/signatures";
import type { ApprovalRecord, UserProfile } from "@/lib/types";

/** A signed decision. Throws if this person hasn't drawn a signature yet. */
export async function signDecision(
  user: UserProfile,
  decision: ApprovalRecord["decision"] = "approved"
): Promise<ApprovalRecord> {
  return {
    by: user.uid,
    name: user.name,
    at: new Date().toISOString(),
    decision,
    signatureUrl: await signatureForSigning(user),
  };
}

/** Adds to a decision that the admin or the Chief Warden made it for the usual person. */
export function inPlace(approval: ApprovalRecord, user: UserProfile): ApprovalRecord {
  return { ...approval, inPlaceAs: user.roles.includes("admin") ? "admin" : "head_warden" };
}
