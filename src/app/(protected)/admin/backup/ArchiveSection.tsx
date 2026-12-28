"use client";

import { useState } from "react";
import { countOldPasses, removeOldPasses } from "@/lib/admin/backupActions";

/** Removes finished passes from the database once they are in the backup. */
export function ArchiveSection() {
  const [months, setMonths] = useState(6);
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
      const result = await countOldPasses(months);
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
        const result = await removeOldPasses(months);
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
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-text-primary">Remove Old Passes</h2>
      <div className="mt-3 space-y-4 rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm">
        <p className="text-text-primary">
          Frees up space in the database. Only finished passes that are already in the backup are
          removed. They stay in the backup files, but no longer show in the app, and can&apos;t be put
          back from here.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="font-medium text-text-primary">
            Finished more than
            <select
              value={months}
              disabled={busy}
              onChange={(e) => {
                setMonths(Number(e.target.value));
                setCount(null);
                setStatus("idle");
              }}
              className="mt-1 block rounded-md border border-surface-border bg-surface px-3 py-2"
            >
              <option value={3}>3 months ago</option>
              <option value={6}>6 months ago</option>
              <option value={12}>12 months ago</option>
            </select>
          </label>
          <button
            type="button"
            onClick={handleCount}
            disabled={busy}
            className="rounded-md bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
          >
            {status === "counting" ? "Checking…" : "Check"}
          </button>
        </div>

        {count === 0 && <p role="status">There are no passes that old.</p>}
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
      </div>
    </section>
  );
}
