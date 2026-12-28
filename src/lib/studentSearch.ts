"use server";

import { isAcademicStaffOf } from "@/lib/academics";
import { searchStudentAccounts } from "@/lib/admin/accounts";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels } from "@/lib/hostels";
import { getLatestPassesOf } from "@/lib/outpass/livePasses";
import { getPassAccess } from "@/lib/outpass/passAccess";
import { coversAllBlocks } from "@/lib/roles";
import { getClassesForTutor } from "@/lib/tutor/routing";
import type { OutpassStatus, UserProfile } from "@/lib/types";
import { isWardenResponsibleFor } from "@/lib/warden/routing";

// "Find a student" on the dashboards. Everyone finds only their own students:
// a tutor their classes, an AC or HOD their department, a warden their floors
// or blocks. The Chief Warden and the admin find everyone.

const SEARCH_ROLES = [
  "tutor",
  "academic_coordinator",
  "hod",
  "deputy_warden",
  "chief_warden",
  "head_warden",
  "admin",
] as const;

const MIN_LENGTH = 3;
const MAX_RESULTS = 10;

export interface FoundStudent {
  uid: string;
  name: string;
  registerNumber: string;
  className: string;
  year: string;
  hostelName: string;
  floor: string;
  roomNo: string;
  phone: string;
  parentPhone: string;
  active: boolean;
}

export interface StudentRequest {
  id: string;
  passCode: string;
  isLeave: boolean;
  status: OutpassStatus;
  leavingDateTime: string;
}

type Failure = { ok: false; error: string };

function failure(err: unknown): Failure {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

/** A check of whether a student is one of this person's. */
async function ownStudents(user: UserProfile): Promise<(s: UserProfile) => Promise<boolean>> {
  if (coversAllBlocks(user)) return async () => true;
  const has = (role: UserProfile["roles"][number]) => user.roles.includes(role);
  const classes = has("tutor") ? await getClassesForTutor(user.uid) : [];

  return async ({ className, year, hostelId, floor }) => {
    if (classes.some((c) => c.className === className && c.year === year)) return true;
    if (!year) return false;
    if (
      className &&
      (has("academic_coordinator") || has("hod")) &&
      (await isAcademicStaffOf(user.uid, { className, year }))
    ) {
      return true;
    }
    if (!hostelId) return false;
    for (const level of ["deputy_warden", "chief_warden"] as const) {
      if (has(level) && (await isWardenResponsibleFor(user.uid, { hostelId, year, floor }, level))) {
        return true;
      }
    }
    return false;
  };
}

export async function findStudents(
  text: string
): Promise<{ ok: true; students: FoundStudent[]; more: boolean } | Failure> {
  const user = await requireRole(SEARCH_ROLES);
  try {
    if (String(text).trim().length < MIN_LENGTH) {
      throw new Error(`Type at least ${MIN_LENGTH} letters or digits.`);
    }
    const [{ students, cutOff }, isOwn, hostels] = await Promise.all([
      searchStudentAccounts(String(text)),
      ownStudents(user),
      listHostels(),
    ]);
    const mine = await Promise.all(students.map(isOwn));
    const own = students.filter((_, i) => mine[i]);
    if (own.length === 0) {
      throw new Error(
        cutOff
          ? "Too many students match. Type more of the register number or name."
          : "None of your students match. Type the register number, or the start of the name."
      );
    }
    return {
      ok: true,
      more: cutOff || own.length > MAX_RESULTS,
      students: own.slice(0, MAX_RESULTS).map((s) => ({
        uid: s.uid,
        name: s.name,
        registerNumber: s.registerNumber ?? "",
        className: s.className ?? "",
        year: s.year ?? "",
        hostelName: hostels.find((h) => h.id === s.hostelId)?.name ?? "",
        floor: s.floor ?? "",
        roomNo: s.roomNo ?? "",
        phone: s.phone ?? "",
        parentPhone: s.parentPhone ?? "",
        active: s.active !== false,
      })),
    };
  } catch (err) {
    return failure(err);
  }
}

/** A student's latest requests, without those this person may not open. */
export async function getRequestsOfStudent(
  uid: string
): Promise<{ ok: true; requests: StudentRequest[] } | Failure> {
  const user = await requireRole(SEARCH_ROLES);
  try {
    const snap = await adminDb.collection("users").doc(String(uid)).get();
    const student = snap.data() as UserProfile | undefined;
    if (!student?.roles.includes("student") || !(await (await ownStudents(user))(student))) {
      throw new Error("This student isn't assigned to you.");
    }
    const passes = await getLatestPassesOf(snap.id);
    const access = await Promise.all(passes.map((pass) => getPassAccess(user, pass)));
    return {
      ok: true,
      requests: passes
        .filter((_, i) => !access[i]!.refusal)
        .map((pass) => ({
          id: pass.id,
          passCode: pass.passCode,
          isLeave: pass.isLeave === true,
          status: pass.status,
          leavingDateTime: pass.leavingDateTime,
        })),
    };
  } catch (err) {
    return failure(err);
  }
}
