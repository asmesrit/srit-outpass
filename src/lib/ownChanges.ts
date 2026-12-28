"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

// Pages are remembered for a while after leaving them (see staleTimes in
// next.config.ts). Anything this person changes makes the remembered copies
// out of date, so AutoRefresh compares against this when one is shown again.
let lastOwnChange = 0;
export const getLastOwnChange = () => lastOwnChange;

/** Returns a function to call after a successful change: reloads what's shown. */
export function useReloadAfterChange(): () => void {
  const router = useRouter();
  return useCallback(() => {
    lastOwnChange = Date.now();
    router.refresh();
  }, [router]);
}
