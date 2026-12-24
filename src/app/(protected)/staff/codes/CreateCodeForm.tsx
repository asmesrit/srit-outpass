"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AccessCodeLimits } from "@/lib/accessCodes";
import { createAccessCode } from "@/lib/admin/accessCodeActions";
import { countOf } from "@/lib/names";

const UNITS = { minutes: 1, hours: 60, days: 24 * 60 };
type Unit = keyof typeof UNITS;

const ALL_BLOCKS = "all";

const fieldClassName =
  "mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export function CreateCodeForm({
  blocks,
  isAdmin,
  limits,
}: {
  blocks: { id: string; name: string }[];
  isAdmin: boolean;
  limits: AccessCodeLimits;
}) {
  const router = useRouter();
  const [block, setBlock] = useState(isAdmin ? ALL_BLOCKS : blocks[0]!.id);
  const [time, setTime] = useState(String(limits.startMinutes));
  const [unit, setUnit] = useState<Unit>("minutes");
  const [students, setStudents] = useState(String(limits.startStudents));
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsCreating(true);
    try {
      const result = await createAccessCode({
        hostelId: block === ALL_BLOCKS ? null : block,
        minutes: Number(time) * UNITS[unit],
        maxStudents: students.trim() ? Number(students) : null,
      });
      if (result.ok) router.refresh();
      else setError(result.error);
    } catch {
      setError("Failed to create the code.");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 gap-4 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm sm:grid-cols-3"
    >
      <div>
        <label htmlFor="block" className="block text-sm font-medium text-text-primary">
          Block
        </label>
        <select
          id="block"
          value={block}
          onChange={(e) => setBlock(e.target.value)}
          className={fieldClassName}
        >
          {isAdmin && <option value={ALL_BLOCKS}>All blocks</option>}
          {blocks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="time" className="block text-sm font-medium text-text-primary">
          Works for
        </label>
        <div className="flex gap-2">
          <input
            id="time"
            type="number"
            min={1}
            step={1}
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={fieldClassName}
          />
          <select
            aria-label="Unit of time"
            value={unit}
            onChange={(e) => setUnit(e.target.value as Unit)}
            className={fieldClassName}
          >
            <option value="minutes">minutes</option>
            <option value="hours">hours</option>
            {isAdmin && <option value="days">days</option>}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="students" className="block text-sm font-medium text-text-primary">
          Number of students
        </label>
        <input
          id="students"
          type="number"
          min={1}
          step={1}
          required={!isAdmin}
          value={students}
          onChange={(e) => setStudents(e.target.value)}
          placeholder={isAdmin ? "No limit" : undefined}
          className={fieldClassName}
        />
      </div>

      <p className="text-xs text-text-secondary sm:col-span-2 sm:self-center">
        {isAdmin
          ? `Up to ${countOf(limits.adminMaxDays, "day")}. Leave the number of students empty for no limit.`
          : `Up to ${countOf(limits.deputyMaxHours, "hour")} and ${countOf(limits.deputyMaxStudents, "student")}.`}
      </p>
      <button
        type="submit"
        disabled={isCreating}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isCreating ? "Creating…" : "Create Code"}
      </button>

      {error && (
        <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}
