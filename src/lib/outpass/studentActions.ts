"use server";

import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels, matchHostel } from "@/lib/hostels";
import { notifyUsers } from "@/lib/notifications";
import { getLeaveRoute } from "@/lib/academics";
import { daysBetween, leaveDatesProblem, leaveFormSchema } from "@/lib/outpass/leaveForm";
import { notifyWardensOfRequest } from "@/lib/outpass/notifyWardens";
import { assertTransition } from "@/lib/outpass/stateMachine";
import { saveStep } from "@/lib/outpass/saveStep";
import { reserveNextPassCode } from "@/lib/outpass/sequence";
import { PRINTABLE_STATUSES } from "@/lib/outpass/printStatuses";
import { REASON_REQUIRED_STATUSES } from "@/lib/outpass/cancellationStatuses";
import { isPastTime } from "@/lib/formatDate";
import { signatureForSigning } from "@/lib/signatures";
import { getTutorUidsForClass } from "@/lib/tutor/routing";
import { findUnresolvedLateReturn, isUnresolvedLateReturn } from "@/lib/outpass/lateness";
import type {
  AcademicYear,
  LeaveDefaults,
  Outpass,
  OutpassStatus,
  StudentSnapshot,
} from "@/lib/types";

const createOutpassSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Please provide a reason for leaving")
      .max(500, "Keep the reason under 500 letters"),
    isLeave: z.boolean({ error: "Choose whether this is an outpass or leave" }),
    // The leave form as it was typed. See ./leaveForm.ts.
    leaveForm: leaveFormSchema.nullable().default(null),
    // Stored in one format, because lists compare and sort these as text.
    leavingDateTime: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Leaving date/time is invalid",
        abort: true,
      })
      .refine((v) => !isPastTime(v), {
        message: "The leaving time has already gone. Choose a time from now onwards.",
      })
      .transform((v) => new Date(v).toISOString()),
    enteringDateTimeExpected: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Expected return date/time is invalid",
        abort: true,
      })
      .transform((v) => new Date(v).toISOString()),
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

export type CreateOutpassInput = z.input<typeof createOutpassSchema>;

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
    if (user.approval) {
      throw new Error("Your account must be approved before you can request an outpass.");
    }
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
    if (parsed.isLeave && !parsed.leaveForm) {
      throw new Error("Fill in the leave form to request leave.");
    }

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

    // Without a real hostel this request would reach no warden, so refuse it
    // with a clear message instead of leaving it stuck. A hand-typed name
    // from an older sign-up is accepted, and corrected on the profile, when
    // it matches exactly one hostel.
    const hostel = matchHostel(await listHostels(), user.hostelId);
    if (!hostel) {
      throw new Error(
        "Your hostel isn't set correctly on your profile. Please ask the admin to select your hostel, then try again."
      );
    }
    if (hostel.id !== user.hostelId) {
      await adminDb.collection("users").doc(user.uid).update({ hostelId: hostel.id });
    }

    const leave = parsed.isLeave && parsed.leaveForm ? parsed.leaveForm : null;
    const problem =
      leave && leaveDatesProblem(leave, parsed.leavingDateTime, parsed.enteringDateTimeExpected);
    if (problem) throw new Error(`${problem.message}.`);
    // Checked before a pass number is used up.
    const route = leave ? await getLeaveRoute(user.className, user.year) : null;
    const coordinator = route?.coordinators.find((c) => c.uid === leave?.acUid);
    if (leave && !coordinator) {
      throw new Error("Choose your Academic Coordinator from the list.");
    }

  const passCode = await reserveNextPassCode();
  const now = new Date().toISOString();

  const studentSnapshot: StudentSnapshot = {
    name: user.name,
    registerNumber: user.registerNumber,
    className: user.className,
    year: user.year as AcademicYear,
    hostelId: hostel.id,
    hostelName: hostel.name,
    roomNo: user.roomNo,
    floor: user.floor,
    parentPhone: user.parentPhone,
    signatureUrl: await signatureForSigning(user),
  };

  const newOutpass: Omit<Outpass, "id"> = {
    passCode,
    studentId: user.uid,
    studentSnapshot,
    reason: parsed.reason,
    isLeave: parsed.isLeave,
    ...(leave && route && coordinator
      ? {
          leaveForm: {
            ...leave,
            department: route.department,
            acName: coordinator.name,
            days: daysBetween(leave.fromDate, leave.toDate),
            studentPhone: user.phone,
          },
        }
      : {}),
    leavingDateTime: parsed.leavingDateTime,
    enteringDateTimeExpected: parsed.enteringDateTimeExpected,
    enteringDateTimeActual: null,
    status: leave ? "PENDING_TUTOR" : "PENDING_SLOT",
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

  const docRef = adminDb.collection("outpasses").doc();
  const batch = adminDb.batch();
  batch.create(docRef, newOutpass);
  if (leave) {
    // Filled in for them the next time.
    const { acUid, parentName, address, emergencyName, emergencyPhone } = leave;
    const { transportToCity, transportToDestination } = leave;
    batch.update(adminDb.collection("users").doc(user.uid), {
      leaveDefaults: {
        acUid,
        parentName,
        address,
        emergencyName,
        emergencyPhone,
        transportToCity,
        transportToDestination,
      } satisfies LeaveDefaults,
    });
  }
  await batch.commit();

  if (!leave) {
    await notifyWardensOfRequest(
      user.name,
      { hostelId: hostel.id, year: user.year as AcademicYear, floor: user.floor },
      false
    );
    return { ok: true, id: docRef.id };
  }

  // Leave goes to the class tutor first (see ./leave.ts).
  try {
    await notifyUsers(await getTutorUidsForClass(user.className, user.year as AcademicYear), {
      title: "New leave request",
      body: `${user.name} is waiting for your approval. Please call the parent first.`,
      data: { url: `/staff/pass/${docRef.id}` },
    });
  } catch (err) {
    // The request itself is already saved.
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
  if (currentStatus === "OUT" || currentStatus === "OVERDUE") {
    throw new Error("You have already left, so this pass can't be cancelled. Have it scanned when you return.");
  }
  assertTransition(currentStatus, "CANCELLED");

  const trimmedReason = reason?.trim();
  if (REASON_REQUIRED_STATUSES.includes(currentStatus) && !trimmedReason) {
    throw new Error("Please let us know why you're cancelling — everyone has already approved this.");
  }

  const now = new Date().toISOString();
  await saveStep({ ...data, id: snap.id }, {
    status: "CANCELLED" satisfies OutpassStatus,
    // A pass can be cancelled after it's already been sent to the print
    // shop (PASS_ISSUED is cancellable) — clear any pending/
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

    // The explanation was the only thing keeping this pass open.
    await ref.update({
      status: "CLOSED_COMPLETED" satisfies OutpassStatus,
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
        await notifyUsers(printShopUids, {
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
