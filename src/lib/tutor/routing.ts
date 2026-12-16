import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import type { AcademicYear } from "@/lib/types";

// Tutor routing helpers, mirroring src/lib/warden/routing.ts exactly.
//
// Tutors are assigned PER (className, year) via the `tutorAssignments`
// collection — admin sets this when adding/editing a tutor, instead of a
// `tutorId` living on each student's own profile (which nothing ever
// actually set). A student's tutor is whoever is assigned to their
// (className, year) at the time an outpass needs routing — always resolved
// live, never cached on the student doc, so changing a class's tutor in
// admin takes effect immediately for every student in that class.

interface TutorAssignmentDoc {
  tutorUid: string;
  className: string;
  year: AcademicYear;
}

/**
 * Returns the deduped list of tutor UIDs assigned to a given (className,
 * year) — ordinarily exactly one, per the college's "each class has one
 * tutor" rule, but a list keeps this consistent with the warden-routing
 * shape and tolerates a brief overlap while reassigning.
 */
export async function getTutorUidsForClass(
  className: string,
  year: AcademicYear
): Promise<string[]> {
  const snap = await adminDb
    .collection("tutorAssignments")
    .where("className", "==", className)
    .where("year", "==", year)
    .get();

  const uids = new Set<string>();
  snap.forEach((doc) => {
    const data = doc.data() as TutorAssignmentDoc;
    uids.add(data.tutorUid);
  });

  return [...uids];
}

/**
 * Authorization check: is `tutorUid` assigned to (className, year)? Server
 * actions must call this before letting a tutor act on a specific
 * outpass — never trust the UI alone to have shown/hidden the right
 * buttons.
 */
export async function isTutorResponsibleFor(
  tutorUid: string,
  className: string,
  year: AcademicYear
): Promise<boolean> {
  const uids = await getTutorUidsForClass(className, year);
  return uids.includes(tutorUid);
}

/**
 * Dashboard helper: returns the (className, year) combos a tutor is
 * assigned to, so the tutor queue page can filter candidate outpasses by
 * matching against `studentSnapshot.className`/`.year` in JS — the same
 * "fetch by status, filter in JS" pattern already used by
 * getOutpassesForWarden, since Firestore can't join `tutorAssignments` and
 * `outpasses` server-side in one query.
 */
export async function getClassesForTutor(
  tutorUid: string
): Promise<{ className: string; year: AcademicYear }[]> {
  const snap = await adminDb
    .collection("tutorAssignments")
    .where("tutorUid", "==", tutorUid)
    .get();

  return snap.docs.map((doc) => {
    const data = doc.data() as TutorAssignmentDoc;
    return { className: data.className, year: data.year };
  });
}
