"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUserActive } from "@/lib/admin/actions";

export function ActiveToggle({ uid, active }: { uid: string; active: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await setUserActive(uid, !active);
            if (result.ok) {
              router.refresh();
            } else {
              setError(result.error);
            }
          })
        }
        className={
          active
            ? "rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success transition hover:bg-success/25 disabled:opacity-60"
            : "rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-danger transition hover:bg-danger/25 disabled:opacity-60"
        }
      >
        {active ? "Active" : "Inactive"}
      </button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
