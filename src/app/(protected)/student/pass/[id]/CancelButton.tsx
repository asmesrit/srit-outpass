"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelOutpass } from "@/lib/outpass/studentActions";

export function CancelButton({ outpassId }: { outpassId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const handleCancel = async () => {
    setError(null);
    setIsPending(true);
    try {
      await cancelOutpass(outpassId);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "This pass can no longer be cancelled."
      );
    } finally {
      setIsPending(false);
      setConfirming(false);
    }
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
