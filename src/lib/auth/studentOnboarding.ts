"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

// Mandatory student onboarding: Google sign-in with the official college
// email, then a profile-completion form, then an e-signature — in that
// order. No other way to create a student account exists. Once onboarded,
// any login method (Google, or a password set later from /account/profile)
// works — this file only governs the one-time creation path.
const STUDENT_EMAIL_DOMAIN = "sritcbe.ac.in";

function isCollegeEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${STUDENT_EMAIL_DOMAIN}`);
}

export type StartOnboardingResult =
  | { ok: true; status: "existing" }
  | { ok: true; status: "new"; suggestedName: string | null }
  | { ok: false; error: string };

/**
 * Called right after a student's Google sign-in from the /signup entry
 * point, before any session cookie exists. Verifies the ID token and:
 *   - if a `users/{uid}` profile already exists, reports "existing" (client
 *     should establish the session and go straight to their dashboard —
 *     this is just a returning student using Google to sign in again);
 *   - if not, enforces the official college email domain and reports "new"
 *     (client should establish the session anyway, then route to
 *     /signup/profile to finish onboarding).
 * Creates nothing itself — profile creation only happens in
 * completeStudentOnboarding, after the form is actually submitted.
 */
export async function startStudentOnboarding(
  idToken: string
): Promise<StartOnboardingResult> {
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    return { ok: false, error: "Your sign-in session expired. Please try again." };
  }

  const existing = await adminDb.collection("users").doc(decoded.uid).get();
  if (existing.exists) {
    return { ok: true, status: "existing" };
  }

  const email = decoded.email ?? "";
  if (!isCollegeEmail(email)) {
    return {
      ok: false,
      error: `Please sign in with your official college email (@${STUDENT_EMAIL_DOMAIN}).`,
    };
  }

  return { ok: true, status: "new", suggestedName: decoded.name ?? null };
}

const completeOnboardingSchema = z.object({
  registerNumber: z.string().trim().min(1, "Register number is required"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(5, "Enter a valid phone number"),
  className: z.string().trim().min(1, "Class is required"),
  year: z.enum(["1", "2", "3", "4"]),
  // Free-text hostel name instead of a live dropdown: Firestore rules
  // require authentication to read the `hostels` collection, and a
  // not-yet-onboarded student has a session cookie but no role/claim yet.
  // Admin can reconcile this free-text value against the real `hostels`
  // collection later via /admin/hostels.
  hostelId: z.string().trim().min(1, "Hostel name is required"),
  roomNo: z.string().trim().min(1, "Room number is required"),
  floor: z.string().trim().min(1, "Floor is required"),
  parentPhone: z.string().trim().min(5, "Enter a valid parent phone number"),
});

export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;
export type CompleteOnboardingResult = { ok: true } | { ok: false; error: string };

/**
 * Finishes onboarding for the student currently identified by the session
 * cookie (set right after their Google sign-in, before this page even
 * loads — see /api/auth/session). Re-verifies the college email domain and
 * that no profile already exists, since this is a Server Action and must
 * never trust the client alone. This is the ONLY place a student account's
 * `roles: ["student"]` custom claim and Firestore profile get created.
 */
export async function completeStudentOnboarding(
  input: CompleteOnboardingInput
): Promise<CompleteOnboardingResult> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("session")?.value;
  if (!sessionCookie) {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  let decoded;
  try {
    decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  const existing = await adminDb.collection("users").doc(decoded.uid).get();
  if (existing.exists) {
    return { ok: false, error: "Your profile is already set up." };
  }

  const email = decoded.email ?? "";
  if (!isCollegeEmail(email)) {
    return {
      ok: false,
      error: `Please sign in with your official college email (@${STUDENT_EMAIL_DOMAIN}).`,
    };
  }

  const parsed = completeOnboardingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  try {
    await adminAuth.setCustomUserClaims(decoded.uid, { roles: ["student"] });
    await adminDb
      .collection("users")
      .doc(decoded.uid)
      .set({
        uid: decoded.uid,
        roles: ["student"],
        email,
        signatureUrl: null,
        fcmTokens: [],
        active: true,
        createdAt: new Date().toISOString(),
        ...parsed.data,
      });
    return { ok: true };
  } catch {
    return { ok: false, error: "Failed to save your profile. Please try again." };
  }
}
