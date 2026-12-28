"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { markPrinted } from "@/lib/outpass/printShopActions";

export function MarkPrintedButton({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await markPrinted(outpassId);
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
        className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Marking…" : "Mark Printed"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
