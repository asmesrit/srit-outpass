"use client";

import { FirebaseError } from "firebase/app";
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { auth, withSeparateAuth } from "@/lib/firebase/client";
import type { UserRole } from "@/lib/types";

// Client-side authentication helpers. All of these run in the browser and
// manipulate the Firebase client Auth SDK directly. None of them are
// sufficient on their own to establish a server session — always follow a
// successful call with `establishSession()` so the `session` httpOnly cookie
// (read by `src/lib/auth/session.ts` on the server) gets set.

const SLOW_CONNECTION =
  "The connection is slow or was lost. Check your internet and try again.";
const APP_PROBLEM = "The app can't sign you in right now. Try again in a few minutes.";
const TIME_LIMIT_MS = 20 * 1000;

/** An error whose message is written for the person signing in. */
class SignInError extends Error {}

/** Without this, a stalled connection would leave "Signing in..." up for ever. */
function withTimeLimit<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SignInError(SLOW_CONNECTION)), TIME_LIMIT_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** Signs in with a Google account via popup. Pass `hostedDomain` to nudge
 * Google's account chooser toward a specific Google Workspace domain (used
 * by the student onboarding flow, which requires the official college
 * email) — this is a UX hint only, never a security boundary; the real
 * domain check happens server-side in `startStudentOnboarding`. Does NOT
 * establish a server session by itself; call `establishSession()`
 * immediately after. */
export async function signInWithGoogle(hostedDomain?: string): Promise<void> {
  const provider = new GoogleAuthProvider();
  if (hostedDomain) {
    provider.setCustomParameters({ hd: hostedDomain });
  }
  await signInWithPopup(auth, provider);
}

/**
 * Asks the user to sign in to one particular Google account, without leaving
 * their own. Returns proof of it for the server, or null if they closed the
 * window.
 */
export async function proveGoogleAccount(email: string): Promise<string | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ login_hint: email, prompt: "select_account" });
  try {
    return await withSeparateAuth(async (separateAuth) => {
      const { user } = await signInWithPopup(separateAuth, provider);
      return user.getIdToken();
    });
  } catch (err) {
    const closed = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];
    if (err instanceof FirebaseError && closed.includes(err.code)) return null;
    throw err;
  }
}

/**
 * Signs in with any supported login identifier — register number, phone
 * number, username, or real email — + password. Resolves the identifier to
 * the account's actual Firebase Auth email via the `resolveLoginEmail`
 * server action first (students who've set a password sign in with their
 * real college email under the hood; staff use their real one too), then
 * signs in with that email. Does NOT establish a server session by itself;
 * call `establishSession()` immediately after.
 */
export async function signInWithIdentifier(
  identifier: string,
  password: string
): Promise<void> {
  const { resolveLoginEmail } = await import("@/lib/auth/resolveLoginEmail");
  const result = await withTimeLimit(resolveLoginEmail(identifier));
  if (!result.ok) {
    throw new SignInError(result.error);
  }
  await withTimeLimit(signInWithEmailAndPassword(auth, result.email, password));
}

const INACTIVE_ACCOUNT_MESSAGE = "Your account is inactive. Please contact the admin.";

/** Thrown when an admin has switched this account to Inactive, so the login
 * and sign-up pages can say so instead of a generic "sign-in failed". */
export class InactiveAccountError extends Error {
  constructor() {
    super(INACTIVE_ACCOUNT_MESSAGE);
    this.name = "InactiveAccountError";
  }
}

/** True for our own inactive-account error, and for Firebase's equivalent
 * when the sign-in itself is refused because the account is disabled. */
export function isInactiveAccountError(err: unknown): boolean {
  return (
    err instanceof InactiveAccountError ||
    (err instanceof FirebaseError && err.code === "auth/user-disabled")
  );
}

/** What to tell the person. Never the raw text of a Firebase error. */
export function signInErrorMessage(err: unknown, fallback: string): string {
  if (isInactiveAccountError(err)) return INACTIVE_ACCOUNT_MESSAGE;
  if (err instanceof SignInError) return err.message;
  if (err instanceof FirebaseError) {
    if (err.code === "auth/network-request-failed") return SLOW_CONNECTION;
    if (err.code === "auth/too-many-requests") {
      return "Too many wrong attempts. Wait a few minutes, then try again.";
    }
    return fallback;
  }
  // The browser reports a request that never arrived as a TypeError. Anything
  // else went wrong on the server, so don't blame the password.
  return err instanceof TypeError ? SLOW_CONNECTION : APP_PROBLEM;
}

/**
 * Takes the currently signed-in Firebase Auth user's ID token and POSTs it
 * to `/api/auth/session` to establish the server session cookie. Must be
 * called right after a successful `signInWithGoogle()` or
 * `signInWithIdentifier()` call.
 *
 * Returns the user's roles, or `null` if they're authenticated with
 * Firebase but have no `users/{uid}` profile yet (a brand-new student who
 * just signed in with Google for the first time) — callers should send a
 * `null` result to `/signup` to complete onboarding rather than treating it
 * as a login failure.
 */
export function establishSession(): Promise<UserRole[] | null> {
  return withTimeLimit(createSession());
}

async function createSession(): Promise<UserRole[] | null> {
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

  if (response.status === 403) {
    throw new InactiveAccountError();
  }
  if (!response.ok) {
    throw new Error("Failed to establish server session.");
  }

  const { roles } = (await response.json()) as { roles: UserRole[] | null };
  return roles;
}
