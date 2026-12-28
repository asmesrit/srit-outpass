"use client";

import { useState, useTransition } from "react";
import { requestParentPhoneChange } from "@/lib/auth/parentPhone";
import { useReloadAfterChange } from "@/lib/ownChanges";
import type { ParentPhoneRequest } from "@/lib/types";

/** The student asks for a new number; the associate warden decides. */
export function ParentPhoneForm({
  current,
  request,
}: {
  current?: string;
  request?: ParentPhoneRequest;
}) {
  const reload = useReloadAfterChange();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await requestParentPhoneChange(phone);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPhone("");
      reload();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p className="text-sm text-text-primary">
        Current number: <strong>{current || "none"}</strong>
      </p>
      <p className="text-xs text-text-secondary">
        Your warden calls this number to verify an outpass. A new number is used only after the
        associate warden accepts it.
      </p>
      {request?.status === "waiting" && (
        <p role="status" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-text-primary">
          <strong>{request.newPhone}</strong> is waiting for the associate warden.
        </p>
      )}
      {request?.status === "rejected" && (
        <p role="status" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          <strong>{request.newPhone}</strong> was not accepted. Please speak to the associate warden.
        </p>
      )}
      <div>
        <label htmlFor="newParentPhone" className="mb-1 block text-sm font-medium text-text-primary">
          New Number
        </label>
        <input
          id="newParentPhone"
          type="tel"
          required
          autoComplete="off"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary sm:w-64"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
      >
        {isPending ? "Sending…" : "Send to Associate Warden"}
      </button>
    </form>
  );
}
