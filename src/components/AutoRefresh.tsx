"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// A phone or tab coming back into view fires more than one event at once.
const MIN_GAP_MS = 5000;

/**
 * Keeps a page up to date while someone has it open. It asks the server
 * whether anything has changed (one cheap read, see src/app/api/changes) and
 * reloads the page's data only if so. It checks on a timer while the tab is
 * visible, and at once when the user comes back to it.
 *
 * Pass `passId` on a page about a single pass, so changes to other people's
 * passes don't reload it.
 */
export function AutoRefresh({
  passId,
  intervalMs = passId ? 30_000 : 60_000,
}: {
  passId?: string;
  intervalMs?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    let version: string | null = null;
    let lastCheckAt = 0;
    let stopped = false;
    const url = passId ? `/api/changes?pass=${encodeURIComponent(passId)}` : "/api/changes";

    async function check() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheckAt < MIN_GAP_MS) return;
      lastCheckAt = Date.now();
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (stopped) return;
        if (response.status === 401) {
          // Session over: reloading sends the user to the login page.
          router.refresh();
          return;
        }
        if (!response.ok) return;
        const latest = ((await response.json()) as { version: string }).version;
        if (stopped) return;
        if (version !== null && latest !== version) router.refresh();
        version = latest;
      } catch {
        // Offline for a moment; the next check will catch up.
      }
    }

    void check();
    const interval = setInterval(check, intervalMs);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);

    return () => {
      stopped = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [router, passId, intervalMs]);

  return null;
}
