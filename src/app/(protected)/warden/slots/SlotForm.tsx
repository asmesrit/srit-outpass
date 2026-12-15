"use client";

import { useState, useTransition } from "react";
import { allotSlot } from "@/lib/outpass/wardenActions";

export function SlotForm({ outpassId }: { outpassId: string }) {
  const [value, setValue] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function submit() {
    setError(null);
    if (!value) {
      setError("Please choose a date and time.");
      return;
    }
    const iso = new Date(value).toISOString();
    startTransition(async () => {
      try {
        await allotSlot(outpassId, iso);
        setDone(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  if (done) {
    return <p className="mt-4 text-sm font-medium text-text-secondary">Slot allotted.</p>;
  }

  return (
    <div className="mt-4">
      {error && <p className="mb-2 text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary"
        />
        <button
          type="button"
          disabled={isPending}
          onClick={submit}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          Allot Slot
        </button>
      </div>
    </div>
  );
}
