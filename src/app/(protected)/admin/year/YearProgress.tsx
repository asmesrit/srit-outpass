"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { continueYearChange, undoNewYear } from "@/lib/year/actions";
import type { YearRun } from "@/lib/year/state";

/** Finishes a change that stopped partway, or undoes a finished one. */
export function YearProgress({ run }: { run: YearRun }) {
  const router = useRouter();
  const [position, setPosition] = useState(run.position);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish() {
    setBusy(true);
    setError(null);
    const message = await runToEnd(setPosition);
    setError(message);
    setBusy(false);
    router.refresh();
  }

  async function handleUndo() {
    if (!window.confirm(`Undo ${run.label}? Students, tutors and logins go back to how they were.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await undoNewYear();
      if (!result.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
    } catch {
      setError("The connection was lost. Please try again.");
      setBusy(false);
      return;
    }
    setPosition(0);
    await finish();
  }

  const underWay = run.stage !== "done";
  return (
    <div className="mt-4 rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm">
      {underWay ? (
        <>
          <p role="alert" className="text-text-primary">
            <strong>Not finished yet.</strong> {position} of {run.total} students done. It is safe
            to continue.
          </p>
          <button
            type="button"
            onClick={finish}
            disabled={busy}
            className="mt-3 rounded-md bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
          >
            {busy ? "Working…" : "Continue"}
          </button>
        </>
      ) : (
        <>
          <p role="status" className="text-text-primary">
            Finished. {run.total} {run.total === 1 ? "student was" : "students were"} handled. Now
            choose tutors for the new first years on the Academics page, and give out access codes.
          </p>
          <p className="mt-2 text-text-secondary">
            Started by mistake? You can undo it for 30 days. Tutors chosen since then stay, so check
            the Academics page afterwards.
          </p>
          <button
            type="button"
            onClick={handleUndo}
            disabled={busy}
            className="mt-3 rounded-md border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
          >
            {busy ? `Undoing… ${position} of ${run.total}` : "Undo"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Repeats the small steps until all are done. Returns a message if it stopped. */
export async function runToEnd(onStep: (position: number) => void): Promise<string | null> {
  try {
    for (;;) {
      const result = await continueYearChange();
      if (!result.ok) return result.error;
      onStep(result.position);
      if (result.done) return null;
    }
  } catch {
    return "The connection was lost. Press Continue to go on.";
  }
}
