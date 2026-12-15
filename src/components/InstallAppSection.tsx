"use client";

import { useState } from "react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

/** Always-available "Install App" control for the profile page — unlike the
 * dashboard banner, this never hides itself (beyond reflecting the real
 * installed state), since a user may want to install it again on a second
 * device. */
export function InstallAppSection() {
  const { installed, ios, canPromptInstall, promptInstall } = useInstallPrompt();
  const [installing, setInstalling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleInstall() {
    setInstalling(true);
    const outcome = await promptInstall();
    if (outcome === "dismissed") {
      setMessage("Installation was cancelled.");
    }
    setInstalling(false);
  }

  if (installed) {
    return (
      <div className="flex items-center gap-2 text-sm text-success">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Installed on this device
      </div>
    );
  }

  if (canPromptInstall) {
    return (
      <div>
        <button
          type="button"
          onClick={handleInstall}
          disabled={installing}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
        >
          {installing ? "Installing..." : "Install App"}
        </button>
        {message && <p className="mt-2 text-xs text-text-secondary">{message}</p>}
      </div>
    );
  }

  if (ios) {
    return (
      <p className="text-sm text-text-secondary">
        On iPhone/iPad: tap the <span className="font-medium text-text-primary">Share</span> icon
        in Safari, then <span className="font-medium text-text-primary">&quot;Add to Home Screen&quot;</span>.
      </p>
    );
  }

  return (
    <p className="text-sm text-text-secondary">
      Your browser doesn&apos;t support installing this app directly — try opening this page in
      Chrome or Edge.
    </p>
  );
}
