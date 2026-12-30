import "server-only";

import { randomUUID } from "crypto";
import { cache } from "react";
import type { DocumentReference } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { BEFORE_WARDENS } from "@/lib/outpass/leave";
import {
  getOverduePasses,
  getPassesAwaitingExtension,
  getQueuedPasses,
} from "@/lib/outpass/livePasses";
import {
  applyLeaves,
  wardensFor,
  type Assignment,
  type StudentPlace,
  type WardenLevel,
} from "@/lib/warden/coverage";
import type { Outpass, OutpassStatus, UserProfile, WardenLeave } from "@/lib/types";

// Warden routing helpers.
//
// Wardens are assigned per hostel and year, and deputy wardens optionally per
// floor, via the `wardenAssignments` collection. The matching rule itself is
// `wardensFor` in ./coverage. These helpers are the single source of truth for
// "is this warden allowed to act on this student's outpass" and "what should
// this warden's queue show" — including while a warden is away and a substitute
// does their work. Never duplicate this matching logic inline in a
// server action; import from here instead.

/** Returns the deduped UIDs of the wardens responsible for a student at `level`. */
export async function getWardenUidsFor(
  place: StudentPlace,
  level: WardenLevel
): Promise<string[]> {
  return wardensFor(await listAssignments(), place, level);
}

/**
 * Authorization check: is `wardenUid` responsible for this student at the
 * given level? Server actions must call this (or an equivalent check at both
 * levels) before letting a warden act on a specific outpass — never trust the
 * UI alone to have shown/hidden the right buttons.
 */
export async function isWardenResponsibleFor(
  wardenUid: string,
  place: StudentPlace,
  level: WardenLevel
): Promise<boolean> {
  return (await getWardenUidsFor(place, level)).includes(wardenUid);
}

/** Whose students a list is for: a warden's uid, or null for every block's. */
type WardenUid = string | null;

/**
 * Dashboard helper: returns every outpass with the given `status` whose
 * student `wardenUid` is responsible for.
 *
 * `level` restricts which of the warden's assignments count, and MUST be
 * passed for any status whose approval action only checks one level
 * server-side (`TUTOR_APPROVED` -> approveAsDeputyWarden,
 * `DEPUTY_WARDEN_APPROVED` -> approveAsAssociateWarden, both in
 * wardenActions.ts). Without it, a warden who covers one hostel as associate and a
 * different hostel as deputy would see (and get an active-looking "Sign &
 * Approve" button for) items they aren't actually authorized to act on — the
 * UI would show it, the server-side `isWardenResponsibleFor` check would then
 * correctly reject it, but only after a confusing failed click. Leave `level`
 * undefined only for statuses like `PENDING_SLOT`/`SLOT_ALLOTTED` where
 * allotSlot()/markVerified() deliberately let either level act.
 *
 * Only works for statuses kept in the shared queue list (see
 * getQueuedPasses in src/lib/outpass/livePasses.ts).
 */
export async function getOutpassesForWarden(
  wardenUid: WardenUid,
  status: OutpassStatus | OutpassStatus[],
  level?: WardenLevel
): Promise<Outpass[]> {
  if (!(await hasAssignment(wardenUid, level))) return [];

  const statuses = Array.isArray(status) ? status : [status];
  const candidates = (await getQueuedPasses()).filter((o) => statuses.includes(o.status));
  return keepForWarden(candidates, wardenUid, level);
}

/**
 * Deputy-warden-only dashboard helper: every outpass with a *pending*
 * extension request (see src/lib/outpass/extensionActions.ts) whose student
 * this warden is responsible for — same as getOutpassesForWarden above, just
 * keyed on `extensionRequest.status` instead of the main `status` field
 * (extensions don't touch `status` at all until approved, so they'd never
 * show up in that list).
 */
export async function getPendingExtensionsForWarden(wardenUid: WardenUid): Promise<Outpass[]> {
  if (!(await hasAssignment(wardenUid, "deputy_warden"))) return [];

  return keepForWarden(await getPassesAwaitingExtension(), wardenUid, "deputy_warden");
}

// Everyone's assignments are kept in memory, because reading them all for every
// approval and refresh would use up the free plan's daily reads. They stay
// correct because each use first reads one small document that changes whenever
// the admin changes an assignment, on whichever server that happened.
const linksVersionRef = () => adminDb.collection("config").doc("wardenLinks");
// For assignments edited by hand in the Firebase console, which don't change it.
const RELOAD_ASSIGNMENTS_MS = 60 * 60 * 1000;
let remembered: {
  version: string | null;
  loadedAt: number;
  checkedAt: number;
  assignments: Assignment[];
  // Those not over yet, including ones that haven't started.
  leaves: WardenLeave[];
} | null = null;

// Once per request, however many times a page or action asks.
const readLinksNow = cache(() => readLinks(0));

/** Who does what right now. A leave starts and ends by the clock, with no reads. */
async function readAssignments(maxAgeMs: number): Promise<Assignment[]> {
  const { assignments, leaves } = await (maxAgeMs > 0 ? readLinks(maxAgeMs) : readLinksNow());
  return applyLeaves(assignments, leaves, new Date().toISOString());
}

