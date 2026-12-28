"use client";

import { useState } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { FutureTimeInput } from "@/components/FutureTimeInput";
import { fromInputValue } from "@/lib/formatDate";
import { requestExtension } from "@/lib/outpass/extensionActions";

export function RequestExtensionForm({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [open, setOpen] = useState(false);
  const [newReturn, setNewReturn] = useState("");
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    const newReturnIso = fromInputValue(newReturn);
    if (!newReturnIso) {
      setError("Please choose a new return date/time.");
      return;
    }
    if (!reason.trim()) {
      setError("Please explain why you need more time.");
      return;
    }
    setIsPending(true);
    const result = await requestExtension(outpassId, newReturnIso, reason.trim());
    if (result.ok) {
      reload();
      setOpen(false);
    } else {
      setError(result.error);
    }
    setIsPending(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-surface-border px-4 py-2 text-sm font-semibold text-text-primary hover:bg-surface"
      >
        Request Extension
      </button>
    );
  }

  return (
    <div className="rounded-md border border-surface-border bg-surface p-3">
      <p className="text-sm font-medium text-text-primary">Request more time</p>
      <p className="mt-1 text-xs text-text-secondary">
        Goes to your deputy warden for approval. Your associate warden is notified too.
      </p>
      <div className="mt-2">
        <label htmlFor="newReturn" className="mb-1 block text-xs font-medium text-text-primary">
          New expected return
        </label>
        <FutureTimeInput
          id="newReturn"
          value={newReturn}
          onChange={(e) => setNewReturn(e.target.value)}
          className="w-full rounded-md border border-surface-border bg-surface-card px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
        />
      </div>
      <div className="mt-2">
        <label htmlFor="extensionReason" className="mb-1 block text-xs font-medium text-text-primary">
          Reason
        </label>
        <textarea
          id="extensionReason"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Exam postponed to the 27th"
          className="w-full rounded-md border border-surface-border bg-surface-card px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
        />
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isPending}
          className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {isPending ? "Submitting…" : "Submit Request"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={isPending}
          className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-text-secondary hover:bg-surface-card"
        >
          Cancel
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
