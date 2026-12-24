"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AccessCodeLimits } from "@/lib/accessCodes";
import { updateCodeLimits } from "@/lib/admin/accessCodeActions";

const FIELDS: { key: keyof AccessCodeLimits; label: string }[] = [
  { key: "startMinutes", label: "Usual time (minutes)" },
  { key: "startStudents", label: "Usual number of students" },
  { key: "deputyMaxHours", label: "Longest for deputy wardens (hours)" },
  { key: "deputyMaxStudents", label: "Most students for deputy wardens" },
  { key: "adminMaxDays", label: "Longest for admins (days)" },
];

export function CodeLimitsForm({ initial }: { initial: AccessCodeLimits }) {
  const router = useRouter();
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(FIELDS.map(({ key }) => [key, String(initial[key])])) as Record<
        keyof AccessCodeLimits,
        string
      >
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setIsSaving(true);
    try {
      const result = await updateCodeLimits(
        Object.fromEntries(
          FIELDS.map(({ key }) => [key, Number(values[key])])
        ) as unknown as AccessCodeLimits
      );
      setMessage(
        result.ok ? { ok: true, text: "Limits saved." } : { ok: false, text: result.error }
      );
      if (result.ok) router.refresh();
    } catch {
      setMessage({ ok: false, text: "Failed to save the limits." });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map(({ key, label }) => (
          <div key={key}>
            <label htmlFor={key} className="block text-sm font-medium text-text-primary">
              {label}
            </label>
            <input
              id={key}
              type="number"
              min={1}
              step={1}
              required
              value={values[key]}
              onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
              className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-text-secondary">
        Admins can create codes with no student limit.
      </p>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-md px-3 py-2 text-sm ${
            message.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          }`}
        >
          {message.text}
        </p>
      )}

      <button
        type="submit"
        disabled={isSaving}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSaving ? "Saving…" : "Save Limits"}
      </button>
    </form>
  );
}
