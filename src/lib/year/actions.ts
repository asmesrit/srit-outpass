"use server";

import { randomUUID } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { searchStudentAccounts } from "@/lib/admin/accounts";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { studentImports } from "@/lib/auth/studentImports";
import {
  countFinishedBefore,
  hasRecentBackup,
  removeFinishedBefore,
} from "@/lib/backup/oldPasses";
import { getBackupState } from "@/lib/backup/state";
import { adminDb } from "@/lib/firebase/admin";
import type { ImportedStudent } from "@/lib/studentImport";
import { forgetStudentLists } from "@/lib/studentLists";
import type { AcademicYear, Outpass, OutpassStatus, TutorAssignment, UserProfile } from "@/lib/types";
import { isNewcomer, nextYear, yearLabel } from "@/lib/year/academicYear";
import {
  getYearState,
  lastChangeAt,
  toYearState,
  yearPlanRef,
  yearStateRef,
  type YearItem,
  type YearPlan,
  type YearRun,
} from "@/lib/year/state";

// Starting a new academic year, from the admin's New Academic Year page:
//   years 1-3 move up, together with their tutors' class assignments
//   final years can't sign in any more, but their details are kept
// Then, separately, last year's finished passes can be removed.

const UNFINISHED: OutpassStatus[] = [
  "PENDING_TUTOR",
  "PENDING_AC",
  "PENDING_HOD",
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
  "TUTOR_APPROVED",
  "DEPUTY_WARDEN_APPROVED",
  "CHIEF_WARDEN_APPROVED",
  "PASS_ISSUED",
  "OUT",
  "OVERDUE",
  "RETURNED",
];
const OUTSIDE: OutpassStatus[] = ["OUT", "OVERDUE"];

const STEP_SIZE = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
// Stops a second press from moving everyone up twice.
const MIN_GAP_DAYS = 180;
const UNDO_DAYS = 30;

export interface YearStudent {
  uid: string;
  name: string;
  registerNumber: string;
  year: AcademicYear;
}

export interface YearPreview {
  label: string;
  counts: Record<AcademicYear, number>;
  // Not signed in yet, from the imported list.
  imported: number;
  // First years who joined recently, so they already belong to the new year.
  newcomers: YearStudent[];
  outside: YearStudent[];
  waiting: number;
  finalYearTutors: number;
  hasBackup: boolean;
}

const toYearStudent = (s: UserProfile): YearStudent => ({
  uid: s.uid,
  name: s.name,
  registerNumber: s.registerNumber ?? "",
  year: s.year!,
});

/** Every student who takes part: final years whose login is already off don't. */
async function listMovingStudents(): Promise<UserProfile[]> {
  const snap = await adminDb
    .collection("users")
    .where("roles", "array-contains", "student")
    .select("name", "registerNumber", "year", "active", "createdAt", "roles")
    .get();
  return snap.docs
    .map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile)
    .filter((s) => s.year && (s.year !== "4" || s.active !== false));
}

async function listUnfinishedPasses(): Promise<{ id: string; pass: Outpass }[]> {
  const snap = await adminDb
    .collection("outpasses")
    .where("status", "in", UNFINISHED)
    .select("status", "studentId", "studentSnapshot.name", "studentSnapshot.registerNumber", "studentSnapshot.year")
    .get();
  return snap.docs.map((doc) => ({ id: doc.id, pass: doc.data() as Outpass }));
}

