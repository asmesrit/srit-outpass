"use server";

import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { sendPushToUsers } from "@/lib/notifications";
import { assertTransition } from "@/lib/outpass/stateMachine";
import { reserveNextPassCode } from "@/lib/outpass/sequence";
import { PRINTABLE_STATUSES } from "@/lib/outpass/printStatuses";
import { REASON_REQUIRED_STATUSES } from "@/lib/outpass/cancellationStatuses";
import { getTutorUidsForClass } from "@/lib/tutor/routing";
import { findUnresolvedLateReturn, isUnresolvedLateReturn } from "@/lib/outpass/lateness";
import type {
  AcademicYear,
  Outpass,
  OutpassStatus,
  StudentSnapshot,
} from "@/lib/types";

const createOutpassSchema = z
  .object({
    reason: z.string().trim().min(1, "Please provide a reason for leaving"),
    leavingDateTime: z.string().refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Leaving date/time is invalid",
    }),
    enteringDateTimeExpected: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Expected return date/time is invalid",
      }),
  })
  .refine(
    (data) =>
      Date.parse(data.enteringDateTimeExpected) >
      Date.parse(data.leavingDateTime),
    {
      message: "Expected return must be after the leaving time",
      path: ["enteringDateTimeExpected"],
    }
  );

export type CreateOutpassInput = z.infer<typeof createOutpassSchema>;

export type CreateOutpassResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export type ActionResult = { ok: true } | { ok: false; error: string };

function toActionResult(err: unknown): { ok: false; error: string } {
  if (err instanceof z.ZodError) {
    return { ok: false, error: err.issues[0]?.message ?? "Invalid input." };
  }
  return {
    ok: false,
    error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
  };
}

/**
 * Creates a new outpass request for the currently signed-in student.
 * Re-validates everything server-side (role, signature, input shape) since
 * this Server Action must never trust the client. Returns a result object
 * instead of throwing — Next.js redacts thrown Server Action error
 * messages in production, which would otherwise turn a validation failure
 * into an opaque "Minified React error" crash instead of a friendly
 * message. `requireRole()` stays outside the try/catch so its
 * redirect-to-/login is never swallowed.
 */
