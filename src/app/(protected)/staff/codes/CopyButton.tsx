"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Couldn't copy");
    }
    setTimeout(() => setLabel("Copy"), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-md border border-surface-border px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-surface"
    >
      {label}
    </button>
  );
}
