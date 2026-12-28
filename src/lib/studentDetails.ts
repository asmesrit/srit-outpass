import { z } from "zod";
import { COLLEGE_EMAIL_DOMAIN, isCollegeEmail } from "@/lib/collegeEmail";

// The details every student account needs. The sign-up form, the approval page
// and the Excel import all use this one set of rules.

/** "+91 98765-43210" -> "9876543210", so that signing in by phone number works. */
export function normalizePhone(text: string): string {
  const digits = text.replace(/[\s().-]/g, "");
  return digits.replace(/^(?:\+?91|0)(?=\d{10}$)/, "");
}

const requiredText = (message: string, max = 60) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(max, "That is too long")
    .transform((text) => text.replace(/\s+/g, " "));

export const phoneSchema = (message: string) =>
  z
    .string({ error: message })
    .transform(normalizePhone)
    .refine((text) => /^\+?\d{10,15}$/.test(text), message);

/** In small letters. May be empty. */
export const personalEmailSchema = z
  .string({ error: "Enter a valid personal email" })
  .trim()
  .toLowerCase()
  .refine((email) => email === "" || z.email().safeParse(email).success, {
    message: "Enter a valid personal email",
  })
  .refine((email) => !isCollegeEmail(email), {
    message: `Enter a personal email, not the @${COLLEGE_EMAIL_DOMAIN} one`,
  });

export const studentDetailsSchema = z
  .object({
    // In capitals without spaces, which is how signing in looks it up.
    registerNumber: z
      .string({ error: "Enter the register number" })
      .transform((text) => text.replace(/\s+/g, "").toUpperCase())
      .refine((text) => /^[A-Z0-9/-]{1,30}$/.test(text), "Enter a valid register number"),
    name: requiredText("Enter the full name", 100),
    phone: phoneSchema("Enter a valid phone number"),
    parentPhone: phoneSchema("Enter a valid parent phone number"),
    year: z.enum(["1", "2", "3", "4"], { error: "Select the year" }),
    className: requiredText("Select the class"),
    // The document id of a block. Wardens are matched on it.
    hostelId: requiredText("Select the hostel block"),
    floor: requiredText("Select the floor"),
    roomNo: requiredText("Enter the room number", 20),
    // Students must give one. Staff may leave it blank, for older accounts.
    personalEmail: personalEmailSchema,
  })
  .refine((d) => d.phone !== d.parentPhone, {
    message: "The parent's number must be different from the student's",
    path: ["parentPhone"],
  });

/** For the student's own form. */
export const ownDetailsSchema = studentDetailsSchema.refine((d) => d.personalEmail !== "", {
  message: "Enter your personal email",
  path: ["personalEmail"],
});

export type StudentDetails = z.infer<typeof studentDetailsSchema>;
export type StudentDetailsInput = z.input<typeof studentDetailsSchema>;
