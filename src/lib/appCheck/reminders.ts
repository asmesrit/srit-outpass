import "server-only";

import { findProblems } from "@/lib/appCheck/problems";
import { adminDb } from "@/lib/firebase/admin";
import { countOf } from "@/lib/names";
import { notifyAdmins } from "@/lib/notifications";
import { isYearChangeDue } from "@/lib/year/academicYear";
import { getYearState, lastChangeAt } from "@/lib/year/state";

// Tells the admins what needs doing, so that the app keeps running without
// anyone who knows the code. A missed backup has its own daily reminder in
// src/lib/backup/state.ts.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

interface ReminderState {
  dailyAt?: number;
  weeklyAt?: number;
}

let lastCheckAt = 0;

/** Runs off normal use of the app like syncPassLifecycle, and never throws. */
export async function remindAdmins(): Promise<void> {
  const now = Date.now();
  if (now - lastCheckAt < HOUR_MS) return;
  lastCheckAt = now;
  try {
    const ref = adminDb.collection("config").doc("reminders");
    const isDue = (state: ReminderState) => now - (state.dailyAt ?? 0) >= DAY_MS;
    if (!isDue(((await ref.get()).data() as ReminderState | undefined) ?? {})) return;

    // Only one server gets to send them.
    const weekly = await adminDb.runTransaction(async (tx) => {
      const state = ((await tx.get(ref)).data() as ReminderState | undefined) ?? {};
      if (!isDue(state)) return null;
      const isWeekly = now - (state.weeklyAt ?? 0) >= WEEK_MS;
      tx.set(ref, { ...state, dailyAt: now, ...(isWeekly ? { weeklyAt: now } : {}) });
      return isWeekly;
    });
    if (weekly === null) return;

    const year = await getYearState();
    if (isYearChangeDue(year.month, lastChangeAt(year), new Date(now).toISOString())) {
      await notifyAdmins({
        title: "Start the new academic year",
        body: "Once the results are final, move the students up before adding new first years.",
        data: { url: "/admin/year" },
      });
    }
    if (!weekly) return;
    const problems = await findProblems();
    if (problems.length > 0) {
      await notifyAdmins({
        title: `App Check: ${countOf(problems.length, "thing")} to put right`,
        body: problems.map((p) => p.title).join(". ") + ".",
        data: { url: "/admin/check" },
      });
    }
  } catch (err) {
    console.error("remindAdmins failed", err);
  }
}
