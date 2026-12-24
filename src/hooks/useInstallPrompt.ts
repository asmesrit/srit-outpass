"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// Chrome/Edge/Android fire `beforeinstallprompt` and give us a `prompt()`
// method; Safari (iOS/macOS) never fires it at all, so "can we show a
// native install button" and "is this iOS" are two separate questions the
// UI needs to answer differently (native button vs. "tap Share..." text).
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS Safari's own (non-standard) flag for "launched from home screen".
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !("MSStream" in window);
}

// These never change while a page is open, so there is nothing to subscribe to.
const neverChanges = () => () => {};
const falseOnServer = () => false;

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  // "installed" is deliberately re-derived live on every page load from
  // matchMedia, never persisted to localStorage — there's no browser event
  // for uninstallation, so a persisted "yes, installed" flag would keep
  // reporting installed forever even after the user actually uninstalled
  // it. `justInstalled` only covers the current tab's session, to give
  // instant feedback right after a successful install before the browser
  // would otherwise reflect display-mode: standalone (which only applies
  // once launched from the home screen icon, not in the tab where Install
  // was clicked).
  const standalone = useSyncExternalStore(neverChanges, isStandalone, falseOnServer);
  const [justInstalled, setJustInstalled] = useState(false);
  const ios = useSyncExternalStore(neverChanges, isIOS, falseOnServer);

  useEffect(() => {
    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    function handleAppInstalled() {
      setJustInstalled(true);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
    if (!deferredPrompt) return "unavailable";
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setJustInstalled(true);
    }
    setDeferredPrompt(null);
    return outcome;
  }

  return {
    /** True if this page is currently running standalone (launched from an
     * install), or was just installed in this same tab/session. Always
     * re-checked live — never trust a stale "installed" flag, since
     * there's no way to detect uninstallation after the fact. */
    installed: standalone || justInstalled,
    /** True on iOS, where there's no native prompt — show "Add to Home Screen" instructions instead. */
    ios,
    /** True once Chrome/Edge/Android has actually offered us an install prompt to trigger. */
    canPromptInstall: deferredPrompt !== null,
    promptInstall,
  };
}
