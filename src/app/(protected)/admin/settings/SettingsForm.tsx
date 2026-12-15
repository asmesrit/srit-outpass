"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateAppSettings } from "@/lib/admin/actions";
import type { AppSettings } from "@/lib/types";

export function SettingsForm({ initial }: { initial: AppSettings }) {
  const router = useRouter();
  const [currentPhase, setCurrentPhase] = useState<1 | 2 | 3>(initial.currentPhase);
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(
    initial.slotDurationMinutes
  );
  const [whatsappVerificationEnabled, setWhatsappVerificationEnabled] = useState(
    initial.whatsappVerificationEnabled
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setIsSubmitting(true);
    try {
      const result = await updateAppSettings({
        currentPhase,
        slotDurationMinutes,
        whatsappVerificationEnabled,
      });
      if (result.ok) {
        setSuccess(true);
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("Failed to save settings.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
    >
      <div>
        <label className="block text-sm font-medium text-text-primary">Current Phase</label>
        <select
          value={currentPhase}
          onChange={(e) => setCurrentPhase(Number(e.target.value) as 1 | 2 | 3)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value={1}>Phase 1 — Manual parent verification (live)</option>
          <option value={2}>
            Phase 2 — not yet built — reserved for future rollout
          </option>
          <option value={3}>
            Phase 3 — not yet built — reserved for future rollout
          </option>
        </select>
        <p className="mt-1 text-xs text-text-secondary">
          Only Phase 1 functionality exists right now. Selecting Phase 2 or 3 will not
          change app behavior until that work is built.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">
          Slot Duration (minutes)
        </label>
        <input
          type="number"
          min={1}
          required
          value={slotDurationMinutes}
          onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:w-48"
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          id="whatsapp"
          type="checkbox"
          checked={whatsappVerificationEnabled}
          onChange={(e) => setWhatsappVerificationEnabled(e.target.checked)}
          className="h-4 w-4 rounded border-surface-border text-primary focus:ring-primary"
        />
        <label htmlFor="whatsapp" className="text-sm text-text-primary">
          Enable WhatsApp verification{" "}
          <span className="text-text-secondary">
            (not yet functional — reserved for future rollout)
          </span>
        </label>
      </div>

      {error && (
        <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>
      )}
      {success && (
        <p className="rounded-md bg-success/10 px-3 py-2 text-sm text-success">
          Settings saved.
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Saving…" : "Save Settings"}
      </button>
    </form>
  );
}
