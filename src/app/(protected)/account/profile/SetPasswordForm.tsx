"use client";

import { useState } from "react";
import { setPassword } from "@/lib/auth/setPassword";

export function SetPasswordForm() {
  const [password, setPasswordValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const result = await setPassword({ password });
    if (result.ok) {
      setMessage({ type: "success", text: "Password set. You can now sign in with it too." });
      setPasswordValue("");
    } else {
      setMessage({ type: "error", text: result.error });
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <p className="text-xs text-text-secondary">
        Optional — set a password so you can also sign in with your register number, email,
        phone, or username instead of Google every time.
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
        <div className="min-w-[180px] flex-1">
          <label htmlFor="newPassword" className="mb-1 block text-sm font-medium text-text-primary">
            New Password
          </label>
          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPasswordValue(e.target.value)}
            className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={saving || password.length < 6}
          className="rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card disabled:opacity-50"
        >
          {saving ? "Saving..." : "Set Password"}
        </button>
      </div>
    </form>
  );
}
