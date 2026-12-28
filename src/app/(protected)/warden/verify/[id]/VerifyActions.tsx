"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { markVerified } from "@/lib/outpass/wardenActions";

export function VerifyActions({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"approved" | "declined" | null>(null);

  function act(decision: "approved" | "declined") {
    setError(null);
    startTransition(async () => {
      const result = await markVerified(outpassId, decision);
      if (result.ok) {
        setDone(decision);
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  if (done) {
    return (
      <p className="mt-6 text-sm font-semibold text-text-secondary">
        {done === "approved"
          ? "Marked verified — awaiting deputy warden approval."
          : "Marked declined — outpass closed."}
      </p>
    );
  }

  return (
    <div className="mt-6">
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <div className="flex gap-4">
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("approved")}
          className="flex-1 rounded-lg bg-success px-4 py-4 text-lg font-bold text-white hover:opacity-90 disabled:opacity-50"
        >
          Mark Verified
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("declined")}
          className="flex-1 rounded-lg bg-danger px-4 py-4 text-lg font-bold text-white hover:opacity-90 disabled:opacity-50"
        >
          Mark Declined
        </button>
      </div>
    </div>
  );
}
