import "server-only";

import { cache } from "react";
import type { Query } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getISTDayRange } from "@/lib/formatDate";
import type { Outpass, OutpassStatus } from "@/lib/types";

// The lists that staff keep open all day (approval queues, the gate's roster).
//
// Firestore's free plan allows 50,000 document reads a day, and re-reading a
// whole list on every refresh would use that up in a few busy hours. So the
// server keeps each list in memory and, on each request, asks Firestore only
// for passes changed since last time. Nothing here decides what anyone may
// do: every action re-reads the pass itself before changing it.
//
// This relies on every change to a pass also setting its `updatedAt`.

/**
 * What list pages show. Leaves out the signatures, which on older passes are
 * large embedded images. Only `decision` of the tutor's approval is loaded, so
 * a list can tell whether the tutor has signed.
 */
export const PASS_LIST_FIELDS = [
  "passCode",
  "studentId",
  "status",
  "reason",
  "isLeave",
  "leavingDateTime",
  "enteringDateTimeExpected",
  "enteringDateTimeActual",
  "lateReturnReason",
  "createdAt",
  "updatedAt",
  "extensionRequest",
  "printRequest",
  "tutorApproval.decision",
  "studentSnapshot.name",
  "studentSnapshot.registerNumber",
  "studentSnapshot.className",
  "studentSnapshot.year",
  "studentSnapshot.hostelId",
  "studentSnapshot.hostelName",
  "studentSnapshot.roomNo",
  "studentSnapshot.floor",
  "studentSnapshot.parentPhone",
];

// Starting over now and then drops anything missed, e.g. a pass deleted by
// hand in the Firebase console.
const FULL_RELOAD_MS = 6 * 60 * 60 * 1000;
// Look back a little further than the last check, because two servers' clocks
// differ slightly and a write can land just after a newer one.
const OVERLAP_MS = 30 * 1000;

// One look at what has changed brings every list on this server up to date.
const updaters: ((changed: Outpass[]) => void)[] = [];
let syncedAt = 0;

async function readChanges(): Promise<void> {
  const startedAt = Date.now();
  const snap = await adminDb
    .collection("outpasses")
    .where("updatedAt", ">=", new Date(syncedAt - OVERLAP_MS).toISOString())
    .select(...PASS_LIST_FIELDS)
    .get();
  const changed = snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass);
  updaters.forEach((update) => update(changed));
  syncedAt = Math.max(syncedAt, startedAt);
}

/** For pages: always looks, so people see what they just did. Once per request. */
const readChangesNow = cache(readChanges);

let reading: Promise<void> | null = null;
/** For the background checks of open pages, which share one look between them. */
async function readChangesIfOlderThan(ms: number): Promise<void> {
  if (Date.now() - syncedAt < ms) return;
  reading ??= readChanges().finally(() => {
    reading = null;
  });
  await reading;
}

/**
 * Returns a function giving the list. Called with `maxAgeMs`, it may answer
 * with a list up to that old instead of asking Firestore again.
 */
function liveList(options: {
  load: () => Query;
  belongs: (outpass: Outpass) => boolean;
  /** When this value changes (e.g. a new day), the list is loaded afresh. */
  period?: () => string;
}): (maxAgeMs?: number) => Promise<Outpass[]> {
  let passes: Map<string, Outpass> | null = null;
  let period = "";
  let loadedAt = 0;

  updaters.push((changed) => {
    if (!passes) return;
    for (const outpass of changed) {
      const known = passes.get(outpass.id);
      // Another request may have fetched a newer copy in the meantime.
      if (known && known.updatedAt > outpass.updatedAt) continue;
      if (options.belongs(outpass)) passes.set(outpass.id, outpass);
      else passes.delete(outpass.id);
    }
  });

  return async (maxAgeMs = 0) => {
    const startedAt = Date.now();
    const currentPeriod = options.period?.() ?? "";

    if (!passes || period !== currentPeriod || startedAt - loadedAt > FULL_RELOAD_MS) {
      const snap = await options.load().select(...PASS_LIST_FIELDS).get();
      passes = new Map(
        snap.docs.map((doc) => [doc.id, { ...doc.data(), id: doc.id } as Outpass])
      );
      period = currentPeriod;
      loadedAt = startedAt;
      // The other lists still need everything since the last look.
      if (syncedAt === 0) syncedAt = startedAt;
    } else if (maxAgeMs > 0) {
      await readChangesIfOlderThan(maxAgeMs);
    } else {
      await readChangesNow();
    }
    return [...passes.values()];
  };
}

const QUEUE_STATUSES: OutpassStatus[] = [
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
  "TUTOR_APPROVED",
  "DEPUTY_WARDEN_APPROVED",
];

const GATE_STATUSES: OutpassStatus[] = ["OUT", "OVERDUE", "RETURNED", "CLOSED_COMPLETED"];

/** Every pass still waiting on a tutor or warden. */
export const getQueuedPasses = liveList({
  load: () => adminDb.collection("outpasses").where("status", "in", QUEUE_STATUSES),
  belongs: (o) => QUEUE_STATUSES.includes(o.status),
});

/** Every pass whose student has asked for more time and is waiting for an answer. */
export const getPassesAwaitingExtension = liveList({
  load: () => adminDb.collection("outpasses").where("extensionRequest.status", "==", "pending"),
  belongs: (o) => o.extensionRequest?.status === "pending",
});

export const getOverduePasses = liveList({
  load: () => adminDb.collection("outpasses").where("status", "==", "OVERDUE"),
  belongs: (o) => o.status === "OVERDUE",
});

/** Passes whose leaving time falls today (IST), in any status. */
export const getPassesLeavingToday = liveList({
  load: () => {
    const { start, end } = getISTDayRange();
    return adminDb
      .collection("outpasses")
      .where("leavingDateTime", ">=", start)
      .where("leavingDateTime", "<=", end);
  },
  belongs: (o) => {
    const { start, end } = getISTDayRange();
    return o.leavingDateTime >= start && o.leavingDateTime <= end;
  },
  period: () => getISTDayRange().start,
});

const RECENT_GATE_LIMIT = 20;

const recentGatePasses = liveList({
  load: () =>
    adminDb
      .collection("outpasses")
      .where("status", "in", GATE_STATUSES)
      .orderBy("updatedAt", "desc")
      .limit(RECENT_GATE_LIMIT),
  belongs: (o) => GATE_STATUSES.includes(o.status),
});

/** The latest passes to go through the gate, newest first. */
export async function getRecentGatePasses(maxAgeMs?: number): Promise<Outpass[]> {
  const passes = await recentGatePasses(maxAgeMs);
  return passes
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_GATE_LIMIT);
}
