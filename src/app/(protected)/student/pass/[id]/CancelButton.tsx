"use client";

import { useState } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { cancelOutpass } from "@/lib/outpass/studentActions";

export function CancelButton({
  outpassId,
  requireReason,
}: {
  outpassId: string;
  requireReason: boolean;
}) {
  const reload = useReloadAfterChange();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");

  const handleCancel = async () => {
    setError(null);
    if (requireReason && !reason.trim()) {
      setError("Please let us know why you're cancelling.");
      return;
    }
    setIsPending(true);
    const result = await cancelOutpass(outpassId, reason.trim() || undefined);
    if (result.ok) {
      reload();
    } else {
      setError(result.error);
    }
    setIsPending(false);
    setConfirming(false);
  };

  if (!confirming) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="rounded-md border border-danger/40 px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/10"
        >
          Cancel Request
        </button>
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-md border border-danger/40 bg-danger/5 p-3">
      <p className="text-sm text-text-primary">
        Are you sure you want to cancel this outpass request?
      </p>
      {requireReason && (
        <div className="mt-2">
          <label htmlFor="cancellationReason" className="mb-1 block text-xs font-medium text-text-primary">
            This pass is already fully approved — please tell us why you&apos;re not going
          </label>
          <textarea
            id="cancellationReason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Plans changed, no longer need to leave"
            className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
          />
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={handleCancel}
          disabled={isPending}
          className="rounded-md bg-danger px-3 py-1.5 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
        >
          {isPending ? "Cancelling…" : "Yes, cancel it"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={isPending}
          className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-text-secondary hover:bg-surface"
        >
          Never mind
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
