"use client";

import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { recordGateScan } from "@/lib/outpass/securityActions";

export function GateButton({ passCode, direction }: { passCode: string; direction: "exit" | "entry" }) {
  const reload = useReloadAfterChange();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordGateScan(passCode, direction);
      if (result.ok) reload();
      else setError(result.error);
    });
  }

  return (
    <div>
      <button
        type="button"
        disabled={isPending}
        onClick={submit}
        className={`w-full rounded-lg px-6 py-5 text-xl font-bold text-white hover:opacity-90 disabled:opacity-60 ${
          direction === "exit" ? "bg-danger" : "bg-success"
        }`}
      >
        {isPending ? "Saving…" : direction === "exit" ? "Record Exit" : "Record Return"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
