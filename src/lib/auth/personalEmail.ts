"use server";

import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import {
  PERSONAL_EMAIL_TAKEN,
  isLoginEmailOfAnother,
  personalEmailRef,
  preparePersonalEmail,
} from "@/lib/auth/studentRecords";
import { removeSpareGoogleUser } from "@/lib/auth/spareGoogleUser";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { personalEmailSchema } from "@/lib/studentDetails";
import type { UserProfile } from "@/lib/types";

/**
 * Lets the signed-in user register a personal email as an alternate login
 * identifier (alongside their register number / institutional email /
 * username). Uniqueness is enforced via a `personalEmails/{email}` reservation
 * doc, since Firestore has no native unique-field constraint. With a password
 * it works at once, because resolveLoginEmail() resolves it to the account's
 * real sign-in email. For Google sign-in, a student first has to confirm that
 * the address is theirs: see confirmPersonalEmail below.
 */
export async function setPersonalEmail(rawEmail: string): Promise<ActionResult<{ email: string }>> {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);

  try {
    const email = personalEmailSchema.parse(rawEmail);
    if (!email) throw new Error("Enter a valid personal email");
    if (await isLoginEmailOfAnother(email, user.uid)) throw new Error(PERSONAL_EMAIL_TAKEN);

    const userRef = adminDb.collection("users").doc(user.uid);
    await adminDb.runTransaction(async (tx) => {
      const previous = ((await tx.get(userRef)).data() as UserProfile).personalEmail;
      const reserveEmail = await preparePersonalEmail(tx, user.uid, email, previous);
      tx.update(userRef, { personalEmail: email });
      reserveEmail();
    });
    return { ok: true, email };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Confirms the signed-in student's personal email. `idToken` comes from signing
 * in to that Google account in a separate window, which proves it is theirs.
 * From then on "Sign in with Google" accepts it (src/lib/auth/firstSignIn.ts).
 */
export async function confirmPersonalEmail(idToken: string): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
    let token;
    try {
      token = await adminAuth.verifyIdToken(idToken);
    } catch {
      throw new Error("The Google window has expired. Please try again.");
    }
    if (token.firebase.sign_in_provider !== "google.com" || token.email_verified !== true) {
      throw new Error("Please choose a Google account.");
    }
    const chosen = (token.email ?? "").toLowerCase();
    if (!user.personalEmail) throw new Error("Save your personal email first.");
    if (chosen !== user.personalEmail) {
      if (token.uid !== user.uid) await removeSpareGoogleUser(token);
      throw new Error(
        `You chose ${chosen}. Choose ${user.personalEmail}, or change your personal email first.`
      );
    }

    const ref = personalEmailRef(chosen);
    await adminDb.runTransaction(async (tx) => {
      // It may have been changed by a deputy warden in the meantime.
      if ((await tx.get(ref)).data()?.uid !== user.uid) {
        throw new Error("Your personal email has changed. Refresh the page and try again.");
      }
      tx.set(ref, { uid: user.uid, confirmed: true });
    });
    await removeSpareGoogleUser(token);
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
