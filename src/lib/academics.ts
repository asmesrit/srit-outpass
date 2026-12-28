import "server-only";

import { cache } from "react";
import { listDepartments } from "@/lib/departments";
import { adminDb } from "@/lib/firebase/admin";
import { findName } from "@/lib/names";
import { LEAVE_STEP_ROLES, leaveStepOf, type LeaveStep } from "@/lib/outpass/leave";
import { getQueuedPasses } from "@/lib/outpass/livePasses";
import { getClassesForTutor, getTutorUidsForClass } from "@/lib/tutor/routing";
import type { AcademicYear, Department, Outpass, UserProfile, UserRole } from "@/lib/types";

// Who approves a leave form: the class tutor, then the Academic Coordinator the
// student chose, then the HOD. Each department has its own ACs and HOD. Year 1
// has one HOD for all departments, but its ACs are the department's own.
//
// Always worked out from the student's class as it is now, so a change by the
// admin also applies to forms that are already waiting.

export const academicsRef = () => adminDb.collection("config").doc("academics");

interface Academics {
  departments: Department[];
  firstYearHodUid: string | null;
}

// Once per request, however many passes a page asks about.
export const getAcademics = cache(async (): Promise<Academics> => {
  const [departments, config] = await Promise.all([listDepartments(), academicsRef().get()]);
  return {
    departments,
    firstYearHodUid: (config.data()?.firstYearHodUid as string | undefined) || null,
  };
});

const departmentOf = ({ departments }: Academics, className: string) =>
  departments.find((d) => findName(d.classes, className)) ?? null;

/** The student's AC, or all of the department's if that one has been replaced. */
function acUidsFor(academics: Academics, className: string, chosen: string | undefined): string[] {
  const uids = departmentOf(academics, className)?.acUids ?? [];
  return chosen && uids.includes(chosen) ? [chosen] : uids;
}

function hodUidFor(academics: Academics, className: string, year: AcademicYear): string | null {
  return year === "1"
    ? academics.firstYearHodUid
    : (departmentOf(academics, className)?.hodUid ?? null);
}

/** Who decides this step of a leave request. The admin can do it in their place. */
export async function getLeaveApproverUids(step: LeaveStep, outpass: Outpass): Promise<string[]> {
  const { className, year } = outpass.studentSnapshot;
  if (step === "tutor") return getTutorUidsForClass(className, year);
  const academics = await getAcademics();
  if (step === "ac") return acUidsFor(academics, className, outpass.leaveForm?.acUid);
  const hod = hodUidFor(academics, className, year);
  return hod ? [hod] : [];
}

export async function isLeaveApprover(
  user: UserProfile,
  step: LeaveStep,
  outpass: Outpass
): Promise<boolean> {
  return (
    user.roles.includes(LEAVE_STEP_ROLES[step]) &&
    (await getLeaveApproverUids(step, outpass)).includes(user.uid)
  );
}

/** Whether this person is an AC or the HOD of a student in this class and year. */
export async function isAcademicStaffOf(
  uid: string,
  { className, year }: { className: string; year: AcademicYear }
): Promise<boolean> {
  const academics = await getAcademics();
  return (
    acUidsFor(academics, className, undefined).includes(uid) ||
    hodUidFor(academics, className, year) === uid
  );
}

// For the background checks of open pages, so that they cost hardly anything.
const remembered = new Map<string, { at: number; value: Promise<unknown> }>();
function remember<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<T> {
  const known = remembered.get(key);
  if (known && Date.now() - known.at < maxAgeMs) return known.value as Promise<T>;
  const value = load();
  remembered.set(key, { at: Date.now(), value });
  value.catch(() => remembered.delete(key));
  return value;
}
const ROLES_MAX_AGE_MS = 10 * 60 * 1000;

const classKey = (c: { className: string; year: string }) => `${c.className}|${c.year}`;

/**
 * The leave requests waiting for this person's decision, as a tutor, AC or HOD.
 * With `null`, everybody's, for the admin. Called with `maxAgeMs`, the answer
 * may be a little old.
 */
export async function getLeavesWaitingFor(uid: string | null, maxAgeMs = 0): Promise<Outpass[]> {
  const leaves = (await getQueuedPasses(maxAgeMs)).filter((o) => leaveStepOf(o));
  if (uid === null || leaves.length === 0) return leaves;

  const age = maxAgeMs > 0 ? ROLES_MAX_AGE_MS : 0;
  const [classes, academics] = await Promise.all([
    remember(`classes ${uid}`, age, async () => new Set((await getClassesForTutor(uid)).map(classKey))),
    remember("academics", age, getAcademics),
  ]);
  return leaves.filter((o) => {
    const { className, year } = o.studentSnapshot;
    switch (leaveStepOf(o)) {
      case "tutor":
        return classes.has(classKey(o.studentSnapshot));
      case "ac":
        return acUidsFor(academics, className, o.leaveForm?.acUid).includes(uid);
      default:
        return hodUidFor(academics, className, year) === uid;
    }
  });
}

export interface LeaveRoute {
  department: string;
  /** The department's ACs, for the student to choose from. */
  coordinators: { uid: string; name: string }[];
  hod: string;
  tutors: string[];
}

/**
 * Who a student's leave form will go to. Throws a message for the student if
 * someone is missing, because the form would get stuck there.
 */
export async function getLeaveRoute(className: string, year: AcademicYear): Promise<LeaveRoute> {
  const [academics, tutorUids] = await Promise.all([
    getAcademics(),
    getTutorUidsForClass(className, year),
  ]);
  const department = departmentOf(academics, className);
  if (!department) {
    throw new Error(`Your class, ${className}, isn't in any department yet. Please ask the admin.`);
  }
  const acUids = acUidsFor(academics, className, undefined);
  const hodUid = hodUidFor(academics, className, year);

  const uids = [...new Set([...tutorUids, ...acUids, ...(hodUid ? [hodUid] : [])])];
  const people = new Map<string, UserProfile>();
  if (uids.length > 0) {
    const snaps = await adminDb.getAll(
      ...uids.map((uid) => adminDb.collection("users").doc(uid)),
      { fieldMask: ["name", "roles", "active"] }
    );
    for (const snap of snaps) if (snap.exists) people.set(snap.id, snap.data() as UserProfile);
  }
  const working = (uid: string, role: UserRole) => {
    const person = people.get(uid);
    return person && person.active !== false && person.roles.includes(role)
      ? [{ uid, name: person.name }]
      : [];
  };

  const tutors = tutorUids.flatMap((uid) => working(uid, "tutor"));
  const coordinators = acUids.flatMap((uid) => working(uid, "academic_coordinator"));
  const [hod] = hodUid ? working(hodUid, "hod") : [];
  const missing = [
    tutors.length === 0 && `a tutor for ${className}, year ${year}`,
    coordinators.length === 0 && `an Academic Coordinator for ${department.name}`,
    !hod && (year === "1" ? "the first-year HOD" : `the HOD of ${department.name}`),
  ].filter(Boolean);
  if (missing.length > 0 || !hod) {
    throw new Error(
      `Leave can't be requested yet: the admin still has to add ${missing.join(", and ")}.`
    );
  }
  return {
    department: department.name,
    coordinators: coordinators.sort((a, b) => a.name.localeCompare(b.name)),
    hod: hod.name,
    tutors: tutors.map((t) => t.name),
  };
}
