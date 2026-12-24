import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

/**
 * Signing in with a personal Google account makes Firebase create a second,
 * empty user next to the student's real one. This removes it again. Anything
 * with a profile is a real account and is left alone. Never throws.
 */
export async function removeSpareGoogleUser(token: DecodedIdToken): Promise<void> {
  try {
    if (token.firebase.sign_in_provider !== "google.com") return;
    if ((await adminDb.collection("users").doc(token.uid).get()).exists) return;
    await adminAuth.deleteUser(token.uid);
  } catch (err) {
    console.error("Could not remove the spare Google user", err);
  }
}
