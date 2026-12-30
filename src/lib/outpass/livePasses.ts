import "server-only";

import { cache } from "react";
import { FieldPath, type Query } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getISTDayRange } from "@/lib/formatDate";
import { BEFORE_WARDENS } from "@/lib/outpass/leave";
import type { Outpass, OutpassStatus } from "@/lib/types";

// The lists that staff keep open all day (approval queues, the gate's roster).
//
// Firestore's free plan allows 50,000 read units a day, and re-reading a
// whole list on every refresh would use that up in a few busy hours. So the
// server keeps each list in memory and, on each request, asks Firestore only
// which passes have changed since last time. The index alone answers that, for
// one unit however many there are; only passes this server hasn't got yet are
// then read. Nothing here decides what anyone may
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
  "leaveForm",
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
// The passes found by the last look. Each look covers a little of the one
// before, and these don't have to be read again.
let lastChanged = new Map<string, Outpass>();

async function readChanges(): Promise<void> {
  const startedAt = Date.now();
  const snap = await adminDb
    .collection("outpasses")
    .where("updatedAt", ">=", new Date(syncedAt - OVERLAP_MS).toISOString())
    // Only what the index holds, so that no pass is read (or billed) here.
    .select(FieldPath.documentId(), "updatedAt")
    .get();

  const known = lastChanged;
  const isKnown = (id: string, updatedAt: string) => known.get(id)?.updatedAt === updatedAt;
  const unread = snap.docs.filter((doc) => !isKnown(doc.id, doc.data().updatedAt));
  const read =
    unread.length > 0
      ? await adminDb.getAll(...unread.map((doc) => doc.ref), { fieldMask: PASS_LIST_FIELDS })
      : [];
  const changed = read
    .filter((doc) => doc.exists)
    .map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass);

  updaters.forEach((update) => update(changed));
  lastChanged = new Map(changed.map((o) => [o.id, o]));
  for (const doc of snap.docs) {
    const before = known.get(doc.id);
    if (before && !lastChanged.has(doc.id)) lastChanged.set(doc.id, before);
  }
  syncedAt = Math.max(syncedAt, startedAt);
}

/** Puts changed passes into a list, or takes them out if they no longer belong. */
function applyChanges(
  passes: Map<string, Outpass>,
  changed: Iterable<Outpass>,
  belongs: (outpass: Outpass) => boolean
): void {
  for (const outpass of changed) {
    const known = passes.get(outpass.id);
    // Another request may have fetched a newer copy in the meantime.
    if (known && known.updatedAt > outpass.updatedAt) continue;
    if (belongs(outpass)) passes.set(outpass.id, outpass);
    else passes.delete(outpass.id);
  }
}

/** Reads a list from Firestore, with any change that was noticed while it was being read. */
async function loadList(
  query: Query,
  belongs: (outpass: Outpass) => boolean
): Promise<Map<string, Outpass>> {
  const startedAt = Date.now();
  const snap = await query.select(...PASS_LIST_FIELDS).get();
  const passes = new Map(
    snap.docs.map((doc) => [doc.id, { ...doc.data(), id: doc.id } as Outpass])
  );
  applyChanges(passes, lastChanged.values(), belongs);
  // The other lists still need everything since the last look.
  if (syncedAt === 0) syncedAt = startedAt;
  return passes;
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
  // A server that has just started gets everybody's first request together. They
  // share one load, or each would read the whole list for itself.
  let loading: Promise<void> | null = null;

  updaters.push((changed) => {
    if (passes) applyChanges(passes, changed, options.belongs);
  });

  return async (maxAgeMs = 0) => {
    const startedAt = Date.now();
    const currentPeriod = options.period?.() ?? "";

    if (!passes || period !== currentPeriod || startedAt - loadedAt > FULL_RELOAD_MS) {
      const joined = loading !== null;
      loading ??= loadList(options.load(), options.belongs)
        .then((list) => {
          passes = list;
          period = currentPeriod;
          loadedAt = startedAt;
        })
        .finally(() => {
          loading = null;
        });
      await loading;
      // That load may have started before this person's own last change.
      if (joined && maxAgeMs === 0) await readChangesNow();
    } else if (maxAgeMs > 0) {
      await readChangesIfOlderThan(maxAgeMs);
    } else {
      await readChangesNow();
    }
    return [...(passes ?? new Map<string, Outpass>()).values()];
  };
}

const QUEUE_STATUSES: OutpassStatus[] = [
  ...BEFORE_WARDENS,
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
  "TUTOR_APPROVED",
  "DEPUTY_WARDEN_APPROVED",
];

const GATE_STATUSES: OutpassStatus[] = ["OUT", "OVERDUE", "RETURNED", "CLOSED_COMPLETED"];

/** Every pass still waiting for someone's approval. */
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

const STUDENT_PASSES_SHOWN = 6;
const studentPasses = new Map<string, { loadedAt: number; passes: Map<string, Outpass> }>();

updaters.push((changed) => {
  for (const outpass of changed) {
    studentPasses.get(outpass.studentId)?.passes.set(outpass.id, outpass);
  }
});

/**
 * A student's latest passes, newest first. Students look here after every step
 * of a request, so the list is kept in memory like the staff's.
 */
export async function getLatestPassesOf(studentId: string): Promise<Outpass[]> {
  let known = studentPasses.get(studentId);
  if (known && Date.now() - known.loadedAt < FULL_RELOAD_MS) {
    await readChangesNow();
  } else {
    const loadedAt = Date.now();
    const query = adminDb
      .collection("outpasses")
      .where("studentId", "==", studentId)
      .orderBy("createdAt", "desc")
      .limit(STUDENT_PASSES_SHOWN);
    known = { loadedAt, passes: await loadList(query, (o) => o.studentId === studentId) };
    studentPasses.set(studentId, known);
  }
  return [...known.passes.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, STUDENT_PASSES_SHOWN);
}
