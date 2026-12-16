import { adminDb } from "@/lib/firebase/admin";
import { getISTDayRange } from "@/lib/formatDate";
import type { Outpass } from "@/lib/types";

const ROSTER_STATUSES: Outpass["status"][] = [
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
  "RETURNED",
  "CLOSED_COMPLETED",
];

/**
 * Everyone scheduled to leave (or already out/back) today, by IST
 * calendar day — shown above the recent-activity list so security can see
 * who to expect, not just who already scanned. Single-field range query
 * on `leavingDateTime`, filtered to the statuses that actually involve the
 * gate (skips dead/never-issued requests), status/name-sorted in JS.
 */
export async function getTodaysOutpasses(): Promise<Outpass[]> {
  const { start, end } = getISTDayRange();

  const snap = await adminDb
    .collection("outpasses")
    .where("leavingDateTime", ">=", start)
    .where("leavingDateTime", "<=", end)
    .get();

  return snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass)
    .filter((outpass) => ROSTER_STATUSES.includes(outpass.status))
    .sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));
}
