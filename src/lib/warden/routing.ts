import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import type { AcademicYear, Outpass, OutpassStatus, UserProfile } from "@/lib/types";

// Warden routing helpers.
//
// Wardens are assigned PER (hostelId, year) via the `wardenAssignments`
// collection, not per hostel alone — a warden can cover multiple years, and
// a year can have multiple wardens on duty simultaneously at the same
// level. A `wardenAssignments` doc with `year:"all"` covers every year for
// that hostel+level. These helpers are the single source of truth for "is
// this warden allowed to act on this student's outpass" and "what should
// this warden's queue show" — never duplicate this matching logic inline in
// a server action; import from here instead.

interface WardenAssignmentDoc {
  hostelId: string;
  year: AcademicYear | "all";
  wardenUid: string;
  level: "deputy_warden" | "chief_warden";
}

/**
 * Returns the deduped list of warden UIDs responsible for a given
 * (hostelId, year) at the given level — i.e. every warden whose assignment
 * matches that hostel and either that exact year or `year:"all"`.
 */
export async function getWardenUidsFor(
  hostelId: string,
  year: AcademicYear,
  level: "deputy_warden" | "chief_warden"
): Promise<string[]> {
  const snap = await adminDb
    .collection("wardenAssignments")
    .where("hostelId", "==", hostelId)
    .where("level", "==", level)
    .get();

  const uids = new Set<string>();
  snap.forEach((doc) => {
    const data = doc.data() as WardenAssignmentDoc;
    if (data.year === year || data.year === "all") {
      uids.add(data.wardenUid);
    }
  });

  return [...uids];
}

/**
 * Authorization check: is `wardenUid` responsible for (hostelId, year) at
 * the given level? Server actions must call this (or an equivalent check at
 * both levels) before letting a warden act on a specific outpass — never
 * trust the UI alone to have shown/hidden the right buttons.
 */
export async function isWardenResponsibleFor(
  wardenUid: string,
  hostelId: string,
  year: AcademicYear,
  level: "deputy_warden" | "chief_warden"
): Promise<boolean> {
  const uids = await getWardenUidsFor(hostelId, year, level);
  return uids.includes(wardenUid);
}

/**
 * Dashboard helper: returns every outpass with the given `status` that
 * falls within `wardenUid`'s assigned (hostelId, year) combos.
 *
 * `level` restricts which of the warden's combos count, and MUST be passed
 * for any status whose approval action only checks one level server-side
 * (`TUTOR_APPROVED` -> approveAsDeputyWarden, `DEPUTY_WARDEN_APPROVED` ->
 * approveAsChiefWarden, both in wardenActions.ts). Without it, a warden who
 * covers one hostel as chief and a different hostel as deputy would see
 * (and get an active-looking "Sign & Approve" button for) items they
 * aren't actually authorized to act on — the UI would show it, the
 * server-side `isWardenResponsibleFor` check would then correctly reject
 * it, but only after a confusing failed click. Leave `level` undefined
 * only for statuses like `PENDING_SLOT`/`SLOT_ALLOTTED` where
 * allotSlot()/markVerified() deliberately let either level act.
 *
 * NOTE on scale: Firestore can't join `wardenAssignments` and `outpasses`
 * server-side in one query, and `Outpass.studentSnapshot` only stores
 * `hostelName` (not `hostelId`), so this fetches the status-filtered
 * outpasses, then for each one fetches `users/{studentId}` to recover the
 * student's `hostelId`, then filters in JS against the warden's assignment
 * combos. This is one extra read per candidate outpass — fine at pilot
 * scale (a single hostel block), but would not scale well to many
 * hostels/years. A future optimization would denormalize a
 * `responsibleWardenUids: string[]` array (or at least `hostelId`) directly
 * onto the outpass doc at creation time so this could become a single
 * indexed `where` query; not built now to keep this additive and low-risk.
 */
export async function getOutpassesForWarden(
  wardenUid: string,
  status: OutpassStatus | OutpassStatus[],
  level?: "deputy_warden" | "chief_warden"
): Promise<Outpass[]> {
  const assignmentsSnap = await adminDb
    .collection("wardenAssignments")
    .where("wardenUid", "==", wardenUid)
    .get();

  let combos = assignmentsSnap.docs.map((doc) => doc.data() as WardenAssignmentDoc);
  if (level) {
    combos = combos.filter((combo) => combo.level === level);
  }
  if (combos.length === 0) return [];

  const outpassesSnap = await adminDb
    .collection("outpasses")
    .where("status", "in", Array.isArray(status) ? status : [status])
    .get();

  if (outpassesSnap.empty) return [];

  const candidates = outpassesSnap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as Outpass
  );

  // Recover each candidate's hostelId via its student profile (not present
  // on studentSnapshot) and filter against this warden's combos. One
  // batched read for every candidate instead of N separate round trips —
  // matters a lot once the function and the database aren't in the same
  // region.
  const studentRefs = candidates.map((o) => adminDb.collection("users").doc(o.studentId));
  const studentSnaps = await adminDb.getAll(...studentRefs);

  const results: Outpass[] = [];
  studentSnaps.forEach((studentSnap, i) => {
    const outpass = candidates[i]!;
    const studentData = studentSnap.data() as UserProfile | undefined;
    const hostelId = studentData?.hostelId;
    const year = (studentData?.year ?? outpass.studentSnapshot.year) as AcademicYear;

    if (!hostelId) return;

    const matches = combos.some(
      (combo) => combo.hostelId === hostelId && (combo.year === year || combo.year === "all")
    );
    if (matches) results.push(outpass);
  });

  return results;
}

/**
 * Deputy-warden-only dashboard helper: every outpass with a *pending*
 * extension request (see src/lib/outpass/extensionActions.ts) within this
 * warden's assigned (hostelId, year) combos — same shape/scale tradeoffs as
 * getOutpassesForWarden above, just keyed on `extensionRequest.status`
 * instead of the main `status` field (extensions don't touch `status` at
 * all until approved, so they'd never show up in that query).
 */
export async function getPendingExtensionsForWarden(wardenUid: string): Promise<Outpass[]> {
  const assignmentsSnap = await adminDb
    .collection("wardenAssignments")
    .where("wardenUid", "==", wardenUid)
    .where("level", "==", "deputy_warden")
    .get();

  const combos = assignmentsSnap.docs.map((doc) => doc.data() as WardenAssignmentDoc);
  if (combos.length === 0) return [];

  const outpassesSnap = await adminDb
    .collection("outpasses")
    .where("extensionRequest.status", "==", "pending")
    .get();

  if (outpassesSnap.empty) return [];

  const candidates = outpassesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass);
  const studentRefs = candidates.map((o) => adminDb.collection("users").doc(o.studentId));
  const studentSnaps = await adminDb.getAll(...studentRefs);

  const results: Outpass[] = [];
  studentSnaps.forEach((studentSnap, i) => {
    const outpass = candidates[i]!;
    const studentData = studentSnap.data() as UserProfile | undefined;
    const hostelId = studentData?.hostelId;
    const year = (studentData?.year ?? outpass.studentSnapshot.year) as AcademicYear;

    if (!hostelId) return;

    const matches = combos.some(
      (combo) => combo.hostelId === hostelId && (combo.year === year || combo.year === "all")
    );
    if (matches) results.push(outpass);
  });

  return results;
}
