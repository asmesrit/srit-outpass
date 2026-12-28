"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { moveOldSignatures } from "@/lib/admin/storage";
import type { StorageSummary } from "@/lib/storageEstimate";

const MB = 1024 * 1024;

/** How full the free database is, and a button to shrink older records. */
export function StorageSection({
  summary,
  usageUrl,
}: {
  summary: StorageSummary;
  usageUrl: string;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [moved, setMoved] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const percent = (summary.estimatedBytes / summary.freeBytes) * 100;
  const usedMb = Math.max(1, Math.round(summary.estimatedBytes / MB));
  const isHigh = percent >= 80;

  async function handleFreeUp() {
    setError(null);
    setMoved(0);
    setRunning(true);
    try {
      let done = false;
      while (!done) {
        const result = await moveOldSignatures();
        if (!result.ok) {
          setError(result.error);
          break;
        }
        setMoved((count) => count + result.moved);
        done = result.done;
      }
    } catch {
      setError("The connection was lost. Press the button again to continue.");
    } finally {
      setRunning(false);
      router.refresh();
    }
  }

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-text-primary">Storage</h2>
      <div className="mt-3 space-y-4 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-medium text-text-primary">
              About {usedMb.toLocaleString("en-IN")} MB of 1,024 MB used
            </span>
            <span className={isHigh ? "font-semibold text-danger" : "text-text-secondary"}>
              {percent < 1 ? "Less than 1" : Math.round(percent)}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
            <div
              className={`h-full rounded-full ${isHigh ? "bg-danger" : "bg-primary"}`}
              style={{ width: `${Math.min(100, Math.max(1, percent))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-text-secondary">
            {summary.passes.toLocaleString("en-IN")} passes and{" "}
            {summary.users.toLocaleString("en-IN")} accounts. This is an estimate. For exact
            storage and today&apos;s database reads, open{" "}
            <a
              href={usageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary hover:underline"
            >
              Firebase usage
            </a>
            .
          </p>
        </div>

        {(summary.oldSignatures > 0 || running || error || moved > 0) && (
          <div className="border-t border-surface-border pt-4">
            {summary.oldSignatures > 0 && (
              <p className="text-sm text-text-primary">
                {summary.oldSignatures.toLocaleString("en-IN")} older records hold their own
                copies of signature images. Storing each signature only once frees up space.
                Passes and signatures stay as they are.
              </p>
            )}
            {(summary.oldSignatures > 0 || running) && (
              <button
                type="button"
                onClick={handleFreeUp}
                disabled={running}
                className="mt-3 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
              >
                {running ? `Working… ${moved} done` : "Free up space"}
              </button>
            )}
            {!running && !error && moved > 0 && (
              <p role="status" className="text-sm text-success">
                {moved.toLocaleString("en-IN")} records updated.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
