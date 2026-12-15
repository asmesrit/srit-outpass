"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { adminAuth } from "@/lib/firebase/admin";

const setPasswordSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type SetPasswordResult = { ok: true } | { ok: false; error: string };

/**
 * Lets the signed-in user attach a password credential to their account —
 * mainly for students who onboarded via Google-only sign-in and now want
 * the option to also sign in with their register number/email/phone/
 * username + a password (see resolveLoginEmail), without needing Google
 * every time.
 */
export async function setPassword(input: { password: string }): Promise<SetPasswordResult> {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "admin",
  ]);

  const parsed = setPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid password." };
  }

  try {
    await adminAuth.updateUser(user.uid, { password: parsed.data.password });
    return { ok: true };
  } catch {
    return { ok: false, error: "Failed to set password. Please try again." };
  }
}
