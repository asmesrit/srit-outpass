"use client";

import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import type { UserRole } from "@/lib/types";

// Client-side authentication helpers. All of these run in the browser and
// manipulate the Firebase client Auth SDK directly. None of them are
// sufficient on their own to establish a server session — always follow a
// successful call with `establishSession()` so the `session` httpOnly cookie
// (read by `src/lib/auth/session.ts` on the server) gets set.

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
  const result = await resolveLoginEmail(identifier);
  if (!result.ok) {
    throw new Error(result.error);
  }
  await signInWithEmailAndPassword(auth, result.email, password);
}

/** Role -> post-login landing page, shared by `establishSession()` and the
 * signature page's "Continue" button so the mapping stays in one place. For
 * a multi-role user, pick which entry to use with `pickPrimaryRole()` from
 * `@/lib/roles`. */
export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  student: "/student",
  tutor: "/tutor/queue",
  deputy_warden: "/warden/dashboard",
  chief_warden: "/warden/dashboard",
  security: "/security/scan",
  print_shop: "/print-shop/queue",
  admin: "/admin/users",
};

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
export async function establishSession(): Promise<UserRole[] | null> {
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

  const { roles } = (await response.json()) as { roles: UserRole[] | null };
  return roles;
}
