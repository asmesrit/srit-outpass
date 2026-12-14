"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { approveAsChiefWarden, approveAsDeputyWarden } from "@/lib/outpass/wardenActions";
import type { UserRole } from "@/lib/types";

export function ApproveAction({
  outpassId,
  role,
  disabled,
}: {
  outpassId: string;
  role: UserRole;
  disabled: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        if (role === "chief_warden") {
          await approveAsChiefWarden(outpassId);
        } else {
          await approveAsDeputyWarden(outpassId);
        }
        setDone(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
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
