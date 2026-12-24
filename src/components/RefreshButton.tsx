"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

/** Shows what has changed since the page was opened. */
export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
      className="text-sm font-medium text-primary hover:underline disabled:opacity-60"
    >
      {isPending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
