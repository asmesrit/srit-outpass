"use server";

import { cookies } from "next/headers";
import { normalizeCode, codeState, type AccessCode } from "@/lib/accessCodes";
import {
  CODE_PROBLEMS,
  accessCodeRef,
  changeCodeInTurn,
  getChosenCode,
  placeProblem,
  takePlace,
} from "@/lib/auth/accessCodeStore";
import { toActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { notifyApprovers } from "@/lib/auth/studentApproval";
import { joinFromImport } from "@/lib/auth/studentImports";
import {
  asProfileUpdate,
  checkStudentDetails,
  preparePersonalEmail,
} from "@/lib/auth/studentRecords";
import { COLLEGE_EMAIL_DOMAIN, isCollegeEmail } from "@/lib/collegeEmail";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { ownDetailsSchema, type StudentDetailsInput } from "@/lib/studentDetails";
import type { StudentApproval, UserProfile } from "@/lib/types";

// Student onboarding: an access code from the admin or a deputy warden, Google
// sign-in with the official college email, a form with the student's details,
// an e-signature, and approval of the details by the admin or a deputy warden
// (src/lib/admin/studentActions.ts). Once onboarded, any login method (Google,
// or a password set later from /account/profile) works.

const NOT_COLLEGE_EMAIL = `Please sign in with your official college email (@${COLLEGE_EMAIL_DOMAIN}).`;

/** `email_verified` matters: without it, anyone could claim a college address. */
function hasCollegeEmail(token: { email?: string; email_verified?: boolean }): boolean {
  return token.email_verified === true && isCollegeEmail(token.email ?? "");
}

/**
 * First step of signing up: tells the student whether their code works before
 * they sign in. It holds nothing, and the code is checked again afterwards.
 */
export async function checkAccessCode(
  text: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const code = normalizeCode(String(text));
  if (!code) return { ok: false, error: CODE_PROBLEMS.unknown };
  const data = (await accessCodeRef(code).get()).data() as AccessCode | undefined;
  if (!data) return { ok: false, error: CODE_PROBLEMS.unknown };
  const state = codeState(data, Date.now());
  // A student who already holds a place may still finish on a full or expired
  // code, and only signing in can tell who they are.
  if (state === "stopped" || (state !== "open" && data.students.every((s) => s.finishedAt))) {
    return { ok: false, error: CODE_PROBLEMS[state] };
  }
  return { ok: true };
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
 *   - if not, enforces the official college email domain, holds a place on
 *     the access code and reports "new" (client should establish the session anyway, then route to
 *     /signup/profile to finish onboarding).
 * Creates nothing itself — profile creation only happens in
 * completeStudentOnboarding, after the form is actually submitted.
 */
export async function startStudentOnboarding(
  idToken: string,
  accessCode: string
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

  if (!hasCollegeEmail(decoded)) return { ok: false, error: NOT_COLLEGE_EMAIL };
  // Imported students need no code, wherever they sign in.
  if (await joinFromImport(decoded)) return { ok: true, status: "existing" };

  const code = normalizeCode(String(accessCode));
  const email = decoded.email!;
  try {
    const problem = code
      ? await takePlace(code, { uid: decoded.uid, name: decoded.name ?? email, email })
      : CODE_PROBLEMS.unknown;
    if (problem) return { ok: false, error: problem };
  } catch {
    return { ok: false, error: "Could not use the access code just now. Please try again." };
  }

  return { ok: true, status: "new", suggestedName: decoded.name ?? null };
}

export type CompleteOnboardingResult = { ok: true } | { ok: false; error: string };

/**
 * Finishes onboarding for the student currently identified by the session
 * cookie (set right after their Google sign-in, before this page even
 * loads — see /api/auth/session). Re-verifies the college email domain and
 * that no profile already exists, since this is a Server Action and must
 * never trust the client alone. The new account waits for approval.
 */
export async function completeStudentOnboarding(
  input: StudentDetailsInput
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

  if (!hasCollegeEmail(decoded)) return { ok: false, error: NOT_COLLEGE_EMAIL };

  const code = await getChosenCode();
  if (!code) return { ok: false, error: "Enter your access code again to continue." };

  try {
    const { details, hostel } = await checkStudentDetails(
      ownDetailsSchema.parse(input),
      decoded.uid
    );

    const userRef = adminDb.collection("users").doc(decoded.uid);
    // Together, so a place can't be lost or stopped between the check and the save.
    const problem = await changeCodeInTurn(async (tx) => {
      const [codeSnap, userSnap, reserveEmail] = await Promise.all([
        tx.get(accessCodeRef(code)),
        tx.get(userRef),
        preparePersonalEmail(tx, decoded.uid, details.personalEmail),
      ]);
      if (userSnap.exists) return "Your profile is already set up.";
      const data = codeSnap.data() as AccessCode | undefined;
      const noPlace = placeProblem(data, decoded.uid);
      if (noPlace) return noPlace;
      if (data!.hostelId && data!.hostelId !== hostel.id) {
        return "Your access code is for a different hostel block.";
      }

      const now = new Date().toISOString();
      tx.set(userRef, {
        uid: decoded.uid,
        roles: ["student"],
        email: decoded.email!.toLowerCase(),
        signatureUrl: null,
        fcmTokens: [],
        active: true,
        createdAt: now,
        ...details,
        approval: { status: "waiting", submittedAt: now },
      } satisfies UserProfile);
      reserveEmail();
      tx.update(codeSnap.ref, {
        students: data!.students.map((s) =>
          s.uid === decoded.uid
            ? {
                ...s,
                name: details.name,
                registerNumber: details.registerNumber,
                finishedAt: now,
              }
            : s
        ),
      });
      return null;
    });
    if (problem) return { ok: false, error: problem };

    await notifyApprovers(details.name, details);
    // Only the Firestore rules use this claim; the app itself reads the roles
    // saved above. So a failure here must not look like a failed sign-up.
    await adminAuth
      .setCustomUserClaims(decoded.uid, { roles: ["student"] })
      .catch((err) => console.error("Could not set the student claim", err));
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Sends corrected details for approval again, after they were rejected. */
export async function resubmitStudentDetails(
  input: StudentDetailsInput
): Promise<CompleteOnboardingResult> {
  const user = await requireRole(["student"]);
  try {
    const { details } = await checkStudentDetails(ownDetailsSchema.parse(input), user.uid);
    const userRef = adminDb.collection("users").doc(user.uid);
    await adminDb.runTransaction(async (tx) => {
      const current = (await tx.get(userRef)).data() as UserProfile;
      if (current.approval?.status !== "rejected") {
        throw new Error("Your details have already been sent. Refresh the page.");
      }
      const reserveEmail = await preparePersonalEmail(
        tx,
        user.uid,
        details.personalEmail,
        current.personalEmail
      );
      const approval: StudentApproval = {
        status: "waiting",
        submittedAt: new Date().toISOString(),
      };
      tx.update(userRef, { ...asProfileUpdate(details), approval });
      reserveEmail();
    });
    await notifyApprovers(details.name, details);
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}