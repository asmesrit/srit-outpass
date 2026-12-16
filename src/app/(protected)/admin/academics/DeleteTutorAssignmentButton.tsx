"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteTutorAssignment } from "@/lib/admin/actions";

export function DeleteTutorAssignmentButton({ id }: { id: string }) {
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
            const result = await deleteTutorAssignment(id);
            if (result.ok) {
              router.refresh();
            } else {
              setError(result.error);
            }
          })
        }
        className="rounded-md px-2 py-1 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-60"
      >
        Remove
      </button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
