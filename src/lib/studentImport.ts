import { normalizeName } from "@/lib/names";
import type { StudentDetails } from "@/lib/studentDetails";

// Reading the admin's Excel list of students. Pure functions, no database:
// src/lib/admin/importActions.ts checks the rows and saves them.

export type ImportField =
  | "name"
  | "registerNumber"
  | "collegeEmail"
  | "year"
  | "className"
  | "hostel"
  | "floor"
  | "roomNo"
  | "phone"
  | "parentPhone"
  | "personalEmail";

/** One student as typed in the file. `row` is the row number Excel shows. */
export type ImportRow = Record<ImportField, string> & { row: number };

/** A student on the list who hasn't signed in yet, at `studentImports/{college email}`. */
export interface ImportedStudent extends StudentDetails {
  email: string;
  importedAt: string; // ISO timestamp
  importedBy: string; // uid
}

export interface CheckedRow {
  row: ImportRow;
  /** "update" replaces an earlier import; "joined" already has an account and is left alone. */
  status: "new" | "update" | "joined" | "problem";
  problem?: string;
}

export const MAX_IMPORT_ROWS = 1000;

/** The first heading is the one in the template; the others are accepted too. */
export const IMPORT_COLUMNS: { field: ImportField; headings: string[]; example: string }[] = [
  { field: "name", headings: ["Full Name", "Name", "Student Name"], example: "Arun Kumar" },
  {
    field: "registerNumber",
    headings: ["Register Number", "Register No", "Reg No", "Roll Number", "Roll No"],
    example: "71772311001",
  },
  {
    field: "collegeEmail",
    headings: ["College Email", "College Mail", "College Mail ID", "Email", "Mail ID", "Email ID"],
    example: "arun.kumar@sritcbe.ac.in",
  },
  { field: "year", headings: ["Year"], example: "2" },
  { field: "className", headings: ["Class", "Section"], example: "CSE A" },
  {
    field: "hostel",
    headings: ["Hostel Block", "Block", "Hostel", "Hostel Name"],
    example: "Boys Block A",
  },
  { field: "floor", headings: ["Floor"], example: "1" },
  { field: "roomNo", headings: ["Room Number", "Room No", "Room"], example: "112" },
  {
    field: "phone",
    headings: ["Student Phone", "Phone", "Phone Number", "Mobile", "Student Mobile"],
    example: "9876543210",
  },
  {
    field: "parentPhone",
    headings: ["Parent Phone", "Parent Mobile", "Parents Phone", "Parent Phone Number"],
    example: "9876543211",
  },
  {
    field: "personalEmail",
    headings: ["Personal Email", "Personal Mail", "Personal Mail ID"],
    example: "arun@gmail.com (can be left empty)",
  },
];
const OPTIONAL: ImportField[] = ["personalEmail"];

const letters = (text: string) => normalizeName(text).replace(/[^a-z]/g, "");
const cellText = (cell: unknown) => (cell === null || cell === undefined ? "" : String(cell).trim());

/** Finds the headings and returns the rows below them. Throws an Error for the admin. */
export function readImportRows(sheet: unknown[][]): { rows: ImportRow[]; unused: string[] } {
  const fieldOf = new Map(
    IMPORT_COLUMNS.flatMap((c) => c.headings.map((h) => [letters(h), c.field] as const))
  );
  // Lists often have a title above the headings.
  const headingRow = sheet
    .slice(0, 10)
    .findIndex((cells) => cells.filter((c) => fieldOf.has(letters(cellText(c)))).length >= 4);
  if (headingRow === -1) {
    throw new Error("Could not find the column headings. Use the headings from the template.");
  }

  const columns = new Map<ImportField, number>();
  const unused: string[] = [];
  sheet[headingRow]!.forEach((cell, i) => {
    const heading = cellText(cell);
    const field = fieldOf.get(letters(heading));
    if (field && columns.has(field)) {
      throw new Error(`Two columns are for the same thing: "${heading}". Remove one of them.`);
    }
    if (field) columns.set(field, i);
    else if (heading) unused.push(heading);
  });
  const missing = IMPORT_COLUMNS.filter(
    (c) => !columns.has(c.field) && !OPTIONAL.includes(c.field)
  ).map((c) => c.headings[0]);
  if (missing.length > 0) throw new Error(`These columns are missing: ${missing.join(", ")}.`);

  const rows: ImportRow[] = [];
  sheet.slice(headingRow + 1).forEach((cells, i) => {
    if (cells.every((c) => cellText(c) === "")) return;
    const row = { row: headingRow + i + 2 } as ImportRow;
    for (const { field } of IMPORT_COLUMNS) {
      const column = columns.get(field);
      row[field] = column === undefined ? "" : cellText(cells[column]);
    }
    rows.push(row);
  });
  if (rows.length === 0) throw new Error("There are no students in the first sheet of that file.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`A file can have ${MAX_IMPORT_ROWS} students at most. Split it into two files.`);
  }
  return { rows, unused };
}

const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4" };

/** "II", "2nd year" and "Year 2" all mean "2". */
export function readYear(text: string): string {
  const match = /^(?:year )?([1-4]|i{1,3}|iv)(?:st|nd|rd|th)?(?: year)?$/.exec(normalizeName(text));
  return match ? (ROMAN[match[1]!] ?? match[1]!) : text;
}
