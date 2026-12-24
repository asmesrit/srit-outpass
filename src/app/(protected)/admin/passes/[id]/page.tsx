import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import type { Outpass } from "@/lib/types";
import { SlotForm } from "@/app/(protected)/warden/slots/SlotForm";
import { VerifyActions } from "@/app/(protected)/warden/verify/[id]/VerifyActions";
import { TutorQueueCard } from "@/app/(protected)/tutor/queue/TutorQueueCard";
import { ApproveAction } from "@/app/(protected)/warden/approve/[id]/ApproveAction";
import { ExtensionDecisionActions } from "@/app/(protected)/warden/dashboard/ExtensionDecisionActions";
import { AdminOverrideButton } from "./AdminOverrideButton";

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
          width={110}
          height={44}
          className="h-11 w-auto rounded border border-surface-border bg-white object-contain"
          unoptimized
        />
      )}
    </div>
  );
}

export default async function AdminPassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole(["admin"]);
  const { id } = await params;

  const snap = await adminDb.collection("outpasses").doc(id).get();
  if (!snap.exists) notFound();
  const outpass = { id: snap.id, ...snap.data() } as Outpass;

  const canFastTrack =
    !isTerminalStatus(outpass.status) &&
    !["PASS_ISSUED", "OUT", "RETURNED", "CLOSED_COMPLETED", "OVERDUE"].includes(outpass.status);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <AutoRefresh passId={outpass.id} />
      <Link href="/admin/passes" className="text-sm text-text-secondary hover:text-text-primary">
        ← Back to all passes
      </Link>

      <div className="mt-3 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-text-primary">{outpass.passCode}</h1>
        <StatusBadge status={outpass.status} />
      </div>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Student
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-text-secondary">Name</dt>
            <dd className="text-sm font-medium text-text-primary">{outpass.studentSnapshot.name}</dd>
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
          <div className="sm:col-span-2">
            <dt className="text-xs text-text-secondary">Reason</dt>
            <dd className="text-sm font-medium text-text-primary">{outpass.reason}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Leaving</dt>
            <dd className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.leavingDateTime)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Expected Return</dt>
            <dd className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.enteringDateTimeExpected)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Approval Chain
        </h2>
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between rounded-md bg-surface p-3">
            <span className="text-sm text-text-secondary">Parent Verification</span>
            <span className="text-xs text-text-secondary">
              {outpass.verification?.parentResponse === "approved"
                ? `Verified · ${formatDateTime(outpass.verification.verifiedAt)}`
                : outpass.verification?.parentResponse === "declined"
                  ? "Declined"
                  : "Pending"}
            </span>
          </div>
          <ApprovalRow label="Tutor" approval={outpass.tutorApproval} />
          <ApprovalRow label="Deputy Warden" approval={outpass.deputyWardenApproval} />
          <ApprovalRow label="Chief Warden" approval={outpass.chiefWardenApproval} />
        </div>
      </section>

      {outpass.extensionRequest && (
        <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Extension Request
          </h2>
          <p className="mt-3 text-sm text-text-primary">
            Requested {formatDateTime(outpass.extensionRequest.requestedAt)} — new return:{" "}
            {formatDateTime(outpass.extensionRequest.newEnteringDateTimeExpected)}
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            &ldquo;{outpass.extensionRequest.reason}&rdquo;
          </p>
          {outpass.extensionRequest.status === "pending" ? (
            <ExtensionDecisionActions outpassId={outpass.id} />
          ) : (
            <p className="mt-2 text-xs font-medium text-text-secondary">
              {outpass.extensionRequest.status === "approved" ? "Approved" : "Declined"} ·{" "}
              {formatDateTime(outpass.extensionRequest.decidedAt)}
            </p>
          )}
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Act As Any Role
        </h2>
        {!user.signatureUrl && (
          <p className="mt-3 text-sm text-danger">
            You have no signature on file.{" "}
            <Link href="/account/signature" className="font-semibold underline">
              Set up your signature
            </Link>{" "}
            before you can approve.
          </p>
        )}

        <div className="mt-4 space-y-4">
          {outpass.status === "PENDING_SLOT" && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                Allot Slot (as warden)
              </p>
              <SlotForm outpassId={outpass.id} />
            </div>
          )}

          {outpass.status === "SLOT_ALLOTTED" && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                Parent Verification (as warden)
              </p>
              <VerifyActions outpassId={outpass.id} />
            </div>
          )}

          {!outpass.tutorApproval &&
            ["PENDING_SLOT", "SLOT_ALLOTTED", "PARENT_VERIFIED"].includes(outpass.status) && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                  Tutor Approval
                </p>
                <TutorQueueCard outpassId={outpass.id} />
              </div>
            )}

          {(outpass.status === "PARENT_VERIFIED" || outpass.status === "TUTOR_APPROVED") && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                Deputy Warden Approval
              </p>
              <ApproveAction
                outpassId={outpass.id}
                role="deputy_warden"
                disabled={!user.signatureUrl}
              />
            </div>
          )}

          {outpass.status === "DEPUTY_WARDEN_APPROVED" && (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                Chief Warden Approval
              </p>
              <ApproveAction
                outpassId={outpass.id}
                role="chief_warden"
                disabled={!user.signatureUrl}
              />
            </div>
          )}

          {canFastTrack && (
            <div className="border-t border-surface-border pt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                One-Click Override
              </p>
              <AdminOverrideButton outpassId={outpass.id} disabled={!user.signatureUrl} />
            </div>
          )}

          {!canFastTrack &&
            ![
              "PENDING_SLOT",
              "SLOT_ALLOTTED",
              "PARENT_VERIFIED",
              "TUTOR_APPROVED",
              "DEPUTY_WARDEN_APPROVED",
            ].includes(outpass.status) && (
              <p className="text-sm text-text-secondary">No action available for this status.</p>
            )}
        </div>
      </section>
    </div>
  );
}
