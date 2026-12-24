"use server";

import type { DecodedIdToken } from "firebase-admin/auth";
import { provisionStaffFromInvite } from "@/lib/auth/staffOnboarding";
import { joinFromImport } from "@/lib/auth/studentImports";
import { removeSpareGoogleUser } from "@/lib/auth/spareGoogleUser";
import { personalEmailRef } from "@/lib/auth/studentRecords";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

export type PrepareSignInResult =
  /** With a `customToken`, the browser must sign in with that instead. */
  | { ok: true; customToken?: string }
  | { ok: false; error: string };

/**
 * Called right after every Google sign-in on the login page, before the
 * session is made. Makes the account of someone the admin has already added:
 * invited staff, or a student on the imported list. For a student's confirmed
 * personal email it hands over to their real account. Does nothing for everyone
 * else.
 */
export async function prepareGoogleSignIn(idToken: string): Promise<PrepareSignInResult> {
  let token;
  try {
    token = await adminAuth.verifyIdToken(idToken);
  } catch {
    return { ok: false, error: "Your sign-in session expired. Please try again." };
  }
  const existing = await adminDb.collection("users").doc(token.uid).get();
  if (existing.exists) return { ok: true };

  if (await provisionStaffFromInvite(token)) return { ok: true };
  if (await joinFromImport(token)) return { ok: true };
  return signInByPersonalEmail(token);
}

async function signInByPersonalEmail(token: DecodedIdToken): Promise<PrepareSignInResult> {
  if (!token.email || token.email_verified !== true) return { ok: true };
  if (token.firebase.sign_in_provider !== "google.com") return { ok: true };

  const reservation = (await personalEmailRef(token.email.toLowerCase()).get()).data();
  if (!reservation) return { ok: true };
  await removeSpareGoogleUser(token);
  // Someone could have typed an address that isn't theirs, so it only counts
  // once the student has confirmed it.
  if (reservation.confirmed !== true) {
    return {
      ok: false,
      error:
        "This personal email isn't confirmed yet. Sign in with your college email, then confirm it in My Profile.",
    };
  }
  return { ok: true, customToken: await adminAuth.createCustomToken(reservation.uid as string) };
}
