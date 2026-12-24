// Access codes let new students sign up. An admin or a deputy warden creates one
// and shares it. These are the rules of a code; reading and saving them is in
// src/lib/auth/accessCodeStore.ts.

/** A student who signed in with a code, stored in `accessCodes/{code}.students`. */
export interface CodeStudent {
  uid: string;
  name: string;
  email: string;
  registerNumber?: string; // known once the form is saved
  startedAt: string; // ISO timestamp
  finishedAt: string | null; // null until the form is saved
}

/** Stored at `accessCodes/{code}`. */
export interface AccessCode {
  hostelId: string | null; // null = students of any block
  maxStudents: number | null; // null = no maximum
  createdBy: string; // uid
  createdByName: string;
  createdAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  stoppedAt: string | null;
  students: CodeStudent[];
}

/** What the admin can change on the Settings page (`config/accessCodes`). */
export interface AccessCodeLimits {
  startMinutes: number;
  startStudents: number;
  deputyMaxHours: number;
  deputyMaxStudents: number;
  adminMaxDays: number;
}

export const DEFAULT_CODE_LIMITS: AccessCodeLimits = {
  startMinutes: 30,
  startStudents: 20,
  deputyMaxHours: 24,
  deputyMaxStudents: 50,
  adminMaxDays: 30,
};

// Without 0/O and 1/I/L, which are easy to mix up when read from a screen.
export const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 6;
const CODE_PATTERN = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);

/** The stored form of a typed code ("k7m-4qx" -> "K7M4QX"), or null if it can't be one. */
export function normalizeCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[\s-]/g, "");
  return CODE_PATTERN.test(code) ? code : null;
}

/** "K7M4QX" -> "K7M-4QX" */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

// Signing in with a code holds a place this long, so that nobody fills in the
// whole form only to find that the code has expired or filled up meanwhile.
export const FORM_MINUTES = 30;

export function holdsPlace(student: CodeStudent, now: number): boolean {
  return (
    student.finishedAt !== null || now - Date.parse(student.startedAt) < FORM_MINUTES * 60 * 1000
  );
}

export type CodeState = "open" | "full" | "expired" | "stopped";

export function codeState(code: AccessCode, now: number): CodeState {
  if (code.stoppedAt) return "stopped";
  if (now >= Date.parse(code.expiresAt)) return "expired";
  const taken = code.students.filter((s) => holdsPlace(s, now)).length;
  return code.maxStudents !== null && taken >= code.maxStudents ? "full" : "open";
}
