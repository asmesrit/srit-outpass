"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createTutorAssignment } from "@/lib/admin/setupActions";
import { ClassOptions } from "@/components/ClassOptions";
import type { AcademicYear, Department } from "@/lib/types";

const YEAR_OPTIONS: AcademicYear[] = ["1", "2", "3", "4"];

export function CreateTutorAssignmentForm({
  tutors,
  departments,
}: {
  tutors: { uid: string; name: string }[];
  departments: Department[];
}) {
  const router = useRouter();
  const [tutorUid, setTutorUid] = useState(tutors[0]?.uid ?? "");
  const [className, setClassName] = useState("");
  const [year, setYear] = useState<AcademicYear>("1");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!tutorUid || !className) {
      setError("Select a tutor and a class.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createTutorAssignment({ tutorUid, className, year });
      if (result.ok) {
        setClassName("");
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("Failed to create assignment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (tutors.length === 0) {
    return (
      <p className="rounded-lg border border-surface-border bg-surface-card p-4 text-sm text-text-secondary shadow-sm">
        No tutor accounts exist yet — invite or create one on the Accounts page first.
      </p>
    );
  }

  if (!departments.some((d) => d.classes.length > 0)) {
    return (
      <p className="rounded-lg border border-surface-border bg-surface-card p-4 text-sm text-text-secondary shadow-sm">
        Add a department and its classes above before assigning tutors.
      </p>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 gap-3 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm sm:grid-cols-4 sm:items-end"
    >
      <div>
        <label className="block text-sm font-medium text-text-primary">Tutor</label>
        <select
          aria-label="Tutor"
          value={tutorUid}
          onChange={(e) => setTutorUid(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {tutors.map((t) => (
            <option key={t.uid} value={t.uid}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Class</label>
        <select
          aria-label="Class"
          value={className}
          onChange={(e) => setClassName(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="" disabled>
            Select a class
          </option>
          <ClassOptions departments={departments} />
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Year</label>
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => setYear(e.target.value as AcademicYear)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
      </div>

      <div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Adding…" : "Add Assignment"}
        </button>
      </div>

      {error && (
        <p className="sm:col-span-4 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
