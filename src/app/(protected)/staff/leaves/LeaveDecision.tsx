"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import type { LeaveStep } from "@/lib/outpass/leave";
import { decideLeave } from "@/lib/outpass/leaveActions";
import { useReloadAfterChange } from "@/lib/ownChanges";

const boxClassName =
  "mt-1 w-full rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

/** Approving or rejecting one leave request, as the tutor, the AC or the HOD. */
export function LeaveDecision({
  outpassId,
  step,
  studentName,
}: {
  outpassId: string;
  step: LeaveStep;
  studentName: string;
}) {
  const id = useId();
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [parentCalled, setParentCalled] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function decide(decision: "approved" | "rejected") {
    setError(null);
    startTransition(async () => {
      const result = await decideLeave({
        outpassId,
        step,
        decision,
        parentCalled,
        note: decision === "rejected" ? reason : step === "tutor" ? remarks : "",
      });
      if (result.ok) {
        setDone(decision === "approved" ? "Approved." : "Rejected. The student has been told why.");
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  if (done) {
    return (
      <p role="status" className="mt-4 text-sm font-semibold text-text-secondary">
        {done}
      </p>
    );
  }

  return (
    <div className="mt-4">
      {rejecting ? (
        <label className="block text-sm font-medium text-text-primary">
          Reason for rejecting (the student will see this)
          <textarea
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={boxClassName}
          />
        </label>
      ) : (
        step === "tutor" && (
          <div className="space-y-3">
            <label htmlFor={`${id}-called`} className="flex items-start gap-2 text-sm text-text-primary">
              <input
                id={`${id}-called`}
                type="checkbox"
                checked={parentCalled}
                onChange={(e) => setParentCalled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              I called the parent, and they agree to this leave.
            </label>
            <label className="block text-sm font-medium text-text-primary">
              Remarks <span className="font-normal text-text-secondary">(optional)</span>
              <input
                maxLength={300}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className={boxClassName}
              />
            </label>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
          {error.toLowerCase().includes("signature") && (
            <>
              {" "}
              <Link href="/account/signature" className="font-semibold underline">
                Set it up now
              </Link>
              .
            </>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-3">
        {rejecting ? (
          <>
            <button
              type="button"
              disabled={isPending || !reason.trim()}
              onClick={() => decide("rejected")}
              className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? "Saving…" : "Reject Leave"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setRejecting(false)}
              className="rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-50"
            >
              Back
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label={`Approve the leave of ${studentName}`}
              disabled={isPending || (step === "tutor" && !parentCalled)}
              onClick={() => decide("approved")}
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
            >
              {isPending ? "Saving…" : "Sign & Approve"}
            </button>
            <button
              type="button"
              aria-label={`Reject the leave of ${studentName}`}
              disabled={isPending}
              onClick={() => setRejecting(true)}
              className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}
      </div>
    </div>
  );
}
