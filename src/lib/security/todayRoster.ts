import { getPassesLeavingToday } from "@/lib/outpass/livePasses";
import type { Outpass } from "@/lib/types";

const ROSTER_STATUSES: Outpass["status"][] = [
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
  "RETURNED",
  "CLOSED_COMPLETED",
];

/**
 * Everyone scheduled to leave (or already out/back) today, by IST calendar
 * day — shown above the recent-activity list so security can see who to
 * expect, not just who already scanned. Limited to the statuses that actually
 * involve the gate (skips dead/never-issued requests).
 */
export async function getTodaysOutpasses(maxAgeMs?: number): Promise<Outpass[]> {
  return (await getPassesLeavingToday(maxAgeMs))
    .filter((outpass) => ROSTER_STATUSES.includes(outpass.status))
    .sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));
}
