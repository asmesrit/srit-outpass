"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createHostel } from "@/lib/admin/setupActions";

export function CreateHostelForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [floors, setFloors] = useState("");
  const [type, setType] = useState<"boys" | "girls">("boys");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await createHostel({ name, type, floors });
      if (result.ok) {
        setName("");
        setFloors("");
        setType("boys");
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("Failed to add the block.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end"
    >
      <div className="flex-1">
        <label className="block text-sm font-medium text-text-primary">Block Name</label>
        <input
          required
          aria-label="Block name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Block A"
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="flex-1">
        <label className="block text-sm font-medium text-text-primary">
          Floors, separated by commas
        </label>
        <input
          aria-label="Floors"
          value={floors}
          onChange={(e) => setFloors(e.target.value)}
          placeholder="e.g. Ground, 1, 2, 3"
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Type</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "boys" | "girls")}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="boys">Boys</option>
          <option value="girls">Girls</option>
        </select>
      </div>

      {error && (
        <p
          role="alert"
          className="order-last w-full rounded-md bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Adding…" : "Add Block"}
      </button>
    </form>
  );
}
