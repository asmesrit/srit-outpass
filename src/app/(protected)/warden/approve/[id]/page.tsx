import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/formatDate";
import { isWardenResponsibleFor } from "@/lib/warden/routing";
import type { AcademicYear, Outpass, UserProfile } from "@/lib/types";
import { ApproveAction } from "./ApproveAction";

function ApprovalRow({
  label,
  approval,
}: {
  label: string;
  approval: Outpass["tutorApproval"];
}) {
  if (!approval) {
    return (
      <div className="flex items-center justify-between rounded-md bg-surface p-3">
        <span className="text-sm text-text-secondary">{label}</span>
        <span className="text-xs text-text-secondary">Pending</span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between rounded-md bg-surface p-3">
      <div>
        <span className="text-sm font-medium text-text-primary">{label}</span>
        <p className="text-xs text-text-secondary">
          {approval.decision === "approved" ? "Approved" : "Rejected"} ·{" "}
          {formatDateTime(approval.at)}
        </p>
      </div>
      {approval.signatureUrl && (
        <Image
          src={approval.signatureUrl}
          alt={`${label} signature`}
          width={120}
          height={48}
          className="h-12 w-auto rounded border border-surface-border bg-white object-contain"
          unoptimized
        />
      )}
    </div>
  );
}

export default async function WardenApprovePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole(["deputy_warden", "chief_warden"]);
  const { id } = await params;

  const snap = await adminDb.collection("outpasses").doc(id).get();
  if (!snap.exists) notFound();
  const outpass = { id: snap.id, ...snap.data() } as Outpass;

  // A person can hold both warden levels, possibly for DIFFERENT
  // hostels/years (e.g. chief warden for Hostel A, deputy warden for
  // Hostel B) — so it's not enough to check the role and status alone;
  // also confirm this specific warden is actually responsible for THIS
  // student's hostel/year at the matching level, same as the server
  // actions do, so the button never appears active for something that
  // would then fail on click.
  const studentSnap = await adminDb.collection("users").doc(outpass.studentId).get();
  const student = studentSnap.data() as UserProfile | undefined;
  const hostelId = student?.hostelId;
  const year = (student?.year ?? outpass.studentSnapshot.year) as AcademicYear;
  const place = hostelId ? { hostelId, year, floor: outpass.studentSnapshot.floor } : null;

  const canActAsDeputy =
    user.roles.includes("deputy_warden") &&
    (outpass.status === "PARENT_VERIFIED" || outpass.status === "TUTOR_APPROVED") &&
    !!place &&
    (await isWardenResponsibleFor(user.uid, place, "deputy_warden"));
  const canActAsChief =
    user.roles.includes("chief_warden") &&
    outpass.status === "DEPUTY_WARDEN_APPROVED" &&
    !!place &&
    (await isWardenResponsibleFor(user.uid, place, "chief_warden"));
  const canAct = canActAsDeputy || canActAsChief;
  const actingRole: "deputy_warden" | "chief_warden" = canActAsChief
    ? "chief_warden"
    : "deputy_warden";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary">Review &amp; Approve</h1>
        <StatusBadge status={outpass.status} />
      </div>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Student
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-text-secondary">Name</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.name}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Register Number</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.registerNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Class</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.className}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Hostel / Room</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.hostelName} · Room {outpass.studentSnapshot.roomNo}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Reason</dt>
            <dd className="text-sm font-medium text-text-primary">{outpass.reason}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Leaving</dt>
            <dd className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.leavingDateTime)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Approval Chain
        </h2>
        <div className="mt-3 space-y-2">
          <ApprovalRow label="Tutor" approval={outpass.tutorApproval} />
          <ApprovalRow label="Deputy Warden" approval={outpass.deputyWardenApproval} />
          <ApprovalRow label="Chief Warden" approval={outpass.chiefWardenApproval} />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Your Signature
        </h2>
        {user.signatureUrl ? (
          <div className="mt-3 flex items-center gap-3">
            <p className="text-sm text-text-secondary">You are signing as:</p>
            <Image
              src={user.signatureUrl}
              alt="Your signature"
              width={140}
              height={56}
              className="h-14 w-auto rounded border border-surface-border bg-white object-contain"
              unoptimized
            />
          </div>
        ) : (
          <p className="mt-3 text-sm text-danger">
            You have no signature on file.{" "}
            <Link href="/account/signature" className="font-semibold underline">
              Set up your signature
            </Link>{" "}
            before you can approve.
          </p>
        )}

        {canAct ? (
          <ApproveAction outpassId={outpass.id} role={actingRole} disabled={!user.signatureUrl} />
        ) : (
          <p className="mt-4 text-sm text-text-secondary">
            This outpass is not currently awaiting your approval (status: {outpass.status}).
          </p>
        )}
      </section>
    </div>
  );
}
