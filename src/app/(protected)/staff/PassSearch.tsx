"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/formatDate";
import { searchPasses, type FoundPass } from "@/lib/outpass/staffScan";

/** Finding a pass by typing, for when scanning isn't possible. */
export function PassSearch() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [found, setFound] = useState<FoundPass[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await searchPasses(text);
      setFound(result.ok ? result.passes : []);
      if (!result.ok) setError(result.error);
      else if (result.passes.length === 1) router.push(`/staff/pass/${result.passes[0]!.id}`);
    });
  }

  return (
    <div>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pass code, register number or name"
          placeholder="Pass code, register number or name"
          className="min-w-0 flex-1 rounded-md border border-surface-border bg-surface-card px-3 py-2.5 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
        >
          {isPending ? "Searching…" : "Search"}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {found.length > 1 && (
        <ul className="mt-3 space-y-2">
          {found.map((pass) => (
            <li key={pass.id}>
              <Link
                href={`/staff/pass/${pass.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card px-4 py-3 shadow-sm hover:border-primary/40"
              >
                <span>
                  <span className="block text-sm font-semibold text-text-primary">{pass.name}</span>
                  <span className="block text-xs text-text-secondary">
                    {pass.passCode} · Leaving {formatDateTime(pass.leavingDateTime)}
                  </span>
                </span>
                <StatusBadge status={pass.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
