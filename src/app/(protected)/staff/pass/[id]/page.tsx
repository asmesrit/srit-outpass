import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusBadge } from "@/components/StatusBadge";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { floorLabel } from "@/lib/names";
import { requestTypeLabel } from "@/lib/outpass/leave";
import { getPassAccess, waitingFor, type PassAction } from "@/lib/outpass/passAccess";
import type { Outpass } from "@/lib/types";
import { AdminOverrideButton } from "../../../admin/passes/[id]/AdminOverrideButton";
import { MarkPrintedButton } from "../../../print-shop/queue/MarkPrintedButton";
import { TutorQueueCard } from "../../../tutor/queue/TutorQueueCard";
import { ApproveAction } from "../../../warden/approve/[id]/ApproveAction";
import { ExtensionDecisionActions } from "../../../warden/dashboard/ExtensionDecisionActions";
import { SlotForm } from "../../../warden/slots/SlotForm";
import { VerifyActions } from "../../../warden/verify/[id]/VerifyActions";
import { GateButton } from "./GateButtons";

const ISSUED: Outpass["status"][] = ["PASS_ISSUED", "OUT", "OVERDUE", "RETURNED", "CLOSED_COMPLETED"];
const NEEDS_SIGNATURE: PassAction[] = ["tutor", "deputy", "chief", "override"];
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

function ApprovalStep({ label, approval }: { label: string; approval: Outpass["tutorApproval"] }) {
  return (
    <Step
      label={label}
      text={
        approval
          ? `${approval.decision === "approved" ? "Approved" : "Rejected"} · ${formatDateTime(approval.at)}`
          : "Pending"
      }
      signatureUrl={approval?.signatureUrl}
    />
  );
}

/** Everything about one pass, with whatever the person looking at it can do next. */
export default async function StaffPassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole([
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);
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
  const { verification, extensionRequest: extension } = outpass;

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
          {can("tutor") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Tutor&apos;s approval for leave</h3>
              <TutorQueueCard outpassId={outpass.id} />
            </div>
          )}
          {can("deputy") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Deputy warden&apos;s approval</h3>
              <ApproveAction outpassId={outpass.id} role="deputy_warden" disabled={noSignature} />
            </div>
          )}
          {can("chief") && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Chief warden&apos;s approval (issues the pass)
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
          {ISSUED.includes(outpass.status) && (
            <a
              href={`/api/pdf/${outpass.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
            >
              Open Pass (PDF)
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
          {outpass.cancellationReason && (
            <Detail label="Reason for Cancelling" wide>
              {outpass.cancellationReason}
            </Detail>
          )}
        </dl>
      </section>

      <section className={CARD}>
        <h2 className={HEADING}>Approvals</h2>
        <div className="mt-3 space-y-2">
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
          {(outpass.isLeave || outpass.tutorApproval) && (
            <ApprovalStep label="Tutor" approval={outpass.tutorApproval} />
          )}
          <ApprovalStep label="Deputy Warden" approval={outpass.deputyWardenApproval} />
          <ApprovalStep label="Chief Warden" approval={outpass.chiefWardenApproval} />
        </div>
      </section>
    </div>
  );
}
