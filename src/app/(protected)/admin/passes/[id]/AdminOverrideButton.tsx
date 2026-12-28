"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { adminOverrideApprove } from "@/lib/outpass/adminActions";

export function AdminOverrideButton({
  outpassId,
  disabled,
}: {
  outpassId: string;
  disabled: boolean;
}) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await adminOverrideApprove(outpassId);
      if (result.ok) {
        setDone(true);
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  if (done) {
    return <p className="text-sm font-semibold text-success">Pass issued.</p>;
  }

  return (
    <div>
      {error && (
        <p className="mb-2 text-sm text-danger">
          {error}{" "}
          {error.toLowerCase().includes("signature") && (
            <Link href="/account/signature" className="font-semibold underline">
              Set up your signature
            </Link>
          )}
        </p>
      )}
      <button
        type="button"
        disabled={disabled || isPending}
        onClick={submit}
        className="rounded-md bg-danger px-5 py-3 text-sm font-semibold text-white hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Approving…" : "Fast-Track Approve (Admin Override)"}
      </button>
      <p className="mt-1 text-xs text-text-secondary">
        Skips any remaining steps and issues the pass immediately, attributing them to you.
      </p>
    </div>
  );
}
