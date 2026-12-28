"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { approveAsAssociateWarden, approveAsDeputyWarden } from "@/lib/outpass/wardenActions";
import { useReloadAfterChange } from "@/lib/ownChanges";
import type { UserRole } from "@/lib/types";

export function ApproveAction({
  outpassId,
  role,
  disabled,
  withRemarks = false,
}: {
  outpassId: string;
  role: UserRole;
  disabled: boolean;
  /** The leave form has a place for the deputy warden's remarks. */
  withRemarks?: boolean;
}) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [remarks, setRemarks] = useState("");

  function submit() {
    setError(null);
    startTransition(async () => {
      const result =
        role === "chief_warden"
          ? await approveAsAssociateWarden(outpassId)
          : await approveAsDeputyWarden(outpassId, remarks);

      if (result.ok) {
        setDone(true);
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  if (done) {
    return (
      <p className="mt-4 text-sm font-semibold text-success">
        Signed and approved. {role === "chief_warden" && "Pass issued."}
      </p>
    );
  }

  return (
    <div className="mt-4">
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
      {withRemarks && (
        <label className="mb-3 block text-sm font-medium text-text-primary">
          Remarks <span className="font-normal text-text-secondary">(optional)</span>
          <input
            maxLength={300}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="mt-1 w-full rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </label>
      )}
      <button
        type="button"
        disabled={disabled || isPending}
        onClick={submit}
        className="rounded-md bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        Sign &amp; Approve
      </button>
    </div>
  );
}
