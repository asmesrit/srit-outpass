"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { approveAsTutor } from "@/lib/outpass/wardenActions";

export function TutorQueueCard({ outpassId }: { outpassId: string }) {
  const reload = useReloadAfterChange();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"approved" | "rejected" | null>(null);

  function act(decision: "approved" | "rejected") {
    setError(null);
    startTransition(async () => {
      const result = await approveAsTutor(outpassId, decision);
      if (result.ok) {
        setDone(decision);
        reload();
      } else {
        setError(result.error);
      }
    });
  }

  if (done) {
    return (
      <p className="mt-4 text-sm font-medium text-text-secondary">
        {done === "approved"
          ? "Approved. The deputy warden can approve it once the parent is verified."
          : "Rejected."}
      </p>
    );
  }

  return (
    <div className="mt-4">
      {error && (
        <p className="mb-2 text-sm text-danger">
          {error}
          {error.toLowerCase().includes("signature") && (
            <>
              {" "}
              <Link href="/account/signature" className="font-semibold underline">
                Set it up now
              </Link>
              .
            </>
          )}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("approved")}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => act("rejected")}
          className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          Reject
        </button>
      </div>
    </div>
  );
}