async function readLinks(maxAgeMs: number) {
  const now = Date.now();
  if (maxAgeMs > 0 && remembered && now - remembered.checkedAt < maxAgeMs) return remembered;

  // Read before the assignments: if one changes in between, the next use
  // sees a newer version and loads them again.
  const version = ((await linksVersionRef().get()).data()?.version as string | undefined) ?? null;
  if (
    remembered &&
    remembered.version === version &&
    now - remembered.loadedAt < RELOAD_ASSIGNMENTS_MS
  ) {
    remembered.checkedAt = now;
    return remembered;
  }

  const [assignmentDocs, leaveDocs] = await Promise.all([
    adminDb.collection("wardenAssignments").get(),
    adminDb.collection("wardenLeaves").where("endsAt", ">=", new Date(now).toISOString()).get(),
  ]);
  remembered = {
    version,
    loadedAt: now,
    checkedAt: now,
    assignments: assignmentDocs.docs.map((doc) => doc.data() as Assignment),
    leaves: leaveDocs.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as WardenLeave),
  };
  return remembered;
}

const listAssignments = cache(() => readAssignments(0));

/** Add to the same batch or transaction as any change to `wardenAssignments` or `wardenLeaves`. */
export function markAssignmentsChanged(writer: {
  set(ref: DocumentReference, data: { version: string }): unknown;
}): void {
  writer.set(linksVersionRef(), { version: randomUUID() });
}

/** Leaves that are on now or still to come, the earliest first. */
export async function listWardenLeaves(): Promise<WardenLeave[]> {
  const now = new Date().toISOString();
  return (await readLinksNow()).leaves
    .filter((l) => l.endsAt > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The levels a warden was assigned by the admin, whether or not they are away. */
export async function getAssignedLevels(): Promise<Map<string, Set<WardenLevel>>> {
  const levels = new Map<string, Set<WardenLevel>>();
  for (const { wardenUid, level } of (await readLinksNow()).assignments) {
    levels.set(wardenUid, (levels.get(wardenUid) ?? new Set()).add(level));
  }
  return levels;
}

/** The blocks a deputy warden looks after right now. */
export async function getDeputyBlocks(uid: string): Promise<string[]> {
  const own = (await listAssignments()).filter(
    (a) => a.wardenUid === uid && a.level === "deputy_warden"
  );
  return [...new Set(own.map((a) => a.hostelId))];
}

/**
 * Everything that should make this warden's open pages reload: their queue,
 * extension requests and overdue students. For the background check only.
 */
export async function getPassesConcerningWarden(
  wardenUid: string,
  maxAgeMs: number
): Promise<Outpass[]> {
  const [assignments, queued, extensions, overdue] = await Promise.all([
    readAssignments(maxAgeMs),
    getQueuedPasses(maxAgeMs),
    getPassesAwaitingExtension(maxAgeMs),
    getOverduePasses(maxAgeMs),
  ]);
  // Leave forms still with the department are none of the wardens' business yet.
  const theirs = queued.filter((o) => !BEFORE_WARDENS.includes(o.status));
  return [...theirs, ...extensions, ...overdue].filter(({ studentSnapshot: s }) => {
    // Can't tell without another read, so let it reload everyone.
    if (!s.hostelId) return true;
    const place: StudentPlace = { hostelId: s.hostelId, year: s.year, floor: s.floor };
    return (["deputy_warden", "chief_warden"] as const).some((level) =>
      wardensFor(assignments, place, level).includes(wardenUid)
    );
  });
}

async function hasAssignment(wardenUid: WardenUid, level?: WardenLevel): Promise<boolean> {
  if (wardenUid === null) return true;
  return (await listAssignments()).some(
    (a) => a.wardenUid === wardenUid && (!level || a.level === level)
  );
}

/** The passes whose student this warden is responsible for. */
export async function keepForWarden(
  passes: Outpass[],
  wardenUid: WardenUid,
  level?: WardenLevel
): Promise<Outpass[]> {
  if (wardenUid === null) return passes;
  const assignments = await listAssignments();
  const levels: WardenLevel[] = level ? [level] : ["deputy_warden", "chief_warden"];

  // Passes made before the hostel's id was stored on them need the student's
  // profile. These run out by themselves as old requests are finished.
  const oldIds = [
    ...new Set(passes.filter((o) => !o.studentSnapshot.hostelId).map((o) => o.studentId)),
  ];
  const profiles = new Map<string, UserProfile>();
  if (oldIds.length > 0) {
    const snaps = await adminDb.getAll(
      ...oldIds.map((id) => adminDb.collection("users").doc(id)),
      { fieldMask: ["hostelId", "year"] }
    );
    snaps.forEach((snap) => {
      if (snap.exists) profiles.set(snap.id, snap.data() as UserProfile);
    });
  }

  return passes.filter((outpass) => {
    const profile = profiles.get(outpass.studentId);
    const hostelId = outpass.studentSnapshot.hostelId ?? profile?.hostelId;
    if (!hostelId) return false;
    const place: StudentPlace = {
      hostelId,
      year: profile?.year ?? outpass.studentSnapshot.year,
      floor: outpass.studentSnapshot.floor,
    };
    return levels.some((l) => wardensFor(assignments, place, l).includes(wardenUid));
  });
}