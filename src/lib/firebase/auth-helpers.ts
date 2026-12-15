"use client";

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import type { AcademicYear, UserRole } from "@/lib/types";

// Client-side authentication helpers. All of these run in the browser and
// manipulate the Firebase client Auth SDK directly. None of them are
// sufficient on their own to establish a server session — always follow a
// successful call with `establishSession()` so the `session` httpOnly cookie
// (read by `src/lib/auth/session.ts` on the server) gets set.

/** Converts a student register number into the synthetic email used for
 * Firebase Auth's email/password provider (students don't have real email
 * accounts registered with Firebase). */
function registerNumberToEmail(registerNumber: string): string {
  return `${registerNumber.toLowerCase()}@outpass.asmesrit.com`;
}

/** Signs in with a Google account via popup. Works with any Google account —
 * intentionally not restricted to a Workspace domain, since SRIT may not
 * have Google Workspace set up for all roles. Does NOT establish a server
 * session by itself; call `establishSession()` immediately after. */
export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  await signInWithPopup(auth, provider);
}

/** Signs in a student using their register number + password. Maps the
 * register number to the synthetic email Firebase Auth user was created
 * with. Does NOT establish a server session by itself; call
 * `establishSession()` immediately after. */
export async function signInWithRegisterNumber(
  registerNumber: string,
  password: string
): Promise<void> {
  await signInWithEmailAndPassword(
    auth,
    registerNumberToEmail(registerNumber),
    password
  );
}

/**
 * Signs in with any supported login identifier — register number, phone
 * number, username, or real email — + password. Resolves the identifier to
 * the account's actual Firebase Auth email via the `resolveLoginEmail`
 * server action first (students sign in with a synthetic email under the
 * hood; staff use their real one), then signs in with that email. Does NOT
 * establish a server session by itself; call `establishSession()`
 * immediately after.
 */
export async function signInWithIdentifier(
  identifier: string,
  password: string
): Promise<void> {
  const { resolveLoginEmail } = await import("@/lib/auth/resolveLoginEmail");
  const result = await resolveLoginEmail(identifier);
  if (!result.ok) {
    throw new Error(result.error);
  }
  await signInWithEmailAndPassword(auth, result.email, password);
}

export interface RegisterWithRegisterNumberParams {
  registerNumber: string;
  password: string;
  name: string;
  phone: string;
  className: string;
  year: AcademicYear;
  hostelId: string;
  roomNo: string;
  floor: string;
  parentPhone: string;
}

/** Creates a new Firebase Auth user for a student via the synthetic email
 * pattern, then hands the uid + submitted profile fields to the
 * `createStudentProfile` server action so the `users/{uid}` Firestore doc and
 * the `role` custom claim get created server-side. The client never sets its
 * own role/claims. Does NOT establish a server session by itself; call
 * `establishSession()` immediately after. */
export async function registerWithRegisterNumber(
  params: RegisterWithRegisterNumberParams
): Promise<void> {
  const { registerNumber, password, ...profileFields } = params;

  const credential = await createUserWithEmailAndPassword(
    auth,
    registerNumberToEmail(registerNumber),
    password
  );

  // Imported dynamically to keep this client bundle free of server-action
  // wiring concerns until it's actually needed.
  const { createStudentProfile } = await import(
    "@/lib/outpass/createStudentProfile"
  );

  const result = await createStudentProfile({
    uid: credential.user.uid,
    registerNumber,
    ...profileFields,
  });

  if (!result.ok) {
    throw new Error(result.error);
  }
}

/** Role -> post-login landing page, shared by `establishSession()` and the
 * signature page's "Continue" button so the mapping stays in one place. */
export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  student: "/student",
  tutor: "/tutor/queue",
  deputy_warden: "/warden/dashboard",
  chief_warden: "/warden/dashboard",
  security: "/security/manual",
  admin: "/admin/users",
};

/**
 * Takes the currently signed-in Firebase Auth user's ID token and POSTs it
 * to `/api/auth/session` to establish the server session cookie, then
 * redirects to that role's home page. Must be called right after a
 * successful `signInWithGoogle()`, `signInWithRegisterNumber()`, or
 * `registerWithRegisterNumber()` call.
 *
 * Returns the role for callers that want to redirect somewhere other than
 * the default home route (e.g. new signups go to `/account/signature`
 * first).
 */
export async function establishSession(): Promise<UserRole> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("No signed-in Firebase user to establish a session for.");
  }

  const idToken = await user.getIdToken();

  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });

  if (!response.ok) {
    throw new Error("Failed to establish server session.");
  }

  const { role } = (await response.json()) as { role: UserRole };
  return role;
}
