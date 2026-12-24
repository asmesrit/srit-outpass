"use server";

import { z } from "zod";
import readExcelFile from "read-excel-file/node";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { studentImports } from "@/lib/auth/studentImports";
import { COLLEGE_EMAIL_DOMAIN, isCollegeEmail } from "@/lib/collegeEmail";
import { listDepartments, resolveClass } from "@/lib/departments";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels, matchHostel, resolveFloor } from "@/lib/hostels";
import { studentDetailsSchema, type StudentDetails } from "@/lib/studentDetails";
import {
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  readImportRows,
  readYear,
  type CheckedRow,
  type ImportRow,
  type ImportedStudent,
} from "@/lib/studentImport";
import type { Department, Hostel } from "@/lib/types";

// Importing an Excel list of students (admin only). The preview and the import
// run the same checks, so nothing depends on what the browser sends back.

/** Reads the file and says what would happen to every row. Saves nothing. */
export async function previewStudentImport(
  form: FormData
): Promise<ActionResult<{ rows: CheckedRow[]; unused: string[] }>> {
  await requireRole(["admin"]);
  try {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose an Excel file first.");
    let sheets;
    try {
      sheets = await readExcelFile(Buffer.from(await file.arrayBuffer()));
    } catch {
      throw new Error(
        "Could not read that file. In Excel, save it as an Excel Workbook (.xlsx) and try again."
      );
    }
    const { rows, unused } = readImportRows(sheets[0]?.data ?? []);
    const checked = await checkRows(rows);
    return { ok: true, rows: checked.map((c) => c.result), unused };
  } catch (err) {
    return toActionResult(err);
  }
}

const rowsSchema = z
  .array(
    z.object({
      row: z.number(),
      ...(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.field, z.string().max(500)])) as Record<
        (typeof IMPORT_COLUMNS)[number]["field"],
        z.ZodString
      >),
    })
  )
  .min(1)
  .max(MAX_IMPORT_ROWS);

// Firestore's limit for one batch.
const BATCH_SIZE = 500;

