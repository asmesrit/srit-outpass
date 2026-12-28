"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getLastOwnChange } from "@/lib/ownChanges";
import type { RefreshView } from "@/lib/refreshViews";

// A phone or tab coming back into view fires more than one event at once.
const MIN_GAP_MS = 5000;

// What each page's data looked like when it was last on screen. Going back to a
// remembered page shows the same data again without asking the database, and
// this tells whether anything has changed since.
const lastSeen = new Map<string, { loadedAt: number; version: string | null; at: number }>();

export interface AutoRefreshProps {
  passId?: string;
  view?: RefreshView;
  intervalMs?: number;
}

/**
 * Keeps a page up to date while someone has it open. It asks the server
 * whether anything has changed (cheap, see src/app/api/changes) and
 * reloads the page's data only if so. It checks on a timer while the tab is
 * visible, and at once when the user comes back to it.
 *
 * Pass `passId` on a page about a single pass, so changes to other people's
 * passes don't reload it. Pass `view` on a page showing one of the shared lists,
 * so only changes to that list do. Without either, any change to any pass does.
 */
export function AutoRefreshClient({
  loadedAt,
  passId,
  view,
  intervalMs = passId ? 30_000 : 60_000,
}: AutoRefreshProps & {
  /** When the server made this page. The same value means the same data. */
  loadedAt: number;
}) {
  const router = useRouter();

  useEffect(() => {
    let lastCheckAt = 0;
    let stopped = false;
    const url = passId 
      ? `/api/changes?pass=${encodeURIComponent(passId)}`
      : view
        ? `/api/changes?view=${view}`
        : "/api/changes";
    // Two pages may watch the same list, each with its own data.
    const key = `${window.location.pathname}${window.location.search} ${url}`;
    const before = lastSeen.get(key);
    const isRemembered = before?.loadedAt === loadedAt;
    let version = isRemembered ? before.version : null;
    const remember = () => lastSeen.set(key, { loadedAt, version, at: Date.now() });
    if (isRemembered && getLastOwnChange() > before.at) router.refresh();
    remember();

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
        // A pass's version is the time it changed. Another server may answer
        // from slightly earlier; that isn't news.
        if (passId && version !== null && latest < version) return;
        if (version !== null && latest !== version) router.refresh();
        version = latest;
        remember();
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
  }, [router, loadedAt, passId, view, intervalMs]);

  return null;
}
