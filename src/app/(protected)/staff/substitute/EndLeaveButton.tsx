"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { endWardenLeave } from "@/lib/warden/leaveActions";

export function EndLeaveButton({ id, started }: { id: string; started: boolean }) {
  const reload = useReloadAfterChange();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await endWardenLeave(id);
            if (result.ok) reload();
            else setError(result.error);
          });
        }}
        className="rounded-md border border-danger/40 px-3 py-1.5 text-sm font-semibold text-danger hover:bg-danger/10 disabled:opacity-50"
      >
        {started ? "End now" : "Cancel"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
