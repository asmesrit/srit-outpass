"use client";

import { useEffect, useState } from "react";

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

export const INSTALLED_STORAGE_KEY = "srit-outpass-installed";

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone() || localStorage.getItem(INSTALLED_STORAGE_KEY) === "1");
    setIos(isIOS());

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    function handleAppInstalled() {
      localStorage.setItem(INSTALLED_STORAGE_KEY, "1");
      setInstalled(true);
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
      localStorage.setItem(INSTALLED_STORAGE_KEY, "1");
      setInstalled(true);
    }
    setDeferredPrompt(null);
    return outcome;
  }

  return {
    /** True once we know the app is already installed/running standalone, or the user has installed it before on this device. */
    installed,
    /** True on iOS, where there's no native prompt — show "Add to Home Screen" instructions instead. */
    ios,
    /** True once Chrome/Edge/Android has actually offered us an install prompt to trigger. */
    canPromptInstall: deferredPrompt !== null,
    promptInstall,
  };
}
