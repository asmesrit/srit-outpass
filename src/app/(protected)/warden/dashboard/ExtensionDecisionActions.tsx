"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { decideExtension } from "@/lib/outpass/extensionActions";

export function ExtensionDecisionActions({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function act(decision: "approved" | "declined") {
    setError(null);
    startTransition(async () => {
      const result = await decideExtension(outpassId, decision);
      if (result.ok) {
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="mt-2">
      {error && <p className="mb-2 text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("approved")}
          className="rounded-md bg-success px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("declined")}
          className="rounded-md border border-danger/40 px-3 py-1.5 text-sm font-semibold text-danger hover:bg-danger/10 disabled:opacity-50"
        >
          Decline
        </button>
      </div>
    </div>
  );
}
