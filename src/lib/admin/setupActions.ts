"use server";

import { z } from "zod";
import type { Query } from "firebase-admin/firestore";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { getUnfinishedPasses } from "@/lib/auth/studentRecords";
import { listDepartments, resolveClass } from "@/lib/departments";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels, resolveFloor } from "@/lib/hostels";
import { findName, floorLabel, isSameName, splitNames } from "@/lib/names";
import { forgetStudentLists } from "@/lib/studentLists";
import { markAssignmentsChanged } from "@/lib/warden/routing";
import type {
  Department,
  Hostel,
  TutorAssignment,
  UserRole,
  WardenAssignment,
} from "@/lib/types";

// The lists everything else depends on: hostel blocks and floors, who looks
// after them, departments and classes, and where each student belongs.
// The Chief Warden can change blocks, floors and wardens too; the rest is the
// admin's. Same `{ ok }` result pattern as ./actions.ts, for the same reason.

const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(60, "That name is too long")
  .transform((name) => name.replace(/\s+/g, " "));

function parseNames(text: string, what: string): string[] {
  const names = splitNames(text);
  if (names.length === 0) throw new Error(`Enter at least one ${what}.`);
  if (names.some((name) => name.length > 30)) {
    throw new Error(`Each ${what} must be 30 letters or fewer.`);
  }
  return names;
}

async function countStudents(filters: Record<string, string>): Promise<number> {
  // Imported students who haven't signed in yet count too.
  const counts = await Promise.all(
    ["users", "studentImports"].map(async (collection) => {
      let query: Query = adminDb.collection(collection);
      for (const [field, value] of Object.entries(filters)) query = query.where(field, "==", value);
      return (await query.count().get()).data().count;
    })
  );
  return counts[0]! + counts[1]!;
}

const studentsAre = (n: number) => (n === 1 ? "1 student is" : `${n} students are`);

// ---------------------------------------------------------------------
// Hostel blocks and floors
// ---------------------------------------------------------------------

const createHostelSchema = z.object({
  name: nameSchema,
  type: z.enum(["boys", "girls"]),
  floors: z.string().default(""),
});

export type CreateHostelInput = z.input<typeof createHostelSchema>;

