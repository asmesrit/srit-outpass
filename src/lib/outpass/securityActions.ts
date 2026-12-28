"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { findOutpassByCode } from "@/lib/outpass/findPass";
import { isUnresolvedLateReturn } from "@/lib/outpass/lateness";
import { assertTransition } from "@/lib/outpass/stateMachine";
import { getTutorUidsForClass } from "@/lib/tutor/routing";
import type { AcademicYear, GateScan, OutpassStatus } from "@/lib/types";

type GateDirection = "exit" | "entry";

/**
 * Friendlier error text for the common invalid-transition cases a gate
 * guard will actually hit, keyed by the outpass's CURRENT status.
 */
function friendlyGateError(currentStatus: OutpassStatus, direction: GateDirection): string {
  if (direction === "exit") {
    switch (currentStatus) {
      case "OUT":
      case "OVERDUE":
        return "This pass is already marked as out.";
      case "RETURNED":
      case "CLOSED_COMPLETED":
        return "This pass has already been completed.";
      case "CANCELLED":
        return "This pass was cancelled and cannot be used.";
      case "PASS_ISSUED":
        return "This pass is not ready to be marked as leaving.";
      default:
        return "This pass has not been fully approved yet and cannot be used to exit.";
    }
  }

  switch (currentStatus) {
    case "RETURNED":
    case "CLOSED_COMPLETED":
      return "This pass is already marked as returned.";
    case "CANCELLED":
      return "This pass was cancelled and cannot be used.";
    case "PASS_ISSUED":
      return "This student has not exited yet — record an exit first.";
    default:
      return "This pass is not ready to be marked as returning.";
  }
}

export type RecordGateScanResult =
  | { ok: true; studentName: string; message: string }
  | { ok: false; error: string };

/**
 * Records a gate exit or entry scan for an outpass, identified by either its
 * raw Firestore doc id or its human-facing passCode (security staff will
 * always type the passCode printed on the paper/PDF copy). Returns a result
 * object instead of throwing — Next.js redacts thrown Server Action error
 * messages in production, which would otherwise turn something as routine
 * as "wrong pass code" into an opaque crash instead of the gate desk's
 * inline error banner. `requireRole()` stays outside the try/catch so its
 * redirect-to-/login is never swallowed.
 */
export async function recordGateScan(
  passCodeOrId: string,
  direction: GateDirection
): Promise<RecordGateScanResult> {
  const user = await requireRole(["security", "admin"]);
  try {
  const trimmed = passCodeOrId.trim();
  if (!trimmed) {
    throw new Error("Please enter a pass code");
  }

  const outpass = await findOutpassByCode(trimmed);
  const { id } = outpass;

  const targetStatus: OutpassStatus = direction === "exit" ? "OUT" : "RETURNED";

  if (!assertTransitionSafe(outpass.status, targetStatus)) {
    throw new Error(friendlyGateError(outpass.status, direction));
  }

  // Nobody leaves before the time they asked for. Coming back has no such rule.
  if (direction === "exit" && Date.now() < Date.parse(outpass.leavingDateTime)) {
    throw new Error(
      `Too early. ${outpass.studentSnapshot.name} can leave from ${formatDateTime(outpass.leavingDateTime)}.`
    );
  }

  const now = new Date().toISOString();
  const scan: GateScan = {
    scannedBy: user.uid,
    scannedAt: now,
    hostelGateId: "main",
  };

  const ref = adminDb.collection("outpasses").doc(id);

  if (direction === "exit") {
    await ref.update({
      status: targetStatus,
      gateExitScan: scan,
      updatedAt: now,
    });
  } else {
    // An on-time return finishes the pass here. A late one stays RETURNED
    // until the student explains it (submitLateReturnReason closes it).
    const isLate = isUnresolvedLateReturn({
      ...outpass,
      status: "RETURNED",
      enteringDateTimeActual: now,
    });
    await ref.update({
      status: (isLate ? "RETURNED" : "CLOSED_COMPLETED") satisfies OutpassStatus,
      gateEntryScan: scan,
      enteringDateTimeActual: now,
      updatedAt: now,
    });
  }

  // Notify the student and, if findable, their tutor. Notification failures
  // must never block the gate scan itself.
  try {
    await notifyUser(outpass.studentId, {
      title: direction === "exit" ? "Exit recorded" : "Return recorded",
      body:
        direction === "exit"
          ? `Your exit was recorded at the gate (${outpass.passCode}).`
          : `Your return was recorded at the gate (${outpass.passCode}).`,
      data: { url: `/student/pass/${id}` },
    });

    // The tutor only follows students on leave.
    if (outpass.isLeave) {
      const studentSnap = await adminDb
        .collection("users")
        .doc(outpass.studentId)
        .get();
      const studentData = studentSnap.data();
      const className = studentData?.className as string | undefined;
      const year = (studentData?.year ?? outpass.studentSnapshot.year) as AcademicYear;
      const tutorUids = className ? await getTutorUidsForClass(className, year) : [];
      if (tutorUids.length > 0) {
        await notifyUsers(tutorUids, {
          title: direction === "exit" ? "Student exited" : "Student returned",
          body: `${outpass.studentSnapshot.name} (${outpass.passCode}) ${
            direction === "exit" ? "has left the hostel" : "has returned to the hostel"
          }.`,
          data: { url: `/staff/pass/${id}` },
        });
      }
    }
  } catch (err) {
    console.error("recordGateScan: failed to send notifications", err);
  }

  return {
    ok: true,
    studentName: outpass.studentSnapshot.name,
    message: direction === "exit" ? "Exit recorded" : "Return recorded",
  };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
    };
  }
}

function assertTransitionSafe(from: OutpassStatus, to: OutpassStatus): boolean {
  try {
    assertTransition(from, to);
    return true;
  } catch {
    return false;
  }
}
