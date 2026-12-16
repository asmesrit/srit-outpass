"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";

const personalEmailSchema = z.string().trim().toLowerCase().email("Enter a valid email address");

export type SetPersonalEmailResult =
  | { ok: true; email: string }
  | { ok: false; error: string };

/**
 * Lets the signed-in user register a personal email as an alternate login
 * identifier (alongside their register number / institutional email /
 * username) — useful for students whose college email isn't issued yet, or
 * who just prefer it. Mirrors src/lib/auth/username.ts exactly: uniqueness
 * is enforced via a `personalEmails/{email}` reservation doc checked and
 * written inside a transaction, since Firestore has no native unique-field
 * constraint. This does NOT create a second Firebase Auth credential — it's
 * just another identifier that resolveLoginEmail() resolves back to the
 * account's real sign-in email, same as a username does.
 */
export async function setPersonalEmail(rawEmail: string): Promise<SetPersonalEmailResult> {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);

  const parsed = personalEmailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid email." };
  }
  const email = parsed.data;

  try {
    await adminDb.runTransaction(async (tx) => {
      const newRef = adminDb.collection("personalEmails").doc(email);
      const newSnap = await tx.get(newRef);

      if (newSnap.exists && newSnap.data()?.uid !== user.uid) {
        throw new Error("TAKEN");
      }

      const userRef = adminDb.collection("users").doc(user.uid);
      const userSnap = await tx.get(userRef);
      const previousEmail = userSnap.data()?.personalEmail as string | undefined;

      if (previousEmail && previousEmail !== email) {
        tx.delete(adminDb.collection("personalEmails").doc(previousEmail));
      }

      tx.set(newRef, { uid: user.uid });
      tx.update(userRef, { personalEmail: email });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "TAKEN") {
      return { ok: false, error: "That email is already registered to another account." };
    }
    return { ok: false, error: "Failed to save email. Please try again." };
  }

  return { ok: true, email };
}