/** Creates a hostel block. `floors` is typed as "Ground, 1, 2" and may be empty. */
export async function createHostel(
  input: CreateHostelInput
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin", "head_warden"]);
  try {
    const parsed = createHostelSchema.parse(input);
    const floors = parsed.floors.trim() ? parseNames(parsed.floors, "floor") : [];
    if ((await listHostels()).some((h) => isSameName(h.name, parsed.name))) {
      throw new Error(`"${parsed.name}" already exists.`);
    }
    const docRef = await adminDb.collection("hostels").add({
      name: parsed.name,
      type: parsed.type,
      floors,
    } satisfies Omit<Hostel, "id">);
    forgetStudentLists();
    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Removes a block that nobody lives in and nobody is assigned to. */
export async function deleteHostel(id: string): Promise<ActionResult> {
  await requireRole(["admin", "head_warden"]);
  try {
    const hostel = await getHostel(id);
    const living = await countStudents({ hostelId: id });
    if (living > 0) {
      throw new Error(`${studentsAre(living)} in ${hostel.name}. Move them to another block first.`);
    }
    if ((await getHostelAssignments(id)).length > 0) {
      throw new Error(`Remove the warden assignments for ${hostel.name} first.`);
    }
    await adminDb.collection("hostels").doc(id).delete();
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Adds floors, typed as "Ground, 1, 2". Ones that already exist are skipped. */
export async function addFloors(hostelId: string, text: string): Promise<ActionResult> {
  await requireRole(["admin", "head_warden"]);
  try {
    const added = parseNames(text, "floor");
    const ref = adminDb.collection("hostels").doc(hostelId);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("That block no longer exists. Refresh the page.");
      const floors = (snap.data() as Hostel).floors ?? [];
      tx.update(ref, { floors: [...floors, ...added.filter((name) => !findName(floors, name))] });
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Removes a floor that nobody lives on and no deputy warden is linked to. */
export async function removeFloor(hostelId: string, floor: string): Promise<ActionResult> {
  await requireRole(["admin", "head_warden"]);
  try {
    const living = await countStudents({ hostelId, floor });
    if (living > 0) {
      throw new Error(
        `${studentsAre(living)} on ${floorLabel(floor)}. Move them to another floor first.`
      );
    }
    // Dropping the last floor from an assignment would silently turn it into
    // "the whole block", so the admin has to remove the assignment instead.
    if ((await getHostelAssignments(hostelId)).some((a) => findName(a.floors ?? [], floor))) {
      throw new Error(`A deputy warden is linked to ${floorLabel(floor)}. Remove that assignment first.`);
    }
    const ref = adminDb.collection("hostels").doc(hostelId);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("That block no longer exists. Refresh the page.");
      const floors = (snap.data() as Hostel).floors ?? [];
      tx.update(ref, { floors: floors.filter((name) => name !== floor) });
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

async function getHostel(id: string): Promise<Hostel> {
  const snap = await adminDb.collection("hostels").doc(id).get();
  if (!snap.exists) throw new Error("That block no longer exists. Refresh the page.");
  return { ...snap.data(), id: snap.id } as Hostel;
}

async function getHostelAssignments(hostelId: string): Promise<WardenAssignment[]> {
  const snap = await adminDb
    .collection("wardenAssignments")
    .where("hostelId", "==", hostelId)
    .get();
  return snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as WardenAssignment);
}

// ---------------------------------------------------------------------
// Warden assignments
// ---------------------------------------------------------------------

const createWardenAssignmentSchema = z.object({
  wardenUid: z.string().min(1, "Select a warden"),
  hostelId: z.string().min(1, "Select a block"),
  year: z.enum(["1", "2", "3", "4", "all"]),
  level: z.enum(["deputy_warden", "chief_warden"]),
  floors: z.array(z.string()).default([]),
});

export type CreateWardenAssignmentInput = z.input<typeof createWardenAssignmentSchema>;

/**
 * Puts a warden in charge of a block for one year or all years. A deputy
 * warden can be given only some floors; no floors means the whole block.
 */
export async function createWardenAssignment(
  input: CreateWardenAssignmentInput
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin", "head_warden"]);
  try {
    const parsed = createWardenAssignmentSchema.parse(input);

    const [hostel, wardenSnap] = await Promise.all([
      getHostel(parsed.hostelId),
      adminDb.collection("users").doc(parsed.wardenUid).get(),
    ]);
    const roles = (wardenSnap.data()?.roles as UserRole[] | undefined) ?? [];
    if (!roles.includes(parsed.level)) {
      throw new Error("That person doesn't have this warden role. Change it on the Accounts page.");
    }
    if (parsed.level === "chief_warden" && parsed.floors.length > 0) {
      throw new Error("An associate warden covers the whole block, not single floors.");
    }
    const floors = parsed.floors.map((floor) => {
      const name = findName(hostel.floors ?? [], floor);
      if (!name) throw new Error(`${hostel.name} has no floor ${floor}. Refresh the page.`);
      return name;
    });

    const overlaps = (await getHostelAssignments(hostel.id)).some(
      (a) =>
        a.wardenUid === parsed.wardenUid &&
        a.level === parsed.level &&
        (a.year === parsed.year || a.year === "all" || parsed.year === "all") &&
        (!a.floors?.length || floors.length === 0 || floors.some((f) => findName(a.floors!, f)))
    );
    if (overlaps) {
      throw new Error(
        "This warden is already assigned there. Remove the old assignment to change it."
      );
    }

    const docRef = adminDb.collection("wardenAssignments").doc();
    const batch = adminDb.batch();
    batch.create(docRef, {
      wardenUid: parsed.wardenUid,
      hostelId: hostel.id,
      year: parsed.year,
      level: parsed.level,
      ...(floors.length > 0 ? { floors } : {}),
    } satisfies Omit<WardenAssignment, "id">);
    markAssignmentsChanged(batch);
    await batch.commit();
    forgetStudentLists();
    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Deletes a `wardenAssignments` document. */
export async function deleteWardenAssignment(id: string): Promise<ActionResult> {
  await requireRole(["admin", "head_warden"]);
  try {
    if (!id) throw new Error("Missing assignment id");
    const batch = adminDb.batch();
    batch.delete(adminDb.collection("wardenAssignments").doc(id));
    markAssignmentsChanged(batch);
    await batch.commit();
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Departments and classes
// ---------------------------------------------------------------------

/** A class belongs to one department only: tutors are matched by its name. */
function refuseTakenClasses(departments: Department[], classes: string[]): void {
  for (const department of departments) {
    const taken = classes.find((name) => findName(department.classes, name));
    if (taken) throw new Error(`"${taken}" is already in ${department.name}.`);
  }
}

/** Creates a department. `classes` is typed as "CSE A, CSE B". */
export async function createDepartment(input: {
  name: string;
  classes: string;
}): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin"]);
  try {
    const name = nameSchema.parse(input.name);
    const classes = parseNames(input.classes, "class");
    const departments = await listDepartments();
    if (departments.some((d) => isSameName(d.name, name))) {
      throw new Error(`"${name}" already exists.`);
    }
    refuseTakenClasses(departments, classes);
    const docRef = await adminDb
      .collection("departments")
      .add({ name, classes } satisfies Omit<Department, "id">);
    forgetStudentLists();
    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Adds classes, typed as "CSE A, CSE B", to a department. */
export async function addClasses(departmentId: string, text: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const added = parseNames(text, "class");
    refuseTakenClasses(await listDepartments(), added);
    const ref = adminDb.collection("departments").doc(departmentId);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("That department no longer exists. Refresh the page.");
      const classes = (snap.data() as Department).classes;
      tx.update(ref, {
        classes: [...classes, ...added.filter((name) => !findName(classes, name))],
      });
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

async function refuseUsedClass(className: string): Promise<void> {
  const inClass = await countStudents({ className });
  if (inClass > 0) throw new Error(`${studentsAre(inClass)} in ${className}. Move them first.`);
  const tutors = await adminDb
    .collection("tutorAssignments")
    .where("className", "==", className)
    .limit(1)
    .get();
  if (!tutors.empty) throw new Error(`Remove the tutor assignment for ${className} first.`);
}

/** Removes a class that has no students and no tutor. */
export async function removeClass(departmentId: string, className: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await refuseUsedClass(className);
    const ref = adminDb.collection("departments").doc(departmentId);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("That department no longer exists. Refresh the page.");
      const classes = (snap.data() as Department).classes;
      tx.update(ref, { classes: classes.filter((name) => name !== className) });
    });
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Removes a department whose classes have no students and no tutors. */
export async function deleteDepartment(id: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const ref = adminDb.collection("departments").doc(id);
    const classes = ((await ref.get()).data() as Department | undefined)?.classes ?? [];
    for (const className of classes) await refuseUsedClass(className);
    await ref.delete();
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Tutor-class assignments (see src/lib/tutor/routing.ts)
// ---------------------------------------------------------------------

const createTutorAssignmentSchema = z.object({
  tutorUid: z.string().min(1, "Select a tutor"),
  className: z.string().trim().min(1, "Select a class"),
  year: z.enum(["1", "2", "3", "4"]),
});

export type CreateTutorAssignmentInput = z.infer<typeof createTutorAssignmentSchema>;

/** Creates a `tutorAssignments` document linking a tutor to a class/year. */
export async function createTutorAssignment(
  input: CreateTutorAssignmentInput
): Promise<ActionResult<{ id: string }>> {
  await requireRole(["admin"]);
  try {
    const parsed = createTutorAssignmentSchema.parse(input);
    const className = resolveClass(await listDepartments(), parsed.className);
    if (!className) throw new Error("Select a class from the list.");

    const sameClass = await adminDb
      .collection("tutorAssignments")
      .where("className", "==", className)
      .where("year", "==", parsed.year)
      .get();
    if (sameClass.docs.some((doc) => doc.data().tutorUid === parsed.tutorUid)) {
      throw new Error("This tutor already has that class.");
    }

    const docRef = await adminDb.collection("tutorAssignments").add({
      tutorUid: parsed.tutorUid,
      className,
      year: parsed.year,
    } satisfies Omit<TutorAssignment, "id">);

    forgetStudentLists();
    return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Deletes a `tutorAssignments` document. */
export async function deleteTutorAssignment(id: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (!id) throw new Error("Missing assignment id");
    await adminDb.collection("tutorAssignments").doc(id).delete();
    forgetStudentLists();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Where a student belongs
// ---------------------------------------------------------------------

const setStudentPlaceSchema = z.object({
  uid: z.string().min(1),
  hostelId: z.string().min(1, "Select a block"),
  floor: z.string().trim().default(""),
  className: z.string().trim().default(""),
});

export type SetStudentPlaceInput = z.input<typeof setStudentPlaceSchema>;

/**
 * Sets a student's block, floor and class, which decide who gets their
 * requests. Requests already waiting move to the right warden and tutor as
 * soon as this is saved, because the copies recorded on them are corrected too.
 *
 * A floor or class left as it was is accepted even if it isn't on the list, so
 * one part of an older, hand-typed profile can be fixed at a time.
 */
export async function setStudentPlace(input: SetStudentPlaceInput): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    const parsed = setStudentPlaceSchema.parse(input);

    const userRef = adminDb.collection("users").doc(parsed.uid);
    const [userSnap, hostels, departments] = await Promise.all([
      userRef.get(),
      listHostels(),
      listDepartments(),
    ]);
    const student = userSnap.data();
    if (!student || !(student.roles as UserRole[]).includes("student")) {
      throw new Error("Only a student's details can be set here.");
    }
    const hostel = hostels.find((h) => h.id === parsed.hostelId);
    if (!hostel) {
      throw new Error("That block no longer exists. Refresh the page and try again.");
    }

    const change: { hostelId: string; floor?: string; className?: string } = {
      hostelId: hostel.id,
    };
    if (parsed.floor !== (student.floor ?? "") || hostel.id !== student.hostelId) {
      const floor = resolveFloor(hostel, parsed.floor);
      if (!floor && hostel.floors?.length) throw new Error(`Select a floor in ${hostel.name}.`);
      if (floor) change.floor = floor;
    }
    if (parsed.className !== (student.className ?? "")) {
      const className = resolveClass(departments, parsed.className);
      if (!className) throw new Error("Select a class from the list.");
      change.className = className;
    }

    const passes = await getUnfinishedPasses(parsed.uid);

    const now = new Date().toISOString();
    const batch = adminDb.batch();
    batch.update(userRef, change);
    passes.forEach((ref) =>
      batch.update(ref, {
        "studentSnapshot.hostelId": hostel.id,
        "studentSnapshot.hostelName": hostel.name,
        ...(change.floor ? { "studentSnapshot.floor": change.floor } : {}),
        ...(change.className ? { "studentSnapshot.className": change.className } : {}),
        updatedAt: now,
      })
    );
    await batch.commit();

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
