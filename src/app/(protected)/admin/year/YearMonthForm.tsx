"use client";

import { useState } from "react";
import { MONTH_NAMES } from "@/lib/year/academicYear";
import { setYearMonth } from "@/lib/year/actions";

export function YearMonthForm({ month }: { month: number }) {
  const [value, setValue] = useState(month);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleChange(next: number) {
    setSaving(true);
    setMessage(null);
    try {
      const result = await setYearMonth(next);
      if (result.ok) setValue(next);
      setMessage(result.ok ? { ok: true, text: "Saved." } : { ok: false, text: result.error });
    } catch {
      setMessage({ ok: false, text: "Could not save just now. Please try again." });
    }
    setSaving(false);
  }

  return (
    <div className="mt-3 rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm">
      <label className="font-medium text-text-primary">
        Remind the admins every day from the 1st of
        <select
          value={value}
          disabled={saving}
          onChange={(e) => handleChange(Number(e.target.value))}
          className="mt-1 block rounded-md border border-surface-border bg-surface px-3 py-2"
        >
          {MONTH_NAMES.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-text-secondary">
        This is only a reminder. Nothing changes until an admin presses the button.
      </p>
      {message && (
        <p role="status" className={`mt-2 ${message.ok ? "text-success" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
