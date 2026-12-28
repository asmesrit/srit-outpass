"use client";

import { useState } from "react";
import type { ActionResult } from "@/lib/admin/result";

/**
 * Counts finished passes, then removes them a few at a time. Give it a new
 * `key` when what it covers changes, so that it starts again.
 */
export function RemovePasses({
  count: countPasses,
  remove,
  noneText,
}: {
  count: () => Promise<ActionResult<{ count: number }>>;
  remove: () => Promise<ActionResult<{ removed: number; done: boolean }>>;
  noneText: string;
}) {
  const [count, setCount] = useState<number | null>(null);
  const [removed, setRemoved] = useState(0);
  const [status, setStatus] = useState<"idle" | "counting" | "removing" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = status === "counting" || status === "removing";

  async function handleCount() {
    setError(null);
    setCount(null);
    setStatus("counting");
    try {
      const result = await countPasses();
      if (result.ok) setCount(result.count);
      else setError(result.error);
    } catch {
      setError("Could not check just now. Please try again.");
    }
    setStatus("idle");
  }

  async function handleRemove() {
    setError(null);
    setRemoved(0);
    setStatus("removing");
    try {
      let done = false;
      while (!done) {
        const result = await remove();
        if (!result.ok) {
          setError(result.error);
          setStatus("idle");
          return;
        }
        setRemoved((n) => n + result.removed);
        done = result.done;
      }
      setCount(null);
      setStatus("done");
    } catch {
      setError("The connection was lost. Check again to continue.");
      setCount(null);
      setStatus("idle");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleCount}
        disabled={busy}
        className="rounded-md bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
      >
        {status === "counting" ? "Checking…" : "Check"}
      </button>

      {count === 0 && <p role="status">{noneText}</p>}
      {count !== null && count > 0 && (
        <div className="rounded-md bg-danger/10 p-4">
          <p className="text-text-primary">
            {count.toLocaleString("en-IN")} {count === 1 ? "pass" : "passes"} will be removed from the app.
          </p>
          <button
            type="button"
            onClick={handleRemove}
            disabled={busy}
            className="mt-3 rounded-md bg-danger px-4 py-2 font-semibold text-white disabled:opacity-60"
          >
            {status === "removing" ? `Removing… ${removed} done` : "Remove Passes"}
          </button>
        </div>
      )}
      {status === "done" && (
        <p role="status" className="text-success">
          {removed.toLocaleString("en-IN")} {removed === 1 ? "pass" : "passes"} removed.
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </>
  );
}
