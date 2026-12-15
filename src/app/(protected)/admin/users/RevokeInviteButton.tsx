"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { revokeStaffInvite } from "@/lib/admin/actions";

export function RevokeInviteButton({ email }: { email: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="text-right">
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await revokeStaffInvite(email);
            if (result.ok) {
              router.refresh();
            } else {
              setError(result.error);
            }
          })
        }
        className="text-xs font-semibold text-danger hover:underline disabled:opacity-60"
      >
        {isPending ? "Revoking…" : "Revoke"}
      </button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
