"use server";

import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { findOutpassByCode } from "@/lib/outpass/securityActions";
import { isTutorResponsibleFor } from "@/lib/tutor/routing";
import { isWardenResponsibleFor } from "@/lib/warden/routing";
import type { AcademicYear, Outpass, UserProfile } from "@/lib/types";

export type LocateOutpassResult =
  | { ok: true; redirectUrl: string; message: string }
  | { ok: false; error: string };

const TUTOR_ACTIONABLE_STATUSES: Outpass["status"][] = [
  "PENDING_SLOT",
  "SLOT_ALLOTTED",
  "PARENT_VERIFIED",
];

/**
 * Resolves what a scanning tutor/warden/admin should do next for a scanned
 * pass (by passCode or doc id), as an alternative to browsing their
 * dashboard/queue — "scan the QR and update it" rather than hunt for the
 * matching card. Never performs the action itself; only points the caller
 * at the existing page that does (/warden/slots, /warden/verify/[id],
 * /tutor/queue, /warden/approve/[id]), re-using the same authorization
 * checks those pages' own actions already enforce.
 */
export async function locateOutpassForStaff(
  passCodeOrId: string
): Promise<LocateOutpassResult> {
  const user = await requireRole(["tutor", "deputy_warden", "chief_warden", "admin"]);
  try {
    const trimmed = passCodeOrId.trim();
    if (!trimmed) throw new Error("No code scanned.");

    const { id, data: outpass } = await findOutpassByCode(trimmed);

    if (["CLOSED_DECLINED", "CLOSED_REJECTED", "CANCELLED", "CLOSED_COMPLETED"].includes(
      outpass.status
    )) {
      throw new Error(`This pass is already closed (${outpass.status}).`);
    }

    const isAdmin = user.roles.includes("admin");
    if (isAdmin) {
      return {
        ok: true,
        redirectUrl: `/admin/passes/${id}`,
        message: `Opening ${outpass.studentSnapshot.name}'s pass.`,
      };
    }

    const studentSnap = await adminDb.collection("users").doc(outpass.studentId).get();
    const student = studentSnap.data() as UserProfile | undefined;
    const className = student?.className ?? outpass.studentSnapshot.className;
    const year = (student?.year ?? outpass.studentSnapshot.year) as AcademicYear;
    const hostelId = student?.hostelId;

    // Tutor approval is independent of the parent/warden track, so a tutor
    // who hasn't decided yet can act regardless of status (see
    // stateMachine.ts) — check this first.
    if (
      user.roles.includes("tutor") &&
      !outpass.tutorApproval &&
      TUTOR_ACTIONABLE_STATUSES.includes(outpass.status) &&
      (await isTutorResponsibleFor(user.uid, className, year))
    ) {
      return {
        ok: true,
        redirectUrl: `/tutor/queue?highlight=${id}`,
        message: `Opening ${outpass.studentSnapshot.name}'s request in your queue.`,
      };
    }

    const isWarden = user.roles.includes("deputy_warden") || user.roles.includes("chief_warden");
    if (isWarden && hostelId) {
      const place = { hostelId, year, floor: outpass.studentSnapshot.floor };
      const responsibleDeputy =
        user.roles.includes("deputy_warden") &&
        (await isWardenResponsibleFor(user.uid, place, "deputy_warden"));
      const responsibleChief =
        user.roles.includes("chief_warden") &&
        (await isWardenResponsibleFor(user.uid, place, "chief_warden"));

      if ((responsibleDeputy || responsibleChief) && outpass.status === "PENDING_SLOT") {
        return {
          ok: true,
          redirectUrl: `/warden/slots?highlight=${id}`,
          message: `Opening ${outpass.studentSnapshot.name}'s request — allot their slot.`,
        };
      }
      if ((responsibleDeputy || responsibleChief) && outpass.status === "SLOT_ALLOTTED") {
        return {
          ok: true,
          redirectUrl: `/warden/verify/${id}`,
          message: `Opening ${outpass.studentSnapshot.name}'s parent-verification call.`,
        };
      }
      if (
        responsibleDeputy &&
        (outpass.status === "PARENT_VERIFIED" || outpass.status === "TUTOR_APPROVED")
      ) {
        return {
          ok: true,
          redirectUrl: `/warden/approve/${id}`,
          message: `Opening ${outpass.studentSnapshot.name}'s pass for your approval.`,
        };
      }
      if (responsibleChief && outpass.status === "DEPUTY_WARDEN_APPROVED") {
        return {
          ok: true,
          redirectUrl: `/warden/approve/${id}`,
          message: `Opening ${outpass.studentSnapshot.name}'s pass for your approval.`,
        };
      }
    }

    throw new Error(
      `This pass isn't awaiting your action right now (status: ${outpass.status}).`
    );
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Something went wrong. Please try again.",
    };
  }
}
