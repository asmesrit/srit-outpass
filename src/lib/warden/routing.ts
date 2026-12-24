import "server-only";

import { cache } from "react";
import { adminDb } from "@/lib/firebase/admin";
import { PASS_LIST_FIELDS, getQueuedPasses } from "@/lib/outpass/livePasses";
import {
  wardensFor,
  type Assignment,
  type StudentPlace,
  type WardenLevel,
} from "@/lib/warden/coverage";
import type { Outpass, OutpassStatus, UserProfile } from "@/lib/types";

// Warden routing helpers.
//
// Wardens are assigned per hostel and year, and deputy wardens optionally per
// floor, via the `wardenAssignments` collection. The matching rule itself is
// `wardensFor` in ./coverage. These helpers are the single source of truth for
// "is this warden allowed to act on this student's outpass" and "what should
// this warden's queue show" — never duplicate this matching logic inline in a
// server action; import from here instead.

/** Returns the deduped UIDs of the wardens responsible for a student at `level`. */
export async function getWardenUidsFor(
  place: StudentPlace,
  level: WardenLevel
): Promise<string[]> {
  const snap = await adminDb
    .collection("wardenAssignments")
    .where("hostelId", "==", place.hostelId)
    .where("level", "==", level)
    .get();
  return wardensFor(
    snap.docs.map((doc) => doc.data() as Assignment),
    place,
    level
  );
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

/**
 * Dashboard helper: returns every outpass with the given `status` whose
 * student `wardenUid` is responsible for.
 *
 * `level` restricts which of the warden's assignments count, and MUST be
 * passed for any status whose approval action only checks one level
 * server-side (`TUTOR_APPROVED` -> approveAsDeputyWarden,
 * `DEPUTY_WARDEN_APPROVED` -> approveAsChiefWarden, both in
 * wardenActions.ts). Without it, a warden who covers one hostel as chief and a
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
  wardenUid: string,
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
export async function getPendingExtensionsForWarden(wardenUid: string): Promise<Outpass[]> {
  if (!(await hasAssignment(wardenUid, "deputy_warden"))) return [];

  const snap = await adminDb
    .collection("outpasses")
    .where("extensionRequest.status", "==", "pending")
    .select(...PASS_LIST_FIELDS)
    .get();
  return keepForWarden(
    snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass),
    wardenUid,
    "deputy_warden"
  );
}

// The queues need everyone's assignments, to know when a floor has nobody.
// They rarely change, so they are remembered for a minute rather than read
// again on every refresh. Only lists use this: the permission checks above
// always read the current ones.
const ASSIGNMENTS_MAX_AGE_MS = 60 * 1000;
let remembered: { at: number; assignments: Assignment[] } | null = null;

const listAssignments = cache(async (): Promise<Assignment[]> => {
  if (!remembered || Date.now() - remembered.at > ASSIGNMENTS_MAX_AGE_MS) {
    const snap = await adminDb.collection("wardenAssignments").get();
    remembered = { at: Date.now(), assignments: snap.docs.map((doc) => doc.data() as Assignment) };
  }
  return remembered.assignments;
});

/** Call after changing `wardenAssignments`, so the queues follow at once. */
export function forgetAssignments(): void {
  remembered = null;
}

async function hasAssignment(wardenUid: string, level?: WardenLevel): Promise<boolean> {
  return (await listAssignments()).some(
    (a) => a.wardenUid === wardenUid && (!level || a.level === level)
  );
}

/** The passes whose student this warden is responsible for. */
async function keepForWarden(
  passes: Outpass[],
  wardenUid: string,
  level?: WardenLevel
): Promise<Outpass[]> {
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