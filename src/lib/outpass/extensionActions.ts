"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { sendPushToUser, sendPushToUsers } from "@/lib/notifications";
import { getWardenUidsFor, isWardenResponsibleFor } from "@/lib/warden/routing";
import { EXTENSION_CUTOFF_HOURS, extensionRequestDeadline } from "@/lib/outpass/extension";
import type { AcademicYear, ExtensionRequest, Outpass, UserProfile } from "@/lib/types";

// Lets a student push back an already-issued pass's return time (e.g. an
// exam got postponed) without cancelling and re-applying. Deputy-warden-
// approved only — the chief warden is notified either way but never acts.
// Same {ok,error} result pattern and same re-fetch-and-revalidate-
// server-side approach as wardenActions.ts/studentActions.ts.

export type ActionResult = { ok: true } | { ok: false; error: string };

function toActionResult(err: unknown): ActionResult {
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

async function getOutpassOrThrow(outpassId: string): Promise<Outpass> {
  const ref = adminDb.collection("outpasses").doc(outpassId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new Error("Outpass not found.");
  }
  return { id: snap.id, ...snap.data() } as Outpass;
}

async function getStudentProfile(studentId: string): Promise<UserProfile> {
  const snap = await adminDb.collection("users").doc(studentId).get();
  if (!snap.exists) {
    throw new Error("Student profile not found.");
  }
  return snap.data() as UserProfile;
}

export async function requestExtension(
  outpassId: string,
  newEnteringDateTimeExpected: string,
  reason: string
): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    if (outpass.studentId !== user.uid) {
      throw new Error("You are not allowed to update this outpass.");
    }
    if (outpass.status !== "PASS_ISSUED" && outpass.status !== "OUT") {
      throw new Error("You can only request an extension on an already-issued pass.");
    }
    if (outpass.extensionRequest?.status === "pending") {
      throw new Error("You already have a pending extension request.");
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      throw new Error("Please explain why you need more time.");
    }

    if (Number.isNaN(Date.parse(newEnteringDateTimeExpected))) {
      throw new Error("The new return time is invalid.");
    }
    if (
      Date.parse(newEnteringDateTimeExpected) <= Date.parse(outpass.enteringDateTimeExpected)
    ) {
      throw new Error("The new return time must be later than your current expected return time.");
    }

    if (new Date() > extensionRequestDeadline(outpass)) {
      throw new Error(
        `Extension requests must be made at least ${EXTENSION_CUTOFF_HOURS} hours before your current expected return time.`
      );
    }

    const student = await getStudentProfile(outpass.studentId);
    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this request.");
    }

    const now = new Date().toISOString();
    const extensionRequest: ExtensionRequest = {
      requestedAt: now,
      newEnteringDateTimeExpected,
      reason: trimmedReason,
      status: "pending",
    };

    await adminDb.collection("outpasses").doc(outpassId).update({
      extensionRequest,
      updatedAt: now,
    });

    const deputyWardenUids = await getWardenUidsFor(hostelId, year, "deputy_warden");
    if (deputyWardenUids.length > 0) {
      await sendPushToUsers(deputyWardenUids, {
        title: "Extension requested",
        body: `${outpass.studentSnapshot.name} (${outpass.passCode}) requested more time.`,
        data: { url: "/warden/dashboard" },
      });
    }
    const chiefWardenUids = await getWardenUidsFor(hostelId, year, "chief_warden");
    if (chiefWardenUids.length > 0) {
      await sendPushToUsers(chiefWardenUids, {
        title: "Extension requested (FYI)",
        body: `${outpass.studentSnapshot.name} (${outpass.passCode}) requested more time — deputy warden will decide.`,
        data: { url: `/admin/passes/${outpassId}` },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

export async function decideExtension(
  outpassId: string,
  decision: "approved" | "declined"
): Promise<ActionResult> {
  const user = await requireRole(["deputy_warden", "admin"]);
  try {
    const outpass = await getOutpassOrThrow(outpassId);
    if (outpass.extensionRequest?.status !== "pending") {
      throw new Error("There is no pending extension request on this pass.");
    }

    const student = await getStudentProfile(outpass.studentId);
    const hostelId = student.hostelId;
    const year = (student.year ?? outpass.studentSnapshot.year) as AcademicYear;
    if (!hostelId) {
      throw new Error("Student has no assigned hostel; cannot route this request.");
    }

    const responsible =
      user.roles.includes("admin") ||
      (await isWardenResponsibleFor(user.uid, hostelId, year, "deputy_warden"));
    if (!responsible) {
      throw new Error("You are not assigned to this student's hostel/year.");
    }

    const now = new Date().toISOString();
    const newEnteringDateTimeExpected = outpass.extensionRequest.newEnteringDateTimeExpected;

    await adminDb
      .collection("outpasses")
      .doc(outpassId)
      .update({
        extensionRequest: {
          ...outpass.extensionRequest,
          status: decision,
          decidedBy: user.uid,
          decidedAt: now,
        },
        ...(decision === "approved" ? { enteringDateTimeExpected: newEnteringDateTimeExpected } : {}),
        updatedAt: now,
      });

    await sendPushToUser(outpass.studentId, {
      title: decision === "approved" ? "Extension approved" : "Extension declined",
      body:
        decision === "approved"
          ? `Your new expected return time is ${newEnteringDateTimeExpected}.`
          : "Your extension request was declined.",
      data: { url: `/student/pass/${outpassId}` },
    });

    const chiefWardenUids = await getWardenUidsFor(hostelId, year, "chief_warden");
    if (chiefWardenUids.length > 0) {
      await sendPushToUsers(chiefWardenUids, {
        title: `Extension ${decision}`,
        body: `${outpass.studentSnapshot.name}'s (${outpass.passCode}) extension request was ${decision} by the deputy warden.`,
        data: { url: `/admin/passes/${outpassId}` },
      });
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
