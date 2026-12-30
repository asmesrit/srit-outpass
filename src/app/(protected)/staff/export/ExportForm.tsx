"use client";

import { useState } from "react";
import { readExportRange } from "@/lib/outpass/exportRange";

const input =
  "mt-1 w-full rounded-md border border-surface-border bg-surface-card px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none";

function daysBefore(day: string, count: number): string {
  return new Date(Date.parse(day) - count * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function ExportForm({ today }: { today: string }) {
  const monthStart = `${today.slice(0, 8)}01`;
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const choose = (start: string, end: string) => {
    setFrom(start);
    setTo(end);
    setMessage(null);
  };

  async function handleDownload(event: React.FormEvent) {
    event.preventDefault();
    const range = readExportRange(from, to);
    if (!range.ok) return setMessage({ ok: false, text: range.error });

    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/export?from=${from}&to=${to}`);
      if (!res.ok || !res.headers.get("content-type")?.startsWith("text/csv")) {
        const text = res.status === 400 ? await res.text() : "Couldn't make the file. Log in again and retry.";
        return setMessage({ ok: false, text });
      }
      const file = await res.arrayBuffer();
      // Every pass is one line, after the line of headings.
      const count = new Uint8Array(file).reduce((n, byte) => n + (byte === 10 ? 1 : 0), 0) - 1;
      if (count === 0) {
        return setMessage({ ok: false, text: "No passes between these dates." });
      }
      const url = URL.createObjectURL(new Blob([file], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `Outpass_${from}_to_${to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage({ ok: true, text: `Downloaded ${count} ${count === 1 ? "pass" : "passes"}.` });
    } catch {
      setMessage({ ok: false, text: "The download stopped before it finished. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  const presets = [
    { label: "Today", from: today, to: today },
    { label: "Last 7 days", from: daysBefore(today, 6), to: today },
    { label: "This month", from: monthStart, to: today },
  ];

  return (
    <form onSubmit={handleDownload}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-text-primary">
          Start date
          <input
            type="date"
            required
            value={from}
            onChange={(e) => choose(e.target.value, to)}
            className={input}
          />
        </label>
        <label className="text-sm font-medium text-text-primary">
          End date
          <input
            type="date"
            required
            value={to}
            onChange={(e) => choose(from, e.target.value)}
            className={input}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => choose(p.from, p.to)}
            className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-text-secondary transition hover:text-primary"
          >
            {p.label}
          </button>
        ))}
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-5 w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60 sm:w-auto"
      >
        {busy ? "Preparing the file..." : "Download CSV"}
      </button>

      {message && (
        <p role="status" className={`mt-3 text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