export async function createOutpass(
  input: CreateOutpassInput
): Promise<CreateOutpassResult> {
  const user = await requireRole(["student"]);
  try {
    if (!user.signatureUrl) {
      throw new Error("Please set up your signature before submitting a request.");
    }

    const unresolvedLate = await findUnresolvedLateReturn(user.uid);
    if (unresolvedLate) {
      throw new Error(
        `You returned late on pass ${unresolvedLate.passCode} without explaining why. Please add a reason on that pass before requesting a new one.`
      );
    }

    const parsed = createOutpassSchema.parse(input);

    if (
      !user.hostelId ||
      !user.registerNumber ||
      !user.className ||
      !user.year ||
      !user.roomNo ||
      !user.floor ||
      !user.parentPhone
    ) {
      throw new Error("Your student profile is incomplete. Please contact your warden.");
    }

    const hostelSnap = await adminDb
    .collection("hostels")
    .doc(user.hostelId)
    .get();
  const hostelName = (hostelSnap.data()?.name as string | undefined) ?? "";

  const passCode = await reserveNextPassCode();
  const now = new Date().toISOString();

  const studentSnapshot: StudentSnapshot = {
    name: user.name,
    registerNumber: user.registerNumber,
    className: user.className,
    year: user.year as AcademicYear,
    hostelName,
    roomNo: user.roomNo,
    floor: user.floor,
    parentPhone: user.parentPhone,
    signatureUrl: user.signatureUrl,
  };

  const newOutpass: Omit<Outpass, "id"> = {
    passCode,
    studentId: user.uid,
    studentSnapshot,
    reason: parsed.reason,
    leavingDateTime: parsed.leavingDateTime,
    enteringDateTimeExpected: parsed.enteringDateTimeExpected,
    enteringDateTimeActual: null,
    status: "PENDING_SLOT",
    phase: 1,
    slotAllottedBy: null,
    slotAllottedAt: null,
    verification: {
      mode: "manual_call",
      verifiedBy: null,
      verifiedAt: null,
      parentResponse: null,
    },
    tutorApproval: null,
    deputyWardenApproval: null,
    chiefWardenApproval: null,
    gateExitScan: null,
    gateEntryScan: null,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await adminDb.collection("outpasses").add(newOutpass);

  // Notify every warden assigned to this hostel/year (any level — whoever
  // allots slots) that a new request is waiting on them.
  try {
    const assignmentsSnap = await adminDb
      .collection("wardenAssignments")
      .where("hostelId", "==", user.hostelId)
      .get();

    const uids = new Set<string>();
    assignmentsSnap.forEach((doc) => {
      const data = doc.data();
      const assignmentYear = data.year as AcademicYear | "all" | undefined;
      if (assignmentYear === "all" || assignmentYear === user.year) {
        if (typeof data.wardenUid === "string") uids.add(data.wardenUid);
      }
    });

    if (uids.size > 0) {
      await sendPushToUsers([...uids], {
        title: "New outpass request",
        body: `${user.name} requested an outpass`,
        data: { url: "/warden/dashboard" },
      });
    }
  } catch (err) {
    // Notification failures must never block the request from being created.
    console.error("createOutpass: failed to notify wardens", err);
  }

  // Tutor approval doesn't wait on slot allotment or parent verification
  // (see stateMachine.ts), so the tutor can act the moment this is
  // submitted — notify them right away rather than only once the parent
  // track completes. Tutor is whoever is assigned to this student's class
  // (see src/lib/tutor/routing.ts), not a field on the student's own
  // profile.
  try {
    const tutorUids = await getTutorUidsForClass(user.className!, user.year as AcademicYear);
    if (tutorUids.length > 0) {
      await sendPushToUsers(tutorUids, {
        title: "New outpass request",
        body: `${user.name} is awaiting your approval`,
        data: { url: "/tutor/queue" },
      });
    }
  } catch (err) {
    console.error("createOutpass: failed to notify tutor", err);
  }

  return { ok: true, id: docRef.id };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Cancels an outpass request belonging to the currently signed-in student.
 * Relies on assertTransition() to reject cancellation of passes that are
 * already in a terminal state — callers should surface that error message.
 * `reason` is required once the current status is in
 * REASON_REQUIRED_STATUSES (see above) — validated here, not just in the
 * UI, since this is a Server Action and must never trust the client alone.
 */
export async function cancelOutpass(outpassId: string, reason?: string): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
  const ref = adminDb.collection("outpasses").doc(outpassId);
  const snap = await ref.get();

  if (!snap.exists) {
    throw new Error("Outpass not found.");
  }

  const data = snap.data() as Outpass;

  if (data.studentId !== user.uid) {
    throw new Error("You are not allowed to cancel this outpass.");
  }

  const currentStatus = data.status as OutpassStatus;
  assertTransition(currentStatus, "CANCELLED");

  const trimmedReason = reason?.trim();
  if (REASON_REQUIRED_STATUSES.includes(currentStatus) && !trimmedReason) {
    throw new Error("Please let us know why you're cancelling — everyone has already approved this.");
  }

  const now = new Date().toISOString();
  await ref.update({
    status: "CANCELLED" satisfies OutpassStatus,
    // A pass can be cancelled after it's already been sent to the print
    // shop (PASS_ISSUED/OUT are both cancellable) — clear any pending/
    // in-flight print request so it doesn't linger in the print shop's
    // queue, or get marked "printed" (with a false notification to the
    // student) for a pass that no longer exists.
    printRequest: FieldValue.delete(),
    ...(trimmedReason ? { cancellationReason: trimmedReason, cancelledAt: now, cancelledBy: user.uid } : {}),
    updatedAt: now,
  });
  return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Explains a late return, clearing the block that otherwise prevents the
 * student from creating a new outpass (see isUnresolvedLateReturn /
 * createOutpass above).
 */
export async function submitLateReturnReason(
  outpassId: string,
  reason: string
): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
    const trimmed = reason.trim();
    if (!trimmed) {
      throw new Error("Please explain why you returned late.");
    }

    const ref = adminDb.collection("outpasses").doc(outpassId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new Error("Outpass not found.");
    }

    const outpass = { id: snap.id, ...snap.data() } as Outpass;
    if (outpass.studentId !== user.uid) {
      throw new Error("You are not allowed to update this outpass.");
    }
    if (!isUnresolvedLateReturn(outpass)) {
      throw new Error("This pass doesn't have an unresolved late return.");
    }

    await ref.update({
      lateReturnReason: trimmed,
      lateReturnReasonSubmittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/**
 * Sends an issued pass to the print shop. Notifies every active print_shop
 * account — whoever picks it up first prints it and marks it done (see
 * markPrinted in src/lib/outpass/printShopActions.ts).
 */
export async function requestPrint(outpassId: string): Promise<ActionResult> {
  const user = await requireRole(["student"]);
  try {
    const ref = adminDb.collection("outpasses").doc(outpassId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new Error("Outpass not found.");
    }

    const outpass = { id: snap.id, ...snap.data() } as Outpass;

    if (outpass.studentId !== user.uid) {
      throw new Error("You are not allowed to send this outpass to print.");
    }

    if (!PRINTABLE_STATUSES.includes(outpass.status)) {
      throw new Error("This pass isn't ready to be sent for printing yet.");
    }

    if (outpass.printRequest) {
      throw new Error("This pass has already been sent to the print shop.");
    }

    const now = new Date().toISOString();
    await ref.update({
      printRequest: {
        status: "requested",
        requestedAt: now,
        printedAt: null,
        printedBy: null,
      },
      updatedAt: now,
    });

    try {
      const printShopSnap = await adminDb
        .collection("users")
        .where("roles", "array-contains", "print_shop")
        .where("active", "==", true)
        .get();
      const printShopUids = printShopSnap.docs.map((doc) => doc.id);
      if (printShopUids.length > 0) {
        await sendPushToUsers(printShopUids, {
          title: "New print request",
          body: `${outpass.studentSnapshot.name} (${outpass.passCode}) needs printing`,
          data: { url: "/print-shop/queue" },
        });
      }
    } catch (err) {
      console.error("requestPrint: failed to notify print shop", err);
    }

    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
