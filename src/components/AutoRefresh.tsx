"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Drop this into any Server Component page that tends to go stale (a
 * warden/tutor queue, the print shop queue, a pass detail page someone else
 * is approving) — it quietly re-runs the page's data fetch every
 * `intervalMs` via `router.refresh()`, and immediately again whenever the
 * tab regains focus/visibility. No client-side Firestore reads are
 * involved; this just re-triggers the same server-rendered fetch the page
 * already does on a normal navigation, so the data source and security
 * model are unchanged — it only removes the need to hit the browser's
 * refresh button by hand.
 */
export function AutoRefresh({ intervalMs = 10000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const interval = setInterval(() => router.refresh(), intervalMs);

    function onVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [router, intervalMs]);

  return null;
}
