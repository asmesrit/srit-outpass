"use server";

import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime, isPastTime } from "@/lib/formatDate";
import { notifyUsers } from "@/lib/notifications";
import { coversAllBlocks } from "@/lib/roles";
import { getAssignedLevels, markAssignmentsChanged } from "@/lib/warden/routing";
import type { UserProfile, WardenLeave } from "@/lib/types";

// A warden going away hands their work to a substitute for a set time. The
// admin or the Chief Warden can do it for them, e.g. in an emergency.

const time = (what: string) =>
  z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: `Choose ${what}.` })
    .transform((v) => new Date(v).toISOString());

const leaveSchema = z
  .object({
    wardenUid: z.string().min(1, "Choose the warden who is going away."),
    substituteUid: z.string().min(1, "Choose a substitute."),
    startsAt: time("when the leave starts"),
    endsAt: time("when the leave ends"),
  })
  .refine((l) => !isPastTime(l.startsAt), {
    message: "The start time has already gone. Choose a time from now onwards.",
  })
  .refine((l) => l.endsAt > l.startsAt, { message: "The end must be after the start." })
  .refine((l) => l.wardenUid !== l.substituteUid, { message: "Choose someone else as substitute." });

export type WardenLeaveInput = z.input<typeof leaveSchema>;

export async function createWardenLeave(input: WardenLeaveInput): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
  try {
    const leave = leaveSchema.parse(input);
    if (leave.wardenUid !== user.uid && !coversAllBlocks(user)) {
      throw new Error("You can only choose a substitute for yourself.");
    }

    const levels = (await getAssignedLevels()).get(leave.wardenUid);
    if (!levels) throw new Error("This warden has no block or floor assigned, so there is no work to hand over.");

    const users = adminDb.collection("users");
    const { warden, substitute } = await adminDb.runTransaction(async (tx) => {
      const [wardenDoc, substituteDoc, others] = await Promise.all([
        tx.get(users.doc(leave.wardenUid)),
        tx.get(users.doc(leave.substituteUid)),
        tx.get(adminDb.collection("wardenLeaves").where("endsAt", ">=", new Date().toISOString())),
      ]);
      const warden = wardenDoc.data() as UserProfile | undefined;
      const substitute = substituteDoc.data() as UserProfile | undefined;
      if (!warden || !substitute || substitute.active === false) {
        throw new Error("That person's account isn't active. Choose someone else.");
      }
      if (![...levels].every((level) => substitute.roles.includes(level))) {
        throw new Error(`${substitute.name} doesn't have the same warden role.`);
      }
      const overlapping = others.docs
        .map((doc) => doc.data() as WardenLeave)
        .filter((l) => l.startsAt < leave.endsAt && leave.startsAt < l.endsAt);
      if (overlapping.some((l) => l.wardenUid === leave.wardenUid)) {
        throw new Error("There is already a substitute during that time. End that one first.");
      }
      // Also rules out two wardens standing in for each other.
      if (overlapping.some((l) => l.wardenUid === leave.substituteUid)) {
        throw new Error(`${substitute.name} is away during that time too. Choose someone else.`);
      }

      tx.set(adminDb.collection("wardenLeaves").doc(), {
        ...leave,
        wardenName: warden.name,
        substituteName: substitute.name,
        createdAt: new Date().toISOString(),
        createdBy: user.uid,
      } satisfies Omit<WardenLeave, "id">);
      markAssignmentsChanged(tx);
      return { warden, substitute };
    });

    const when = `from ${formatDateTime(leave.startsAt)} to ${formatDateTime(leave.endsAt)}`;
    await notifyUsers([leave.substituteUid], {
      title: "You are a substitute warden",
      body: `You will handle ${warden.name}'s students ${when}.`,
      data: { url: "/warden/dashboard" },
    });
    if (leave.wardenUid !== user.uid) {
      await notifyUsers([leave.wardenUid], {
        title: "A substitute was chosen for you",
        body: `${user.name} chose ${substitute.name} to handle your students ${when}.`,
        data: { url: "/staff/substitute" },
      });
    }
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** Ends a leave now, or cancels one that hasn't started. */
export async function endWardenLeave(id: string): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
  try {
    const ref = adminDb.collection("wardenLeaves").doc(z.string().min(1).parse(id));
    const leave = await adminDb.runTransaction(async (tx) => {
      const leave = (await tx.get(ref)).data() as WardenLeave | undefined;
      const now = new Date().toISOString();
      if (!leave || leave.endsAt <= now) throw new Error("This leave is already over.");
      if (leave.wardenUid !== user.uid && !coversAllBlocks(user)) {
        throw new Error("Only the warden, the Chief Warden or the admin can end this.");
      }
      if (leave.startsAt > now) tx.delete(ref);
      else tx.update(ref, { endsAt: now });
      markAssignmentsChanged(tx);
      return leave;
    });
    await notifyUsers([leave.substituteUid], {
      title: "Substitute duty ended",
      body: `${leave.wardenName} is handling their own students again.`,
      data: { url: "/warden/dashboard" },
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
