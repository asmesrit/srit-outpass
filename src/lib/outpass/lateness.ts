import { adminDb } from "@/lib/firebase/admin";
import type { Outpass } from "@/lib/types";

// A return up to this many minutes past the expected time needs no
// explanation — traffic, a late bus, etc. Past it, the student must say
// why before they're allowed to take a new outpass.
export const LATE_RETURN_GRACE_MINUTES = 90;

/**
 * True when this outpass's return was recorded more than
 * LATE_RETURN_GRACE_MINUTES late and the student hasn't explained why yet.
 * Used both to gate new-outpass creation (createOutpass in
 * studentActions.ts) and to show the required reason form on the pass's
 * own detail page.
 */
export function isUnresolvedLateReturn(outpass: Outpass): boolean {
  if (outpass.status !== "RETURNED" && outpass.status !== "CLOSED_COMPLETED") return false;
  if (!outpass.enteringDateTimeActual) return false;
  if (outpass.lateReturnReason) return false;

  const expected = new Date(outpass.enteringDateTimeExpected).getTime();
  const actual = new Date(outpass.enteringDateTimeActual).getTime();
  const lateMinutes = (actual - expected) / (60 * 1000);

  return lateMinutes > LATE_RETURN_GRACE_MINUTES;
}

/**
 * The student's own unresolved-late-return pass, if any — used both to
 * block createOutpass() and to steer the new-outpass page toward the
 * blocking pass instead of a form the student can't submit anyway. Such a
 * pass is still RETURNED: it is only completed once the reason is given.
 */
export async function findUnresolvedLateReturn(studentUid: string): Promise<Outpass | null> {
  const snap = await adminDb
    .collection("outpasses")
    .where("studentId", "==", studentUid)
    .where("status", "==", "RETURNED")
    .get();

  const outpass = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass)
    .find(isUnresolvedLateReturn);

  return outpass ?? null;
}
