"use client";

import { useState } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { submitLateReturnReason } from "@/lib/outpass/studentActions";

export function LateReturnReasonForm({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    if (!reason.trim()) {
      setError("Please explain why you returned late.");
      return;
    }
    setIsPending(true);
    const result = await submitLateReturnReason(outpassId, reason.trim());
    if (result.ok) {
      reload();
    } else {
      setError(result.error);
    }
    setIsPending(false);
  }

  return (
    <section className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-6 text-amber-900">
      <h2 className="text-sm font-semibold uppercase tracking-wide">You returned late</h2>
      <p className="mt-1 text-sm">
        You returned more than 90 minutes after your expected time. Please explain why — you
        won&apos;t be able to request a new outpass until you do.
      </p>
      <textarea
        id="lateReturnReason"
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="e.g. Bus delay, traffic"
        className="mt-3 w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
      />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isPending}
        className="mt-3 rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {isPending ? "Submitting…" : "Submit Reason"}
      </button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </section>
  );
}
