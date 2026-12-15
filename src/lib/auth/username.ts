"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";

const USERNAME_PATTERN = /^[a-z0-9._]{3,20}$/;

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    USERNAME_PATTERN,
    "Username must be 3-20 characters: lowercase letters, numbers, dots, or underscores only."
  );

export type SetUsernameResult = { ok: true; username: string } | { ok: false; error: string };

/**
 * Lets the signed-in user claim (or change) their login username.
 * Uniqueness is enforced via a `usernames/{username}` reservation document
 * (`{uid}`) checked and written inside a transaction — Firestore has no
 * native unique-field constraint, so this doc *is* the constraint. Any
 * previous username the user held is released in the same transaction.
 */
export async function setUsername(rawUsername: string): Promise<SetUsernameResult> {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "admin",
  ]);

  const parsed = usernameSchema.safeParse(rawUsername);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid username." };
  }
  const username = parsed.data;

  try {
    await adminDb.runTransaction(async (tx) => {
      const newRef = adminDb.collection("usernames").doc(username);
      const newSnap = await tx.get(newRef);

      if (newSnap.exists && newSnap.data()?.uid !== user.uid) {
        throw new Error("TAKEN");
      }

      const userRef = adminDb.collection("users").doc(user.uid);
      const userSnap = await tx.get(userRef);
      const previousUsername = userSnap.data()?.username as string | undefined;

      if (previousUsername && previousUsername !== username) {
        tx.delete(adminDb.collection("usernames").doc(previousUsername));
      }

      tx.set(newRef, { uid: user.uid });
      tx.update(userRef, { username });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "TAKEN") {
      return { ok: false, error: "That username is already taken." };
    }
    return { ok: false, error: "Failed to set username. Please try again." };
  }

  return { ok: true, username };
}
