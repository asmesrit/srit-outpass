"use client";

import { useRef, useState, useTransition } from "react";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { recordGateScan } from "@/lib/outpass/securityActions";

type Result = { kind: "success" | "error"; text: string } | null;

/**
 * Single-purpose, large-touch-target gate scanning UI. Optimized for a
 * guard processing many students back-to-back: one input, two big buttons,
 * a big colored banner, then the input clears and refocuses immediately —
 * not a form you deliberate over.
 */
export function GateScanForm() {
  const reload = useReloadAfterChange();
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = (direction: "exit" | "entry") => {
    const value = code.trim();
    if (!value) {
      setResult({ kind: "error", text: "Enter a pass code first." });
      inputRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const res = await recordGateScan(value, direction);
      if (res.ok) {
        reload();
        setResult({
          kind: "success",
          text: `${res.message}: ${res.studentName}`,
        });
      } else {
        setResult({ kind: "error", text: res.error });
      }
      setCode("");
      inputRef.current?.focus();
    });
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit("exit");
        }}
        placeholder="Scan or type pass code (e.g. SRIT-2026-000482)"
        className="w-full rounded-lg border border-surface-border bg-surface px-4 py-4 text-lg font-semibold tracking-wide text-text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
        disabled={isPending}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => submit("exit")}
          disabled={isPending}
          className="rounded-lg bg-danger px-6 py-6 text-xl font-bold text-white transition hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Record Exit
        </button>
        <button
          type="button"
          onClick={() => submit("entry")}
          disabled={isPending}
          className="rounded-lg bg-success px-6 py-6 text-xl font-bold text-white transition hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Record Entry
        </button>
      </div>

      {result && (
        <div
          className={
            result.kind === "success"
              ? "rounded-lg bg-success/15 px-4 py-4 text-center text-lg font-semibold text-success"
              : "rounded-lg bg-danger/15 px-4 py-4 text-center text-lg font-semibold text-danger"
          }
        >
          {result.text}
        </div>
      )}
    </div>
  );
}
