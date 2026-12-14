"use server";

import { z } from "zod";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

// This is the ONLY place a student account's `role` and the matching
// `role: "student"` custom claim get set. The client (see
// `registerWithRegisterNumber` in `src/lib/firebase/auth-helpers.ts`) only
// creates the Firebase Auth user and then calls this server action with the
// uid it got back — it never gets to decide its own role.

const createStudentProfileSchema = z.object({
  uid: z.string().min(1),
  registerNumber: z.string().trim().min(1),
  name: z.string().trim().min(1),
  phone: z.string().trim().min(1),
  className: z.string().trim().min(1),
  year: z.enum(["1", "2", "3", "4"]),
  hostelId: z.string().trim().min(1),
  roomNo: z.string().trim().min(1),
  floor: z.string().trim().min(1),
  parentPhone: z.string().trim().min(1),
});

export type CreateStudentProfileInput = z.infer<
  typeof createStudentProfileSchema
>;

export type CreateStudentProfileResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Server Action. Input: the fields collected at signup plus the Firebase
 * Auth `uid` the client just created. Sets the `role: "student"` custom
 * claim on the Auth user, then writes the `users/{uid}` Firestore profile
 * document. Defensive/validated with zod — never trust the client payload
 * shape.
 */
export async function createStudentProfile(
  input: CreateStudentProfileInput
): Promise<CreateStudentProfileResult> {
  const parsed = createStudentProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid profile data submitted." };
  }

  const {
    uid,
    registerNumber,
    name,
    phone,
    className,
    year,
    hostelId,
    roomNo,
    floor,
    parentPhone,
  } = parsed.data;

  try {
    await adminAuth.setCustomUserClaims(uid, { role: "student" });

    await adminDb
      .collection("users")
      .doc(uid)
      .set({
        uid,
        role: "student",
        name,
        email: `${registerNumber.toLowerCase()}@outpass.asmesrit.com`,
        phone,
        registerNumber,
        className,
        year,
        hostelId,
        roomNo,
        floor,
        parentPhone,
        signatureUrl: null,
        fcmTokens: [],
        active: true,
        createdAt: new Date().toISOString(),
      });

    return { ok: true };
  } catch {
    return { ok: false, error: "Failed to create student profile." };
  }
}
