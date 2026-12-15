"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setUsername } from "@/lib/auth/username";

export function UsernameForm({ currentUsername }: { currentUsername?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(currentUsername ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const result = await setUsername(value);
      if (result.ok) {
        setMessage({ type: "success", text: `Username set to "${result.username}".` });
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
        Optional — set a username to sign in with instead of your{" "}
        {currentUsername ? "register number/email/phone." : "register number, email, or phone."}{" "}
        Lowercase letters, numbers, dots, and underscores, 3-20 characters.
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
          <label htmlFor="username" className="mb-1 block text-sm font-medium text-text-primary">
            Username
          </label>
          <input
            id="username"
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. alex.cs"
            className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !value.trim()}
          className="rounded-md border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-card disabled:opacity-50"
        >
          {saving ? "Saving..." : currentUsername ? "Update" : "Set Username"}
        </button>
      </div>
    </form>
  );
}
