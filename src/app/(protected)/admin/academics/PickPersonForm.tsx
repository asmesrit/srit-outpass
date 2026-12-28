"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/admin/result";

export interface Person {
  uid: string;
  name: string;
}

/** Chooses one person from a list and saves it. */
export function PickPersonForm({
  action,
  label,
  people,
  current,
  button,
}: {
  /** A server action with everything but the person already bound. */
  action: (uid: string) => Promise<ActionResult>;
  label: string;
  people: Person[];
  /** The person saved now. Leave out for a list that people are added to. */
  current?: string;
  button: string;
}) {
  const router = useRouter();
  const [uid, setUid] = useState(current ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isList = current === undefined;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await action(uid);
      if (result.ok) {
        if (isList) setUid("");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex gap-2">
        <select
          aria-label={label}
          required={isList}
          value={uid}
          onChange={(e) => setUid(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-surface-border bg-surface px-3 py-1.5 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">{isList ? "Choose a name" : "Not chosen"}</option>
          {people.map((p) => (
            <option key={p.uid} value={p.uid}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          aria-label={`${button}: ${label}`}
          disabled={isPending || (isList ? !uid : uid === current)}
          className="shrink-0 rounded-md border border-primary px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:opacity-60"
        >
          {isPending ? "Saving…" : button}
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
