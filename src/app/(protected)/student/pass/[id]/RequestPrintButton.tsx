"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { requestPrint } from "@/lib/outpass/studentActions";

export function RequestPrintButton({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await requestPrint(outpassId);
      if (result.ok) {
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={isPending}
        onClick={submit}
        className="rounded-md border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Sending…" : "Send to Print Shop"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
