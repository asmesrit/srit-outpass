import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { remindAdmins } from "@/lib/appCheck/reminders";
import { warnIfBackupMissed } from "@/lib/backup/state";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { LATE_RETURN_GRACE_MINUTES, isUnresolvedLateReturn } from "@/lib/outpass/lateness";
import { getWardenUidsFor } from "@/lib/warden/routing";
import type { AcademicYear, Outpass, OutpassStatus, UserProfile } from "@/lib/types";

// Moves passes along when time passes rather than when someone clicks:
//   OUT      -> OVERDUE           once the return time + grace period is over
//   RETURNED -> CLOSED_COMPLETED  when no explanation is owed (covers passes
//                                 returned before the gate scan did this)
//
// The free Firebase plan has no scheduled functions, so this runs off normal
// use of the app instead (the (protected) layout and /api/changes) — anyone
// having a page open keeps it going.
//
// Reading every student who is out every few minutes would use up the free
// plan's daily reads by itself. So each run looks only at passes whose time
// has run out since the last run, remembered in `config/passSync`. Once a day
// it checks everyone, for the rare pass that slips past (e.g. a student let
// out after their return time had already gone).
const SYNC_INTERVAL_MS = 5 * 60 * 1000;
const FULL_CHECK_MS = 24 * 60 * 60 * 1000;
const OVERLAP_MS = 10 * 60 * 1000;
let lastSyncAt = 0;

interface SyncState {
  checkedAt: number;
  fullCheckAt: number;
}

/** The status this pass should move to by itself right now, or null. */
export function nextAutomaticStatus(outpass: Outpass, now: number): OutpassStatus | null {
  if (outpass.status === "OUT") {
    const deadline =
      Date.parse(outpass.enteringDateTimeExpected) + LATE_RETURN_GRACE_MINUTES * 60 * 1000;
    return now > deadline ? "OVERDUE" : null;
  }
  if (outpass.status === "RETURNED") {
    return isUnresolvedLateReturn(outpass) ? null : "CLOSED_COMPLETED";
  }
  return null;
}

/** Never throws — callers are page renders that must not fail because of it. */
export async function syncPassLifecycle(): Promise<void> {
  const now = Date.now();
  if (now - lastSyncAt < SYNC_INTERVAL_MS) return;
  lastSyncAt = now;
  await warnIfBackupMissed();
  await remindAdmins();

  try {
    const stateRef = adminDb.collection("config").doc("passSync");
    const state = (await stateRef.get()).data() as SyncState | undefined;
    // Another server did this moments ago.
    if (state && now - state.checkedAt < SYNC_INTERVAL_MS) return;

    const fullCheck = !state || now - state.fullCheckAt >= FULL_CHECK_MS;
    const passes = adminDb.collection("outpasses");
    const graceMs = LATE_RETURN_GRACE_MINUTES * 60 * 1000;
    const query = fullCheck
      ? passes.where("status", "in", ["OUT", "RETURNED"])
      : passes
          .where(
            "enteringDateTimeExpected",
            ">=",
            new Date(state.checkedAt - graceMs - OVERLAP_MS).toISOString()
          )
          .where("enteringDateTimeExpected", "<=", new Date(now - graceMs).toISOString());
    const snap = await query
      .select("status", "enteringDateTimeExpected", "enteringDateTimeActual", "lateReturnReason")
      .get();

    const due = snap.docs.filter((doc) =>
      nextAutomaticStatus({ id: doc.id, ...doc.data() } as Outpass, now)
    );
    await Promise.all(due.map((doc) => advancePass(doc.id, now)));

    // Saved only after everything above worked, so a failed run is repeated.
    await stateRef.set({
      checkedAt: now,
      fullCheckAt: fullCheck ? now : state.fullCheckAt,
    } satisfies SyncState);
  } catch (err) {
    console.error("syncPassLifecycle failed", err);
  }
}

async function advancePass(outpassId: string, now: number): Promise<void> {
  const ref = adminDb.collection("outpasses").doc(outpassId);

  // Re-check inside a transaction: the gate may be scanning this student back
  // in right now, and two servers may be syncing at once. Only the one that
  // actually makes the change goes on to notify.
  const markedOverdue = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const outpass = { id: snap.id, ...snap.data() } as Outpass;
    const next = nextAutomaticStatus(outpass, now);
    if (!next) return null;

    // `updatedAt` stays as it was when completing, because Insights uses it
    // as the completion date and the student came back back then, not now.
    tx.update(ref, {
      status: next,
      ...(next === "OVERDUE" ? { updatedAt: new Date(now).toISOString() } : {}),
    });
    return next === "OVERDUE" ? outpass : null;
  });

  if (markedOverdue) await notifyOverdue(markedOverdue);
}

async function notifyOverdue(outpass: Outpass): Promise<void> {
  const expected = formatDateTime(outpass.enteringDateTimeExpected);

  await notifyUser(outpass.studentId, {
    title: "You are overdue",
    body: `You were expected back by ${expected} (${outpass.passCode}). Please return and report at the gate.`,
    data: { url: `/student/pass/${outpass.id}` },
  });

  const studentSnap = await adminDb.collection("users").doc(outpass.studentId).get();
  const student = studentSnap.data() as UserProfile | undefined;
  if (!student?.hostelId) return;

  const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
  const place = { hostelId: student.hostelId, year, floor: outpass.studentSnapshot.floor };
  const [deputies, associates] = await Promise.all([
    getWardenUidsFor(place, "deputy_warden"),
    getWardenUidsFor(place, "chief_warden"),
  ]);
  await notifyUsers([...new Set([...deputies, ...associates])], {
    title: "Student overdue",
    body: `${outpass.studentSnapshot.name} (${outpass.passCode}) was expected back by ${expected} and has not returned.`,
    data: { url: `/staff/pass/${outpass.id}` },
  });
}
