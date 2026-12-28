import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { LeaveFormDetails } from "@/components/LeaveFormDetails";
import { PrintDocuments } from "@/components/PrintDocuments";
import { StatusBadge } from "@/components/StatusBadge";
import { AutoRefresh } from "@/components/AutoRefresh";
import { canTransition, isIssued, isTerminalStatus } from "@/lib/outpass/stateMachine";
import { REASON_REQUIRED_STATUSES } from "@/lib/outpass/cancellationStatuses";
import { isUnresolvedLateReturn } from "@/lib/outpass/lateness";
import { extensionRequestDeadline } from "@/lib/outpass/extension";
import { requestTypeLabel } from "@/lib/outpass/leave";
import { formatDateTime } from "@/lib/formatDate";
import type { ApprovalRecord, Outpass } from "@/lib/types";
import { CancelButton } from "./CancelButton";
import { RequestPrintButton } from "./RequestPrintButton";
import { LateReturnReasonForm } from "./LateReturnReasonForm";
import { RequestExtensionForm } from "./RequestExtensionForm";

type StepState = "done" | "failed" | "pending" | "skipped";

interface Step {
  label: string;
  state: StepState;
}

const TERMINAL_STOPPED: ReadonlyArray<Outpass["status"]> = [
  "CLOSED_DECLINED",
  "CLOSED_REJECTED",
  "CANCELLED",
];

/**
 * Builds the vertical stepper steps from the outpass's own approval fields
 * (not just its current `status` string) so progress already made before a
 * decline/rejection/cancellation is still shown accurately. The step order
 * mirrors the happy-path order of ALLOWED_TRANSITIONS in stateMachine.ts.
 */
function buildSteps(outpass: Outpass): Step[] {
  const parentDeclined = outpass.verification.parentResponse === "declined";
  const parentApproved = outpass.verification.parentResponse === "approved";
  const decided = (approval: ApprovalRecord | null | undefined): StepState =>
    approval ? (approval.decision === "approved" ? "done" : "failed") : "pending";
  const form = outpass.leaveForm;
  const tutorStep: Step = { label: "Tutor Approved", state: decided(outpass.tutorApproval) };

  const steps: Step[] = [
    { label: "Submitted", state: "done" },
    // Leave goes through the student's department first.
    ...(form
      ? [
          tutorStep,
          {
            label: `Academic Coordinator Approved (${form.acName})`,
            state: decided(outpass.acApproval),
          },
          { label: "HOD Approved", state: decided(outpass.hodApproval) },
        ]
      : []),
    {
      label: "Slot Allotted",
      state: outpass.slotAllottedAt ? "done" : "pending",
    },
    {
      label: "Parent Verified",
      state: parentDeclined ? "failed" : parentApproved ? "done" : "pending",
    },
    // Leave from before the form was added.
    ...(!form && (outpass.isLeave || outpass.tutorApproval) ? [tutorStep] : []),
    {
      label: "Deputy Warden Approved",
      state:
        outpass.deputyWardenApproval?.decision === "approved"
          ? "done"
          : "pending",
    },
    {
      label: "Associate Warden Approved",
      state:
        outpass.chiefWardenApproval?.decision === "approved"
          ? "done"
          : "pending",
    },
    {
      label: "Pass Issued",
      state: isIssued(outpass.status) ? "done" : "pending",
    },
    {
      label: "Out",
      state: outpass.gateExitScan ? "done" : "pending",
    },
    {
      label: "Returned",
      state:
        outpass.gateEntryScan || outpass.status === "CLOSED_COMPLETED"
          ? "done"
          : "pending",
    },
  ];

  // Once a step has failed, or the whole request stopped (declined /
  // rejected / cancelled), the remaining not-yet-reached steps will never
  // happen — mark them "skipped" instead of leaving them looking achievable.
  const hasFailure = steps.some((s) => s.state === "failed");
  const stopped = hasFailure || TERMINAL_STOPPED.includes(outpass.status);
  if (stopped) {
    let pastFailureOrEnd = false;
    for (const step of steps) {
      if (step.state === "failed") pastFailureOrEnd = true;
      else if (pastFailureOrEnd && step.state === "pending") {
        step.state = "skipped";
      }
    }
    if (!hasFailure) {
      // Cancelled with no specific failed step: skip everything not done.
      for (const step of steps) {
        if (step.state === "pending") step.state = "skipped";
      }
    }
  }

  return steps;
}

const STEP_DOT_CLASSES: Record<StepState, string> = {
  done: "bg-success border-success text-white",
  failed: "bg-danger border-danger text-white",
  pending: "border-surface-border bg-surface-card text-text-secondary",
  skipped: "border-surface-border bg-surface text-text-secondary/50",
};

function StepDot({ state }: { state: StepState }) {
  return (
    <span
      className={clsx(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
        STEP_DOT_CLASSES[state]
      )}
    >
      {state === "done" ? "✓" : state === "failed" ? "✕" : ""}
    </span>
  );
}

