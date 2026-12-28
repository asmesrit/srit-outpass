import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { hasAnyRole } from "@/lib/roles";
import type { UserProfile, UserRole } from "@/lib/types";

// Server-only session helpers.
//
// Two-layer auth design (see also `src/middleware.ts`):
//   1. Middleware (Edge runtime) only checks that a `session` cookie is
//      PRESENT, as a fast redirect-to-/login gate. It cannot verify the
//      cookie because the Firebase Admin SDK needs Node.js APIs that aren't
//      available at the Edge.
//   2. Every protected Server Component page/layout MUST additionally call
//      `requireRole([...])` (or at least `getCurrentUser()`) from this file.
//      That's where the cookie is actually cryptographically verified via
//      `adminAuth.verifySessionCookie()` and the caller's role is checked.
//      Middleware presence-checking alone is NOT real enforcement — treat it
//      only as a UX shortcut to avoid flashing protected UI before a known
//      logged-out user bounces to /login.

/**
 * Reads the `session` cookie, verifies it against Firebase Admin, and
 * returns the matching `users/{uid}` Firestore document typed as
 * `UserProfile`. Returns `null` if there is no session cookie, the cookie is
 * invalid/expired/revoked, the Firestore user document doesn't exist, or an
 * admin has switched the account to Inactive.
 * Never throws — safe to call unconditionally at the top of any Server
 * Component.
 */
// Wrapped in React's per-request cache: the (protected) layout and every
// nested page each call getCurrentUser()/requireRole() independently, which
// without this would mean two full round trips (one session-cookie
// verification against Firebase Auth + one Firestore read) for the exact
// same user on every single navigation. cache() makes every call within one
// request share the same in-flight/resolved promise. This matters a lot
// more than usual here since the deployed function and Firestore aren't in
// the same region (see vercel.json) — each round trip is expensive.
export const getCurrentUser = cache(async (): Promise<UserProfile | null> => {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("session")?.value;
    if (!sessionCookie) return null;

    // `true` = check for session revocation on every call.
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);

    const snapshot = await adminDb.collection("users").doc(decoded.uid).get();
    if (!snapshot.exists) return null;

    const profile = snapshot.data() as UserProfile;
    if (profile.active === false) return null;
    return profile;
  } catch {
    // Expired/invalid/revoked cookie, or any other verification failure —
    // treat exactly like "not logged in" rather than letting this throw
    // into page rendering.
    return null;
  }
});

/**
 * For the /signup/profile onboarding-completion page only. Verifies the
 * session cookie set right after a first-time Google sign-in and returns
 * the authenticated `{uid, email}` — WITHOUT requiring a `users/{uid}`
 * Firestore profile to already exist, since the whole point of this page is
 * to create that profile. Returns `null` if there's no valid session, OR if
 * a profile already exists (this page isn't for them anymore; they should
 * already be redirected to their dashboard instead).
 */
export async function getPendingOnboardingUser(): Promise<{ uid: string; email: string } | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("session")?.value;
    if (!sessionCookie) return null;

    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);

    const snapshot = await adminDb.collection("users").doc(decoded.uid).get();
    if (snapshot.exists) return null;

    return { uid: decoded.uid, email: decoded.email ?? "" };
  } catch {
    return null;
  }
}

/**
 * Guard for protected Server Component pages. Call it at the very top of
 * the page/layout:
 *
 *   const user = await requireRole(["tutor"]);
 *
 * Redirects to `/login` if there is no valid session, or if the logged-in
 * user's role is not in `allowed`. Otherwise returns the verified
 * `UserProfile` so the page can use it directly.
 */
export async function requireRole(allowed: readonly UserRole[]): Promise<UserProfile> {
  const user = await getCurrentUser();
  if (!user || !hasAnyRole(user.roles, allowed)) {
    redirect("/login");
  }
  return user;
}