/** Everything the admin should know before starting. Changes nothing. */
export async function previewNewYear(): Promise<ActionResult<{ preview: YearPreview }>> {
  await requireRole(["admin"]);
  try {
    const now = Date.now();
    const [students, imports, passes, tutors, backup] = await Promise.all([
      listMovingStudents(),
      studentImports().select("year", "importedAt").get(),
      listUnfinishedPasses(),
      adminDb.collection("tutorAssignments").get(),
      getBackupState(),
    ]);
    const newcomers = students.filter((s) => isNewcomer(s.year!, s.createdAt, now));
    const counts = { "1": 0, "2": 0, "3": 0, "4": 0 };
    for (const s of students) counts[s.year!] += 1;

    return {
      ok: true,
      preview: {
        label: yearLabel(new Date(now).toISOString()),
        counts,
        imported: imports.docs.filter((doc) => {
          const { year, importedAt } = doc.data() as ImportedStudent;
          return !isNewcomer(year, importedAt, now);
        }).length,
        newcomers: newcomers.map(toYearStudent),
        outside: passes
          .filter(({ pass }) => OUTSIDE.includes(pass.status))
          .map(({ pass }) => ({
            uid: pass.studentId,
            name: pass.studentSnapshot.name,
            registerNumber: pass.studentSnapshot.registerNumber,
            year: pass.studentSnapshot.year,
          })),
        waiting: passes.filter(
          ({ pass }) => !OUTSIDE.includes(pass.status) && pass.status !== "RETURNED"
        ).length,
        finalYearTutors: tutors.docs.filter((doc) => doc.data().year === "4").length,
        hasBackup: hasRecentBackup(backup.lastSuccessAt),
      },
    };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Finds students to leave in their present year. */
export async function findStudentsToHold(
  text: string
): Promise<ActionResult<{ students: YearStudent[] }>> {
  await requireRole(["admin"]);
  try {
    if (String(text).trim().length < 3) throw new Error("Type at least 3 letters or digits.");
    const { students } = await searchStudentAccounts(String(text));
    const found = students.filter((s) => s.year && (s.year !== "4" || s.active !== false));
    if (found.length === 0) throw new Error("No student matches.");
    return { ok: true, students: found.slice(0, 10).map(toYearStudent) };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Saves the plan and moves the tutors. `continueYearChange` then moves the students. */
export async function startNewYear(holdBack: string[]): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const held = new Set(Array.isArray(holdBack) ? holdBack.map(String) : []);
    const now = new Date();
    const startedAt = now.toISOString();
    if (!hasRecentBackup((await getBackupState()).lastSuccessAt)) {
      throw new Error("A backup from the last 2 days is needed first.");
    }

    const [students, imports, tutors] = await Promise.all([
      listMovingStudents(),
      studentImports().get(),
      adminDb.collection("tutorAssignments").get(),
    ]);
    const items: YearItem[] = students
      .filter((s) => !held.has(s.uid))
      .map((s) => ({ uid: s.uid, year: s.year! }));
    if (items.length === 0) throw new Error("There are no students to move.");
    for (const doc of imports.docs) {
      const student = doc.data() as ImportedStudent;
      if (isNewcomer(student.year, student.importedAt, now.getTime())) continue;
      items.push({
        email: doc.id,
        year: student.year,
        ...(student.year === "4" ? { removed: student } : {}),
      });
    }
    const plan: YearPlan = {
      items,
      tutors: tutors.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as TutorAssignment),
    };
    const run: YearRun = {
      id: randomUUID(),
      label: yearLabel(startedAt),
      startedAt,
      stage: "moving",
      position: 0,
      total: items.length,
    };

    await adminDb.runTransaction(async (tx) => {
      const state = toYearState((await tx.get(yearStateRef())).data());
      if (state.run?.stage === "moving" || state.run?.stage === "undoing") {
        throw new Error("A change is already under way. Refresh the page to continue it.");
      }
      const last = lastChangeAt(state);
      if (last && now.getTime() - Date.parse(last) < MIN_GAP_DAYS * DAY_MS) {
        throw new Error(`The academic year ${state.run!.label} has already been started.`);
      }
      tx.set(yearPlanRef(run.id), plan);
      tx.set(yearStateRef(), { run }, { merge: true });
      for (const { id, year } of plan.tutors) {
        const ref = adminDb.collection("tutorAssignments").doc(id);
        const next = nextYear(year);
        if (next) tx.update(ref, { year: next });
        else tx.delete(ref);
      }
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Puts everything back, for a change started by mistake. */
export async function undoNewYear(): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const { run } = await getYearState();
    if (!run) throw new Error("There is nothing to undo.");
    const plan = (await yearPlanRef(run.id).get()).data() as YearPlan | undefined;
    if (!plan) throw new Error("The details needed to undo it are missing.");
    await adminDb.runTransaction(async (tx) => {
      const state = toYearState((await tx.get(yearStateRef())).data());
      if (state.run?.id !== run.id || state.run.stage !== "done") {
        throw new Error("Only a finished change can be undone. Refresh the page.");
      }
      if (Date.now() - Date.parse(run.startedAt) > UNDO_DAYS * DAY_MS) {
        throw new Error(`It can only be undone within ${UNDO_DAYS} days.`);
      }
      tx.set(
        yearStateRef(),
        { run: { ...state.run, stage: "undoing", position: 0 } satisfies YearRun },
        { merge: true }
      );
      for (const { id, ...assignment } of plan.tutors) {
        tx.set(adminDb.collection("tutorAssignments").doc(id), assignment);
      }
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Handles the next few students; the page repeats it until `done`. */
export async function continueYearChange(): Promise<
  ActionResult<{ position: number; total: number; done: boolean }>
> {
  await requireRole(["admin"]);
  try {
    const { run } = await getYearState();
    if (!run) throw new Error("No change has been started.");
    const [planSnap, passes] = await Promise.all([
      yearPlanRef(run.id).get(),
      listUnfinishedPasses(),
    ]);
    const plan = planSnap.data() as YearPlan;

    const result = await adminDb.runTransaction(async (tx) => {
      const current = toYearState((await tx.get(yearStateRef())).data()).run!;
      const undoing = current.stage === "undoing";
      if (current.id !== run.id || (current.stage !== "moving" && !undoing)) {
        return { position: current.position, total: current.total, done: true };
      }

      const items = plan.items.slice(current.position, current.position + STEP_SIZE);
      const refs = items.map((item) =>
        "uid" in item ? adminDb.collection("users").doc(item.uid) : studentImports().doc(item.email)
      );
      const snaps = refs.length > 0 ? await tx.getAll(...refs) : [];
      const now = new Date().toISOString();

      items.forEach((item, i) => {
        const ref = refs[i]!;
        const data = snaps[i]!.data() as (UserProfile & { leftInRun?: string }) | undefined;
        const up = nextYear(item.year);

        if (!up) {
          // Final years: the login goes off, or an unused import off the list.
          if ("removed" in item) {
            if (!undoing && data) tx.delete(ref);
            if (undoing && !data) tx.set(ref, item.removed!);
          } else if (!undoing && data?.year === item.year && data.active !== false) {
            tx.update(ref, { active: false, leftAt: now, leftInRun: run.id });
          } else if (undoing && data?.leftInRun === run.id) {
            tx.update(ref, {
              active: true,
              leftAt: FieldValue.delete(),
              leftInRun: FieldValue.delete(),
            });
          }
          return;
        }

        // Someone the admin has changed by hand since then is left alone.
        const [from, to] = undoing ? [up, item.year] : [item.year, up];
        if (data?.year !== from) return;
        tx.update(ref, { year: to });
        if ("uid" in item) {
          // Their requests carry the year too, which decides who gets them.
          for (const { id, pass } of passes) {
            if (pass.studentId !== item.uid) continue;
            tx.update(adminDb.collection("outpasses").doc(id), {
              "studentSnapshot.year": to,
              updatedAt: now,
            });
          }
        }
      });

      const position = Math.min(current.position + STEP_SIZE, current.total);
      const done = position >= current.total;
      const stage = !done ? current.stage : undoing ? "undone" : "done";
      tx.set(
        yearStateRef(),
        { run: { ...current, position, stage } satisfies YearRun },
        { merge: true }
      );
      return { position, total: current.total, done };
    });
    forgetStudentLists();
    return { ok: true, ...result };
  } catch (err) {
    return toActionResult(err);
  }
}

/** The month from which the admins are reminded to start the new year. */
export async function setYearMonth(month: number): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("Choose a month.");
    await yearStateRef().set({ month }, { merge: true });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

async function yearStart(): Promise<string> {
  const { run } = await getYearState();
  if (run?.stage !== "done") throw new Error("Start the new academic year first.");
  return run.startedAt;
}

/** Finished passes from before the present academic year. */
export async function countLastYearsPasses(): Promise<ActionResult<{ count: number }>> {
  await requireRole(["admin"]);
  try {
    return { ok: true, count: await countFinishedBefore(await yearStart()) };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Removes the next few; the page repeats it until `done`. */
export async function removeLastYearsPasses(): Promise<
  ActionResult<{ removed: number; done: boolean }>
> {
  await requireRole(["admin"]);
  try {
    return { ok: true, ...(await removeFinishedBefore(await yearStart())) };
  } catch (err) {
    return toActionResult(err);
  }
}