/** Checks the previewed rows again and saves the ones without a problem. */
export async function saveStudentImport(
  input: ImportRow[]
): Promise<ActionResult<{ saved: number; notSaved: number }>> {
  const admin = await requireRole(["admin"]);
  try {
    const rows = rowsSchema.parse(input);
    const importedAt = new Date().toISOString();
    const students = (await checkRows(rows)).flatMap(({ result, student }) =>
      student && (result.status === "new" || result.status === "update") ? [student] : []
    );
    for (let i = 0; i < students.length; i += BATCH_SIZE) {
      const batch = adminDb.batch();
      for (const student of students.slice(i, i + BATCH_SIZE)) {
        batch.set(studentImports().doc(student.email), {
          ...student,
          importedAt,
          importedBy: admin.uid,
        } satisfies ImportedStudent);
      }
      await batch.commit();
    }
    return { ok: true, saved: students.length, notSaved: rows.length - students.length };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Takes one student who hasn't signed in yet off the imported list. */
export async function removeImportedStudent(email: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await studentImports().doc(z.string().min(1).parse(email)).delete();
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Empties the imported list. Students who have already signed in keep their accounts. */
export async function removeAllImportedStudents(): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    for (;;) {
      const snap = await studentImports().limit(BATCH_SIZE).select().get();
      if (snap.empty) return { ok: true };
      const batch = adminDb.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  } catch (err) {
    return toActionResult(err);
  }
}

// ---------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------

type Student = StudentDetails & { email: string };
interface Checked {
  result: CheckedRow;
  student?: Student;
}

async function checkRows(rows: ImportRow[]): Promise<Checked[]> {
  const [hostels, departments] = await Promise.all([listHostels(), listDepartments()]);
  const checked: Checked[] = rows.map((row) => {
    try {
      return { result: { row, status: "new" }, student: readStudent(row, hostels, departments) };
    } catch (err) {
      return problem(row, toActionResult(err).error);
    }
  });

  const students = checked.flatMap((c) => c.student ?? []);
  const known = await findKnown(students);
  const seen = {
    email: new Map<string, number>(),
    registerNumber: new Map<string, number>(),
    personalEmail: new Map<string, number>(),
  };

  return checked.map(({ result, student }) => {
    if (!student) return { result };
    const { row } = result;

    for (const [field, what] of [
      ["email", "college email"],
      ["registerNumber", "register number"],
      ["personalEmail", "personal email"],
    ] as const) {
      const value = student[field];
      if (!value) continue;
      const earlier = seen[field].get(value);
      if (earlier) return problem(row, `Same ${what} as row ${earlier}`);
      seen[field].set(value, row.row);
    }

    if (known.accounts.has(student.email)) return { result: { row, status: "joined" } };
    const numberOwner = known.registerNumbers.get(student.registerNumber);
    if (numberOwner && numberOwner !== student.email) {
      return problem(row, `Register number is already used by ${numberOwner}`);
    }
    const emailOwner = known.personalEmails.get(student.personalEmail);
    if (student.personalEmail && emailOwner && emailOwner !== student.email) {
      return problem(row, `Personal email is already used by ${emailOwner}`);
    }
    const status = known.imports.has(student.email) ? "update" : "new";
    return { result: { row, status }, student };
  });
}

const problem = (row: ImportRow, text: string): Checked => ({
  result: { row, status: "problem", problem: text },
});

/** One row as it would be saved. Throws if something in the row itself is wrong. */
function readStudent(row: ImportRow, hostels: Hostel[], departments: Department[]): Student {
  const email = row.collegeEmail.toLowerCase();
  if (!z.email().safeParse(email).success || !isCollegeEmail(email)) {
    throw new Error(`College email must end with @${COLLEGE_EMAIL_DOMAIN}`);
  }
  if (!row.hostel) throw new Error("Hostel block is missing");
  const hostel = matchHostel(hostels, row.hostel);
  if (!hostel) throw new Error(`There is no block called "${row.hostel}"`);
  if (!row.floor) throw new Error("Floor is missing");
  const floor =
    resolveFloor(hostel, row.floor) ?? resolveFloor(hostel, row.floor.replace(/^floor\s*|\s*floor$/i, ""));
  if (!floor) throw new Error(`${hostel.name} has no floor "${row.floor}"`);
  if (!row.className) throw new Error("Class is missing");
  const className = resolveClass(departments, row.className);
  if (!className) throw new Error(`There is no class called "${row.className}"`);

  const details = studentDetailsSchema.parse({
    registerNumber: row.registerNumber,
    name: row.name,
    phone: row.phone,
    parentPhone: row.parentPhone,
    year: readYear(row.year),
    className,
    hostelId: hostel.id,
    floor,
    roomNo: row.roomNo,
    personalEmail: row.personalEmail,
  });
  return { ...details, email };
}

/**
 * What already exists for these students. It looks up only their own numbers
 * and emails, which costs far fewer reads than loading every account.
 */
async function findKnown(students: Student[]) {
  const emails = students.map((s) => s.email);
  const numbers = students.map((s) => s.registerNumber);
  const personal = students.map((s) => s.personalEmail).filter(Boolean);
  const users = adminDb.collection("users");
  const fields = ["email", "registerNumber", "personalEmail"];

  const lookUp = async (collection: FirebaseFirestore.Query, field: string, values: string[]) => {
    // Firestore's limit for one "in" filter is 30.
    const parts = Array.from({ length: Math.ceil(values.length / 30) }, (_, i) =>
      values.slice(i * 30, i * 30 + 30)
    );
    const snaps = await Promise.all(
      parts.map((part) => collection.where(field, "in", part).select(...fields).get())
    );
    return snaps.flatMap((snap) => snap.docs.map((doc) => doc.data() as Partial<Student>));
  };

  const [accounts, accountsByNumber, loginEmails, personalOfAccounts, imports, ...otherImports] =
    await Promise.all([
      lookUp(users, "email", emails),
      lookUp(users, "registerNumber", numbers),
      lookUp(users, "email", personal),
      lookUp(users, "personalEmail", personal),
      lookUp(studentImports(), "email", emails),
      lookUp(studentImports(), "registerNumber", numbers),
      lookUp(studentImports(), "personalEmail", personal),
    ]);
  // An import that this file replaces doesn't stand in the way of its other rows.
  const replaced = new Set(emails);
  const others = otherImports.flat().filter((s) => !replaced.has(s.email!));

  return {
    accounts: new Set(accounts.map((s) => s.email!)),
    imports: new Set(imports.map((s) => s.email!)),
    registerNumbers: new Map(
      [...others, ...accountsByNumber].map((s) => [s.registerNumber!, s.email!])
    ),
    personalEmails: new Map([
      ...[...others, ...personalOfAccounts].map((s) => [s.personalEmail ?? "", s.email!] as const),
      ...loginEmails.map((s) => [s.email!, s.email!] as const),
    ]),
  };
}
