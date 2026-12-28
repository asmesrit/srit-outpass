import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { LeaveFormDetails } from "@/components/LeaveFormDetails";
import { StatusBadge } from "@/components/StatusBadge";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { floorLabel } from "@/lib/names";
import {
  isLeaveFormApproved,
  LEAVE_STEP_LABELS,
  leaveStepOf,
  requestTypeLabel,
} from "@/lib/outpass/leave";
import { getPassAccess, waitingFor, type PassAction } from "@/lib/outpass/passAccess";
import { isIssued } from "@/lib/outpass/stateMachine";
import { signerOf, STAFF_ROLES } from "@/lib/roles";
import type { ApprovalRecord, Outpass } from "@/lib/types";
import { AdminOverrideButton } from "../../../admin/passes/[id]/AdminOverrideButton";
import { MarkPrintedButton } from "../../../print-shop/queue/MarkPrintedButton";
import { ApproveAction } from "../../../warden/approve/[id]/ApproveAction";
import { ExtensionDecisionActions } from "../../../warden/dashboard/ExtensionDecisionActions";
import { SlotForm } from "../../../warden/slots/SlotForm";
import { VerifyActions } from "../../../warden/verify/[id]/VerifyActions";
import { LeaveDecision } from "../../leaves/LeaveDecision";
import { GateButton } from "./GateButtons";

const NEEDS_SIGNATURE: PassAction[] = ["leave", "deputy", "associate", "override"];
const CARD = "rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm";
const HEADING = "text-sm font-semibold uppercase tracking-wide text-text-secondary";

function Detail({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="text-sm font-medium text-text-primary">{children}</dd>
    </div>
  );
}

