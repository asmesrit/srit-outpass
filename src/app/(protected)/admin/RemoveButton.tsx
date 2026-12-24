"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/admin/result";

/** Runs a remove (or stop) action and shows why, if it was refused. */
export function RemoveButton({
  action,
  describe,
  confirmText,
  label = "Remove",
}: {
  /** A server action with its arguments already bound. */
  action: () => Promise<ActionResult>;
  /** What the button removes, for screen readers, e.g. "Remove floor 1". */
  describe: string;
  confirmText?: string;
  label?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="text-right">
      <button
        type="button"
        aria-label={describe}
        disabled={isPending}
        onClick={handleClick}
        className="rounded-md px-2 py-1 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-60"
      >
        {label}
      </button>
      {error && (
        <p role="alert" className="mt-1 max-w-60 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
