"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createWardenAssignment } from "@/lib/admin/actions";
import type { AcademicYear, Hostel } from "@/lib/types";

type WardenLevel = "deputy_warden" | "chief_warden";
type WardenOption = { uid: string; name: string; levels: WardenLevel[] };

const YEAR_OPTIONS: (AcademicYear | "all")[] = ["1", "2", "3", "4", "all"];

export function CreateWardenAssignmentForm({
  hostels,
  wardens,
}: {
  hostels: Hostel[];
  wardens: WardenOption[];
}) {
  const router = useRouter();
  const [wardenUid, setWardenUid] = useState(wardens[0]?.uid ?? "");
  const [hostelId, setHostelId] = useState(hostels[0]?.id ?? "");
  const [year, setYear] = useState<AcademicYear | "all">("all");
  const [level, setLevel] = useState<WardenLevel>(wardens[0]?.levels[0] ?? "deputy_warden");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedWarden = wardens.find((w) => w.uid === wardenUid);
  // A warden holding both levels can be assigned as either — default/limit
  // the level dropdown to levels this specific warden actually has.
  const availableLevels = selectedWarden?.levels ?? [];

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!wardenUid || !hostelId || !selectedWarden) {
      setError("Select a warden and a hostel.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createWardenAssignment({
        wardenUid,
        hostelId,
        year,
        level,
      });
      if (result.ok) {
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

  if (wardens.length === 0 || hostels.length === 0) {
    return (
      <p className="rounded-lg border border-surface-border bg-surface-card p-4 text-sm text-text-secondary shadow-sm">
        {hostels.length === 0
          ? "Add a hostel before creating warden assignments."
          : "No deputy_warden / chief_warden accounts exist yet — create one on the Accounts page first."}
      </p>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 gap-3 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm sm:grid-cols-5 sm:items-end"
    >
      <div>
        <label className="block text-sm font-medium text-text-primary">Warden</label>
        <select
          value={wardenUid}
          onChange={(e) => {
            const warden = wardens.find((w) => w.uid === e.target.value);
            setWardenUid(e.target.value);
            if (warden && !warden.levels.includes(level)) {
              setLevel(warden.levels[0] ?? "deputy_warden");
            }
          }}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {wardens.map((w) => (
            <option key={w.uid} value={w.uid}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Level</label>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value as WardenLevel)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {(availableLevels.length > 0 ? availableLevels : ["deputy_warden", "chief_warden"]).map(
            (lvl) => (
              <option key={lvl} value={lvl}>
                {lvl === "chief_warden" ? "Chief Warden" : "Deputy Warden"}
              </option>
            )
          )}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Hostel</label>
        <select
          value={hostelId}
          onChange={(e) => setHostelId(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {hostels.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Year</label>
        <select
          value={year}
          onChange={(e) => setYear(e.target.value as AcademicYear | "all")}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>
              {y === "all" ? "All Years" : `Year ${y}`}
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
        <p className="sm:col-span-5 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