function Step({ label, text, signatureUrl }: { label: string; text: string; signatureUrl?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-surface p-3">
      <div>
        <p className="text-sm font-medium text-text-primary">{label}</p>
        <p className="text-xs text-text-secondary">{text}</p>
      </div>
      {signatureUrl && (
        <Image
          src={signatureUrl}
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

function ApprovalStep({
  label,
  approval,
}: {
  label: string;
  approval: ApprovalRecord | null | undefined;
}) {
  if (!approval) return <Step label={label} text="Pending" />;
  const signer = signerOf(approval);
  return (
    <Step
      label={label}
      text={`${approval.decision === "approved" ? "Approved" : "Rejected"}${
        signer && ` by ${signer}`
      } · ${formatDateTime(approval.at)}`}
      signatureUrl={approval.signatureUrl}
    />
  );
}

function Remarks({ label, text }: { label: string; text?: string }) {
  if (!text) return null;
  return (
    <p className="mt-3 text-sm text-text-primary">
      <span className="text-xs text-text-secondary">{label}:</span> {text}
    </p>
  );
}

/** Everything about one pass, with whatever the person looking at it can do next. */
export default async function StaffPassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const { id } = await params;
  const snap = await adminDb.collection("outpasses").doc(id).get();
  if (!snap.exists) notFound();
  const outpass = { ...snap.data(), id: snap.id } as Outpass;
  const s = outpass.studentSnapshot;

  const { refusal, actions, showParentPhone } = await getPassAccess(user, outpass);
  const scanHref = user.roles.includes("security") ? "/security/scan" : "/staff/scan";
  const scanNext = (
    <Link
      href={scanHref}
      className="rounded-md border border-surface-border bg-surface-card px-4 py-2 text-sm font-semibold text-primary hover:bg-surface"
    >
      Scan next
    </Link>
  );

  if (refusal) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-semibold text-text-primary">You can&apos;t open this pass</h1>
        <p className="mt-2 text-sm text-text-secondary">{refusal}</p>
        <div className="mt-6">{scanNext}</div>
      </div>
    );
  }

  const can = (action: PassAction) => actions.includes(action);
  const noSignature = !user.signatureUrl;
  const { verification, extensionRequest: extension, leaveForm } = outpass;
  const leaveStep = leaveStepOf(outpass);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <AutoRefresh passId={outpass.id} />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-text-primary">{s.name}</h1>
          <StatusBadge status={outpass.status} />
        </div>
        <p className="mt-1 text-sm text-text-secondary">
          {requestTypeLabel(outpass)} · {outpass.passCode}
        </p>
      </div>

      <section className={CARD}>
        <h2 className={HEADING}>{actions.length > 0 ? "What to do now" : "Status"}</h2>
        <p className="mt-2 text-sm text-text-primary">{waitingFor(outpass)}</p>

        {noSignature && actions.some((action) => NEEDS_SIGNATURE.includes(action)) && (
          <p className="mt-3 text-sm text-danger">
            <Link href="/account/signature" className="font-semibold underline">
              Set up your signature
            </Link>{" "}
            before you can approve.
          </p>
        )}

        <div className="mt-4 space-y-5">
          {can("leave") && leaveStep && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                {LEAVE_STEP_LABELS[leaveStep]}&apos;s approval for leave
              </h3>
              {leaveStep === "tutor" && (
                <a href={`tel:${s.parentPhone}`} className="mt-1 block text-3xl font-bold text-primary">
                  {s.parentPhone}
                </a>
              )}
              <LeaveDecision
                key={leaveStep}
                outpassId={outpass.id}
                step={leaveStep}
                studentName={s.name}
              />
            </div>
          )}
          {can("slot") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Set the parent call time</h3>
              <SlotForm outpassId={outpass.id} />
            </div>
          )}
          {can("verify") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Call the parent</h3>
              <a href={`tel:${s.parentPhone}`} className="mt-1 block text-3xl font-bold text-primary">
                {s.parentPhone}
              </a>
              <VerifyActions outpassId={outpass.id} />
            </div>
          )}
          {can("deputy") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Deputy warden&apos;s approval</h3>
              <ApproveAction
                outpassId={outpass.id}
                role="deputy_warden"
                disabled={noSignature}
                withRemarks={Boolean(leaveForm)}
              />
            </div>
          )}
          {can("associate") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Associate warden&apos;s approval (issues the pass)
              </h3>
              <ApproveAction outpassId={outpass.id} role="chief_warden" disabled={noSignature} />
            </div>
          )}
          {can("exit") && <GateButton passCode={outpass.passCode} direction="exit" />}
          {can("entry") && <GateButton passCode={outpass.passCode} direction="entry" />}
          {can("printed") && <MarkPrintedButton outpassId={outpass.id} />}
          {can("override") && (
            <div className="border-t border-surface-border pt-4">
              <AdminOverrideButton outpassId={outpass.id} disabled={noSignature} />
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          {scanNext}
          {isIssued(outpass.status) && (
            <a
              href={`/api/pdf/${outpass.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
            >
              Open Pass (PDF)
            </a>
          )}
          {isLeaveFormApproved(outpass) && showParentPhone && (
            <a
              href={`/api/leave-form/${outpass.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-surface-border bg-surface-card px-4 py-2 text-sm font-semibold text-primary hover:bg-surface"
            >
              Open Leave Form (PDF)
            </a>
          )}
        </div>
      </section>

      {extension && (
        <section className={CARD}>
          <h2 className={HEADING}>Extension Request</h2>
          <p className="mt-3 text-sm text-text-primary">
            New return time: {formatDateTime(extension.newEnteringDateTimeExpected)}
          </p>
          <p className="mt-1 text-sm text-text-secondary">&ldquo;{extension.reason}&rdquo;</p>
          {can("extension") ? (
            <ExtensionDecisionActions outpassId={outpass.id} />
          ) : (
            <p className="mt-2 text-xs font-medium text-text-secondary">
              {extension.status === "pending"
                ? "Waiting for the deputy warden"
                : `${extension.status === "approved" ? "Approved" : "Declined"} · ${formatDateTime(extension.decidedAt)}`}
            </p>
          )}
        </section>
      )}

      <section className={CARD}>
        <h2 className={HEADING}>Details</h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <Detail label="Register Number">{s.registerNumber}</Detail>
          <Detail label="Class / Year">
            {s.className} / Year {s.year}
          </Detail>
          <Detail label="Hostel">{s.hostelName}</Detail>
          <Detail label="Room">
            {s.roomNo} ({floorLabel(s.floor ?? "")})
          </Detail>
          <Detail label="Reason" wide>
            {outpass.reason}
          </Detail>
          <Detail label="Leaving">{formatDateTime(outpass.leavingDateTime)}</Detail>
          <Detail label="Expected Return">{formatDateTime(outpass.enteringDateTimeExpected)}</Detail>
          {outpass.gateExitScan && (
            <Detail label="Went Out">{formatDateTime(outpass.gateExitScan.scannedAt)}</Detail>
          )}
          {outpass.enteringDateTimeActual && (
            <Detail label="Came Back">{formatDateTime(outpass.enteringDateTimeActual)}</Detail>
          )}
          {showParentPhone && (
            <Detail label="Parent Phone">
              <a href={`tel:${s.parentPhone}`} className="text-primary hover:underline">
                {s.parentPhone}
              </a>
            </Detail>
          )}
          {outpass.lateReturnReason && (
            <Detail label="Reason for Late Return" wide>
              {outpass.lateReturnReason}
            </Detail>
          )}
          {outpass.rejectionReason && (
            <Detail label="Reason for Rejecting" wide>
              {outpass.rejectionReason}
            </Detail>
          )}
          {outpass.cancellationReason && (
            <Detail label="Reason for Cancelling" wide>
              {outpass.cancellationReason}
            </Detail>
          )}
        </dl>
      </section>

      {leaveForm && showParentPhone && (
        <section className={CARD}>
          <h2 className={HEADING}>Leave Form</h2>
          <LeaveFormDetails form={leaveForm} />
          <Remarks label="Tutor's remarks" text={outpass.tutorRemarks} />
          <Remarks label="Deputy warden's remarks" text={outpass.deputyWardenRemarks} />
        </section>
      )}

      <section className={CARD}>
        <h2 className={HEADING}>Approvals</h2>
        <div className="mt-3 space-y-2">
          {(outpass.isLeave || outpass.tutorApproval) && (
            <ApprovalStep label="Tutor" approval={outpass.tutorApproval} />
          )}
          {leaveForm && (
            <>
              <ApprovalStep label="Academic Coordinator" approval={outpass.acApproval} />
              <ApprovalStep label="HOD" approval={outpass.hodApproval} />
            </>
          )}
          <Step
            label="Parent"
            text={
              verification?.parentResponse
                ? `${verification.parentResponse === "approved" ? "Verified" : "Declined"} · ${formatDateTime(verification.verifiedAt)}`
                : outpass.verificationSlotDateTime
                  ? `Call at ${formatDateTime(outpass.verificationSlotDateTime)}`
                  : "Pending"
            }
          />
          <ApprovalStep label="Deputy Warden" approval={outpass.deputyWardenApproval} />
          <ApprovalStep label="Associate Warden" approval={outpass.chiefWardenApproval} />
        </div>
      </section>
    </div>
  );
}
