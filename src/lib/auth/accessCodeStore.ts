import "server-only";

import { cookies } from "next/headers";
import type { Transaction } from "firebase-admin/firestore";
import {
  DEFAULT_CODE_LIMITS,
  codeState,
  holdsPlace,
  type AccessCode,
  type AccessCodeLimits,
  type CodeState,
} from "@/lib/accessCodes";
import { adminDb } from "@/lib/firebase/admin";
import { runBusyTransaction } from "@/lib/firebase/retry";
import { coversAllBlocks } from "@/lib/roles";
import type { UserProfile } from "@/lib/types";

export const accessCodeRef = (code: string) => adminDb.collection("accessCodes").doc(code);

export async function getCodeLimits(): Promise<AccessCodeLimits> {
  const snap = await adminDb.collection("config").doc("accessCodes").get();
  return { ...DEFAULT_CODE_LIMITS, ...snap.data() };
}

export interface ListedCode extends AccessCode {
  code: string;
  state: CodeState;
  /** Signed in with the code, but the form isn't saved yet. */
  filling: number;
}

const LIST_SIZE = 50;

/** The newest codes: all of them for the admin and the Chief Warden, their own for a deputy warden. */
export async function listAccessCodes(user: UserProfile): Promise<ListedCode[]> {
  const codes = adminDb.collection("accessCodes");
  // A deputy's are sorted here rather than by Firestore, which would need an
  // extra index for it. One person only ever makes a modest number.
  const snap = coversAllBlocks(user)
    ? await codes.orderBy("createdAt", "desc").limit(LIST_SIZE).get()
    : await codes.where("createdBy", "==", user.uid).get();

  const now = Date.now();
  return snap.docs
    .map((doc) => {
      const code = doc.data() as AccessCode;
      return {
        ...code,
        code: doc.id,
        state: codeState(code, now),
        filling: code.students.filter((s) => !s.finishedAt && holdsPlace(s, now)).length,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, LIST_SIZE);
}

// ---------------------------------------------------------------------
// A new student's place
// ---------------------------------------------------------------------

// A whole room may sign up within seconds, and every one of them changes the
// same code. Transactions that collide like that are slow and can fail, so they
// take turns on this server, and try again if another server got in the way.
let lastTurn: Promise<unknown> = Promise.resolve();

/** Runs a transaction that changes a code's students. */
export function changeCodeInTurn<T>(change: (tx: Transaction) => Promise<T>): Promise<T> {
  const turn = lastTurn.then(() => runBusyTransaction(change));
  lastTurn = turn.catch(() => {});
  return turn;
}

export const CODE_PROBLEMS = {
  unknown: "That access code isn't right. Check it and try again.",
  full: "This access code has reached its student limit. Ask your deputy warden for a new one.",
  expired: "This access code has expired. Ask your deputy warden for a new one.",
  stopped: "This access code has been stopped. Ask your deputy warden for a new one.",
};

// Remembers which code a student signed in with, for the form that follows. It
// only points at a code: the place itself is checked on the code every time.
const CODE_COOKIE = "access-code";

/**
 * Holds a place on the code for a student who has just signed in. Returns the
 * reason if they can't have one.
 */
export async function takePlace(
  code: string,
  student: { uid: string; name: string; email: string }
): Promise<string | null> {
  const ref = accessCodeRef(code);
  const problem = await changeCodeInTurn(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return CODE_PROBLEMS.unknown;
    const data = snap.data() as AccessCode;
    const now = Date.now();
    const state = codeState(data, now);
    const held = data.students.some((s) => s.uid === student.uid && holdsPlace(s, now));

    // Coming back to finish the form is fine even if the code has since expired.
    if (state === "expired" && held) return null;
    if (state !== "open" && !(state === "full" && held)) return CODE_PROBLEMS[state];

    tx.update(ref, {
      students: [
        ...data.students.filter((s) => s.uid !== student.uid),
        { ...student, startedAt: new Date(now).toISOString(), finishedAt: null },
      ],
    });
    return null;
  });
  if (problem) return problem;

  (await cookies()).set(CODE_COOKIE, code, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
    path: "/signup",
  });
  return null;
}

/** The code this student signed in with, if any. Not proof that they hold a place. */
export async function getChosenCode(): Promise<string | null> {
  return (await cookies()).get(CODE_COOKIE)?.value || null;
}

/** Why this student can't finish signing up with the code, or null if they can. */
export function placeProblem(code: AccessCode | undefined, uid: string): string | null {
  if (!code) return CODE_PROBLEMS.unknown;
  if (code.stoppedAt) return CODE_PROBLEMS.stopped;
  const now = Date.now();
  const student = code.students.find((s) => s.uid === uid);
  // Someone slow may still finish while the code has room for them.
  return student && (holdsPlace(student, now) || codeState(code, now) === "open")
    ? null
    : "Your time to fill in this form has run out. Ask your deputy warden for a new access code.";
}
