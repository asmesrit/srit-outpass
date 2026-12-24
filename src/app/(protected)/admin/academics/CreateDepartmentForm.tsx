"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createDepartment } from "@/lib/admin/setupActions";

const inputClassName =
  "mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export function CreateDepartmentForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [classes, setClasses] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await createDepartment({ name, classes });
      if (result.ok) {
        setName("");
        setClasses("");
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("Failed to add the department.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-3 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm sm:grid-cols-[1fr_2fr_auto] sm:items-end"
    >
      <label className="block text-sm font-medium text-text-primary">
        Department
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. CSE"
          className={inputClassName}
        />
      </label>
      <label className="block text-sm font-medium text-text-primary">
        Classes, separated by commas
        <input
          required
          value={classes}
          onChange={(e) => setClasses(e.target.value)}
          placeholder="e.g. CSE A, CSE B"
          className={inputClassName}
        />
      </label>
      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Adding…" : "Add Department"}
      </button>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-3"
        >
          {error}
        </p>
      )}
    </form>
  );
}
