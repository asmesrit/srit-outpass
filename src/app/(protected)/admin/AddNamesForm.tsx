"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/admin/result";

/** One box for adding several names at once, separated by commas. */
export function AddNamesForm({
  action,
  label,
  placeholder,
}: {
  /** A server action with everything but the typed text already bound. */
  action: (text: string) => Promise<ActionResult>;
  label: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await action(text);
      if (result.ok) {
        setText("");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3">
      <div className="flex gap-2">
        <input
          required
          aria-label={label}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-md border border-surface-border bg-surface px-3 py-1.5 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={isPending}
          className="shrink-0 rounded-md border border-primary px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:opacity-60"
        >
          {isPending ? "Adding…" : label}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