export default async function OutpassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireRole(["student"]);

  const snap = await adminDb.collection("outpasses").doc(id).get();
  if (!snap.exists) {
    notFound();
  }

  const outpass = { id: snap.id, ...snap.data() } as Outpass;

  if (outpass.studentId !== user.uid) {
    notFound();
  }

  const steps = buildSteps(outpass);
  const canCancel = canTransition(outpass.status, "CANCELLED");
  const requireCancelReason = REASON_REQUIRED_STATUSES.includes(outpass.status);
  const issued = isIssued(outpass.status);
  const canRequestPrint =
    (outpass.status === "PASS_ISSUED" || outpass.status === "OUT") && !outpass.printRequest;
  // The QR just encodes the passCode, which exists from the moment the
  // request is submitted — show it the whole time the outpass is active
  // (not just once issued), so staff can scan it to jump straight to
  // whatever action is next (see /staff/scan), not only security at the
  // gate once it's already PASS_ISSUED.
  const showQr = !isTerminalStatus(outpass.status);
  const qrDataUrl = showQr
    ? await QRCode.toDataURL(outpass.passCode, { margin: 1, width: 160 })
    : null;

  const needsLateReturnReason = isUnresolvedLateReturn(outpass);
  const canRequestExtension =
    (outpass.status === "PASS_ISSUED" || outpass.status === "OUT") &&
    outpass.extensionRequest?.status !== "pending" &&
    new Date() <= extensionRequestDeadline(outpass);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <AutoRefresh passId={outpass.id} />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-text-primary">
          {outpass.passCode}
        </h1>
        <StatusBadge status={outpass.status} />
      </div>

      {needsLateReturnReason && <LateReturnReasonForm outpassId={outpass.id} />}

      {outpass.rejectionReason && (
        <section className="mt-6 rounded-lg border border-danger/25 bg-danger/10 p-5">
          <p className="text-sm font-semibold text-danger">Your leave was not approved.</p>
          <p className="mt-1 text-sm text-text-primary">Reason: {outpass.rejectionReason}</p>
          <Link
            href={`/student/new?again=${outpass.id}`}
            className="mt-3 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
          >
            Correct and Send Again
          </Link>
        </section>
      )}

      {(issued || !isTerminalStatus(outpass.status)) && (
        <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Print
          </h2>
          <div className="mt-3">
            {issued ? (
              <PrintDocuments outpass={outpass} />
            ) : (
              <p className="text-sm text-text-secondary">
                You can print your outpass{outpass.leaveForm && " and leave form"} here once the pass
                is issued.
              </p>
            )}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Details
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-text-secondary">Type</dt>
            <dd className="text-sm font-medium text-text-primary">{requestTypeLabel(outpass)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-text-secondary">Reason</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.reason}
            </dd>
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
          <div>
            <dt className="text-xs text-text-secondary">Actual Return</dt>
            <dd className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.enteringDateTimeActual)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Hostel / Room</dt>
            <dd className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.hostelName} · Room{" "}
              {outpass.studentSnapshot.roomNo}
            </dd>
          </div>
        </dl>
      </section>

      {outpass.leaveForm && (
        <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Leave Form
          </h2>
          <LeaveFormDetails form={outpass.leaveForm} />
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Progress
        </h2>
        <ol className="mt-4 space-y-0">
          {steps.map((step, i) => (
            <li key={step.label} className="relative flex gap-3 pb-6 last:pb-0">
              {i < steps.length - 1 && (
                <span
                  className={clsx(
                    "absolute left-[11px] top-6 h-full w-0.5",
                    step.state === "done" ? "bg-success" : "bg-surface-border"
                  )}
                />
              )}
              <StepDot state={step.state} />
              <span
                className={clsx(
                  "text-sm",
                  step.state === "skipped"
                    ? "text-text-secondary/50"
                    : "text-text-primary"
                )}
              >
                {step.label}
                {step.state === "failed" && (
                  <span className="ml-2 text-xs font-medium text-danger">
                    (not approved)
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {qrDataUrl && (
        <section className="mt-6 flex flex-col items-center rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Your Pass QR
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {issued
              ? "Show this at the gate from " +
                formatDateTime(outpass.leavingDateTime) +
                ". You can't leave earlier."
              : "Your warden can scan this to open your request."}
          </p>
          <Image
            src={qrDataUrl}
            alt="Pass QR code"
            width={160}
            height={160}
            className="mt-4"
            unoptimized
          />
          <p className="mt-2 font-mono text-sm text-text-primary">{outpass.passCode}</p>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {canRequestPrint && <RequestPrintButton outpassId={outpass.id} />}
        {canRequestExtension && <RequestExtensionForm outpassId={outpass.id} />}
        {canCancel && (
          <CancelButton outpassId={outpass.id} requireReason={requireCancelReason} />
        )}
      </div>

      {outpass.extensionRequest && (
        <p
          className={clsx(
            "mt-3 rounded-md px-3 py-2 text-sm font-medium",
            outpass.extensionRequest.status === "approved"
              ? "bg-success/10 text-success"
              : outpass.extensionRequest.status === "declined"
                ? "bg-danger/10 text-danger"
                : "bg-accent/10 text-accent-dark"
          )}
        >
          {outpass.extensionRequest.status === "approved"
            ? `Extension approved — new expected return: ${formatDateTime(outpass.extensionRequest.newEnteringDateTimeExpected)}.`
            : outpass.extensionRequest.status === "declined"
              ? "Your extension request was declined."
              : `Extension requested — asking for ${formatDateTime(outpass.extensionRequest.newEnteringDateTimeExpected)}. Awaiting deputy warden.`}
        </p>
      )}

      {outpass.printRequest && (
        <p
          className={clsx(
            "mt-3 rounded-md px-3 py-2 text-sm font-medium",
            outpass.printRequest.status === "printed"
              ? "bg-success/10 text-success"
              : "bg-accent/10 text-accent-dark"
          )}
        >
          {outpass.printRequest.status === "printed"
            ? "Your pass has been printed — come collect it from the print shop."
            : "Sent to the print shop — printing in progress."}
        </p>
      )}
    </div>
  );
}
