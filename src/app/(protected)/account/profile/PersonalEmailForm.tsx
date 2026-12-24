"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPersonalEmail, setPersonalEmail } from "@/lib/auth/personalEmail";
import { proveGoogleAccount } from "@/lib/firebase/auth-helpers";

export function PersonalEmailForm({
  currentEmail,
  confirmation,
}: {
  currentEmail?: string;
  /** Whether Google sign-in works with it. Null for staff, who can't use that. */
  confirmation: "confirmed" | "unconfirmed" | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(currentEmail ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleConfirm() {
    setSaving(true);
    setMessage(null);
    try {
      const idToken = await proveGoogleAccount(currentEmail!);
      if (!idToken) {
        setMessage({ type: "error", text: "The Google window was closed. Please try again." });
        return;
      }
      const result = await confirmPersonalEmail(idToken);
      if (result.ok) {
        setMessage({ type: "success", text: "Confirmed. You can now sign in with Google using it." });
        router.refresh();
      } else {
        setMessage({ type: "error", text: result.error });
      }
    } catch {
      setMessage({ type: "error", text: "Could not confirm it. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const result = await setPersonalEmail(value);
      if (result.ok) {
        setMessage({ type: "success", text: `Personal email set to "${result.email}".` });
        router.refresh();
      } else {
        setMessage({ type: "error", text: result.error });
      }
    } catch {
      setMessage({ type: "error", text: "Something went wrong. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <p className="text-xs text-text-secondary">
        Add a personal email to sign in with instead of your college email.
        {confirmation && " Confirm it once, and Sign in with Google accepts it too."}
      </p>
      {message && (
        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            message.type === "success"
              ? "border-success/25 bg-success/10 text-success"
              : "border-danger/25 bg-danger/10 text-danger"
          }`}
        >
          {message.text}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[180px]">
          <label htmlFor="personalEmail" className="mb-1 block text-sm font-medium text-text-primary">
            Personal Email
          </label>
          <input
            id="personalEmail"
            type="email"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. you@gmail.com"
            className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !value.trim()}
          className="rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card disabled:opacity-50"
        >
          {saving ? "Saving..." : currentEmail ? "Update" : "Set Email"}
        </button>
      </div>
      {currentEmail && confirmation === "confirmed" && (
        <p className="text-sm text-success">
          Confirmed. You can sign in with Google using {currentEmail}.
        </p>
      )}
      {currentEmail && confirmation === "unconfirmed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-text-secondary">{currentEmail} is not confirmed yet.</p>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={saving}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
          >
            Confirm with Google
          </button>
        </div>
      )}
    </form>
  );
}
