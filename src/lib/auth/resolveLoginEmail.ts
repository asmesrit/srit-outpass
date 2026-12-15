"use server";

import { adminDb } from "@/lib/firebase/admin";

export type ResolveLoginEmailResult =
  | { ok: true; email: string }
  | { ok: false; error: string };

const GENERIC_NOT_FOUND = "No account found for that login. Check your details and try again.";

/**
 * Turns whatever the user typed into the single "login identifier" field —
 * their register number, phone number, username, or email — into the real
 * email their Firebase Auth account was created with (a synthetic
 * `<regno>@outpass.asmesrit.com` for students, a real institutional email
 * for staff). This runs BEFORE sign-in (no session yet), so it only ever
 * returns an email string or a generic "not found" — never which lookup
 * path matched, to avoid leaking account existence details beyond what a
 * failed login already would.
 */
export async function resolveLoginEmail(
  rawIdentifier: string
): Promise<ResolveLoginEmailResult> {
  const identifier = rawIdentifier.trim();
  if (!identifier) {
    return { ok: false, error: "Enter your register number, email, phone, or username." };
  }

  // Looks like an email already (covers staff signing in with their real
  // institutional email, or anyone typing their full synthetic email) — use
  // it directly, no Firestore lookup needed.
  if (identifier.includes("@")) {
    return { ok: true, email: identifier.toLowerCase() };
  }

  const usersRef = adminDb.collection("users");

  // Try register number (stored as entered, e.g. "727723CS001" — compare
  // case-insensitively since students may type it in any case).
  const byRegisterNumber = await usersRef
    .where("registerNumber", "==", identifier.toUpperCase())
    .limit(1)
    .get();
  if (!byRegisterNumber.empty) {
    const email = byRegisterNumber.docs[0]!.data().email as string;
    return { ok: true, email };
  }

  // Try phone number (exact match on the stored value).
  const byPhone = await usersRef.where("phone", "==", identifier).limit(1).get();
  if (!byPhone.empty) {
    const email = byPhone.docs[0]!.data().email as string;
    return { ok: true, email };
  }

  // Try username reservation doc.
  const usernameSnap = await adminDb
    .collection("usernames")
    .doc(identifier.toLowerCase())
    .get();
  if (usernameSnap.exists) {
    const uid = usernameSnap.data()!.uid as string;
    const userSnap = await usersRef.doc(uid).get();
    if (userSnap.exists) {
      return { ok: true, email: userSnap.data()!.email as string };
    }
  }

  return { ok: false, error: GENERIC_NOT_FOUND };
}
