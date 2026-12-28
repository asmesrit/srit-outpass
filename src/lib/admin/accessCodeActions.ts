"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import {
  CODE_LENGTH,
  CODE_LETTERS,
  type AccessCode,
  type AccessCodeLimits,
} from "@/lib/accessCodes";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { accessCodeRef, getCodeLimits } from "@/lib/auth/accessCodeStore";
import { getDeputyBlocks } from "@/lib/warden/routing";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { countOf } from "@/lib/names";
import { coversAllBlocks } from "@/lib/roles";

// Creating and stopping access codes (the admin, the Chief Warden and deputy
// wardens), and the limits on them (the admin). The Chief Warden can do what
// the admin can, for any block. Same `{ ok }` result pattern as ./actions.ts.

const wholeNumber = (what: string) =>
  z.number({ error: `Enter ${what}.` }).int(`Enter ${what}.`).min(1, `Enter ${what}.`);

const createAccessCodeSchema = z.object({
  hostelId: z.string().min(1).nullable(),
  minutes: wholeNumber("how long the code should work"),
  maxStudents: wholeNumber("how many students can use it").nullable(),
});

export type CreateAccessCodeInput = z.infer<typeof createAccessCodeSchema>;

/**
 * Creates a code for one block, or for every block with `hostelId: null`. Deputy
 * wardens can only use their own blocks, and always need a student limit.
 */
export async function createAccessCode(
  input: CreateAccessCodeInput
): Promise<ActionResult<{ code: string }>> {
  const user = await requireRole(["admin", "head_warden", "deputy_warden"]);
  try {
    const parsed = createAccessCodeSchema.parse(input);
    const anyBlock = coversAllBlocks(user);
    const limits = await getCodeLimits();

    const maxMinutes = anyBlock ? limits.adminMaxDays * 24 * 60 : limits.deputyMaxHours * 60;
    if (parsed.minutes > maxMinutes) {
      const longest = anyBlock
        ? countOf(limits.adminMaxDays, "day")
        : countOf(limits.deputyMaxHours, "hour");
      throw new Error(`A code can work for ${longest} at most.`);
    }
    if (
      !anyBlock &&
      (parsed.maxStudents === null || parsed.maxStudents > limits.deputyMaxStudents)
    ) {
      throw new Error(`A code can be for ${countOf(limits.deputyMaxStudents, "student")} at most.`);
    }

    if (!anyBlock) {
      const own = await getDeputyBlocks(user.uid);
      if (!parsed.hostelId || !own.includes(parsed.hostelId)) {
        throw new Error("You can only create codes for your own block.");
      }
    }
    if (
      parsed.hostelId &&
      !(await adminDb.collection("hostels").doc(parsed.hostelId).get()).exists
    ) {
      throw new Error("That block no longer exists. Refresh the page.");
    }

    const now = Date.now();
    const code = Array.from(
      { length: CODE_LENGTH },
      () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]
    ).join("");
    // `create` refuses to replace a code that already exists.
    await accessCodeRef(code).create({
      hostelId: parsed.hostelId,
      maxStudents: parsed.maxStudents,
      createdBy: user.uid,
      createdByName: user.name,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + parsed.minutes * 60 * 1000).toISOString(),
      stoppedAt: null,
      students: [],
    } satisfies AccessCode);
    return { ok: true, code };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Stops a code at once. Deputy wardens can stop only the ones they created. */
export async function stopAccessCode(code: string): Promise<ActionResult> {
  const user = await requireRole(["admin", "head_warden", "deputy_warden"]);
  try {
    const ref = accessCodeRef(z.string().min(1).parse(code));
    const existing = (await ref.get()).data() as AccessCode | undefined;
    if (!existing || (!coversAllBlocks(user) && existing.createdBy !== user.uid)) {
      throw new Error("You can only stop codes that you created.");
    }
    if (!existing.stoppedAt) await ref.update({ stoppedAt: new Date().toISOString() });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

const limitsSchema = z
  .object({
    startMinutes: wholeNumber("the usual time in minutes"),
    startStudents: wholeNumber("the usual number of students"),
    deputyMaxHours: wholeNumber("the longest time for deputy wardens"),
    deputyMaxStudents: wholeNumber("the most students for deputy wardens"),
    adminMaxDays: wholeNumber("the longest time for admins").max(365, "Use 365 days or fewer."),
  })
  .refine((l) => l.deputyMaxHours <= l.adminMaxDays * 24, {
    message: "Deputy wardens can't have a longer time than admins.",
  })
  .refine((l) => l.startMinutes <= l.deputyMaxHours * 60, {
    message: "The usual time is longer than deputy wardens are allowed.",
  })
  .refine((l) => l.startStudents <= l.deputyMaxStudents, {
    message: "The usual number of students is more than deputy wardens are allowed.",
  });

/** Changes the limits for new codes. Codes that already exist keep theirs. */
export async function updateCodeLimits(input: AccessCodeLimits): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await adminDb.collection("config").doc("accessCodes").set(limitsSchema.parse(input));
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
