"use client";

import { useState, useTransition } from "react";
import { decideParentPhoneChange } from "@/lib/auth/parentPhone";
import type { PhoneChange } from "@/lib/auth/parentPhoneRequests";
import { formatDateTime } from "@/lib/formatDate";
import { useReloadAfterChange } from "@/lib/ownChanges";

/** Students asking for a new parent's number, for the associate warden and the admin. */
export function PhoneChanges({ changes }: { changes: PhoneChange[] }) {
  const reload = useReloadAfterChange();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function decide(change: PhoneChange, accept: boolean) {
    setMessage(null);
    startTransition(async () => {
      const result = await decideParentPhoneChange(change.uid, change.requestedAt, accept);
      setMessage(
        result.ok
          ? { ok: true, text: `${accept ? "Accepted" : "Rejected"} the new number of ${change.name}.` }
          : { ok: false, text: result.error }
      );
      if (result.ok) reload();
    });
  }

  return (
    <section
      aria-label="Parent Phone Changes"
      className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">Parent Phone Changes</h2>
          <p className="text-xs text-text-secondary">
            Call the old number to check before accepting a new one.
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
          {changes.length}
        </span>
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-3 text-sm ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}
        </p>
      )}
      {changes.length > 0 && (
        <ul className="mt-4 divide-y divide-surface-border">
          {changes.map((change) => (
            <li key={change.uid} className="py-3">
              <p className="text-sm font-medium text-text-primary">{change.name}</p>
              <p className="text-xs text-text-secondary">
                {change.details} · Asked {formatDateTime(change.requestedAt)}
              </p>
              <p className="mt-1 text-sm text-text-primary">
                Old: <Phone number={change.oldPhone} /> · New: <Phone number={change.newPhone} />
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  aria-label={`Accept the new number of ${change.name}`}
                  disabled={isPending}
                  onClick={() => decide(change, true)}
                  className="rounded-md bg-success px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Accept
                </button>
                <button
                  type="button"
                  aria-label={`Reject the new number of ${change.name}`}
                  disabled={isPending}
                  onClick={() => decide(change, false)}
                  className="rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-60"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Phone({ number }: { number: string }) {
  if (!number) return <>none</>;
  return (
    <a href={`tel:${number}`} className="font-semibold text-primary hover:underline">
      {number}
    </a>
  );
}
