"use client";

import { useState, useSyncExternalStore } from "react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

const DISMISSED_KEY = "srit-outpass-install-dismissed";

const neverChanges = () => () => {};
const wasDismissed = () => localStorage.getItem(DISMISSED_KEY) === "1";
const hiddenOnServer = () => true; // hidden until localStorage can be read, to avoid a flash

/** First-run banner shown at the top of every signed-in page until the app
 * is installed (or the user dismisses it) — after that, installing is still
 * always available from the profile page, just no longer pushed on every
 * visit. */
export function InstallBanner() {
  const { installed, ios, canPromptInstall, promptInstall } = useInstallPrompt();
  const dismissedBefore = useSyncExternalStore(neverChanges, wasDismissed, hiddenOnServer);
  const [dismissedNow, setDismissedNow] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (installed || dismissedBefore || dismissedNow) return null;
  if (!canPromptInstall && !ios) return null; // nothing we can offer on this browser

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissedNow(true);
  }

  async function handleInstall() {
    setInstalling(true);
    await promptInstall();
    setInstalling(false);
  }

  return (
    <div className="border-b border-primary-light/30 bg-primary">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <p className="text-sm text-white">
          <span className="font-medium">Install this app</span> for one-tap access from your home
          screen.
          {ios && !canPromptInstall && (
            <span className="text-white/80"> Tap the Share icon, then &quot;Add to Home Screen&quot;.</span>
          )}
        </p>
        <div className="flex items-center gap-2">
          {canPromptInstall && (
            <button
              type="button"
              onClick={handleInstall}
              disabled={installing}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-primary hover:bg-white/90 disabled:opacity-60"
            >
              {installing ? "Installing..." : "Install"}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
