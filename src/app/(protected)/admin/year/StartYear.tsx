"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  findStudentsToHold,
  previewNewYear,
  startNewYear,
  type YearPreview,
  type YearStudent,
} from "@/lib/year/actions";
import { runToEnd } from "./YearProgress";

const describe = (s: YearStudent) => `${s.name} (${s.registerNumber || "no number"}), year ${s.year}`;
const button =
  "rounded-md bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark disabled:opacity-60";

export function StartYear() {
  const router = useRouter();
  const [preview, setPreview] = useState<YearPreview | null>(null);
  const [held, setHeld] = useState<YearStudent[]>([]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<"checking" | "starting" | null>(null);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function handleCheck() {
    setBusy("checking");
    setError(null);
    try {
      const result = await previewNewYear();
      if (result.ok) {
        setPreview(result.preview);
        // They already belong to the new year. The admin can still take them off.
        setHeld(result.preview.newcomers);
        setTyped("");
      } else setError(result.error);
    } catch {
      setError("Could not check just now. Please try again.");
    }
    setBusy(null);
  }

  async function handleStart() {
    setBusy("starting");
    setError(null);
    try {
      const result = await startNewYear(held.map((s) => s.uid));
      if (!result.ok) {
        setError(result.error);
        setBusy(null);
        return;
      }
    } catch {
      setError("The connection was lost. Refresh the page to see how far it got.");
      setBusy(null);
      return;
    }
    const message = await runToEnd(setPosition);
    setError(message);
    setPreview(null);
    setBusy(null);
    router.refresh();
  }

  const heldIn = (year: YearStudent["year"]) => held.filter((s) => s.year === year).length;
  const moving = (year: YearStudent["year"]) => (preview ? preview.counts[year] - heldIn(year) : 0);

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-text-primary">Start a new academic year</h2>
      <div className="mt-3 space-y-5 rounded-lg border border-surface-border bg-surface-card p-5 text-sm text-text-primary shadow-sm">
        <ul className="list-disc space-y-1 pl-5">
          <li>Years 1, 2 and 3 move up one year, and their class tutors move with them.</li>
          <li>Year 4 students can no longer sign in. Their details are kept.</li>
          <li>Hostel blocks, floors and rooms stay the same.</li>
        </ul>
        <button type="button" onClick={handleCheck} disabled={busy !== null} className={button}>
          {busy === "checking" ? "Checking…" : preview ? "Check Again" : "Check First"}
        </button>

        {preview && (
          <>
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-surface-border text-left text-text-secondary">
                  <th className="py-2 font-medium">What happens</th>
                  <th className="py-2 text-right font-medium">Students</th>
                </tr>
              </thead>
              <tbody>
                {(["1", "2", "3"] as const).map((year) => (
                  <tr key={year} className="border-b border-surface-border">
                    <td className="py-2">
                      Year {year} to year {Number(year) + 1}
                    </td>
                    <td className="py-2 text-right">{moving(year)}</td>
                  </tr>
                ))}
                <tr className="border-b border-surface-border">
                  <td className="py-2">Year 4: login turned off</td>
                  <td className="py-2 text-right">{moving("4")}</td>
                </tr>
                <tr>
                  <td className="py-2">Kept in their present year</td>
                  <td className="py-2 text-right">{held.length}</td>
                </tr>
              </tbody>
            </table>

            {preview.outside.length > 0 && (
              <div className="rounded-md bg-warning/10 p-4">
                <p>
                  <strong>
                    {preview.outside.length}{" "}
                    {preview.outside.length === 1 ? "student is" : "students are"} still out.
                  </strong>{" "}
                  It is better to wait until they are back. The gate can still scan them in
                  afterwards.
                </p>
                <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5">
                  {preview.outside.map((s) => (
                    <li key={s.uid}>{describe(s)}</li>
                  ))}
                </ul>
              </div>
            )}
            {preview.waiting > 0 && (
              <p className="text-text-secondary">
                {preview.waiting} {preview.waiting === 1 ? "request is" : "requests are"} not
                finished yet. {preview.waiting === 1 ? "It is" : "They are"} kept, and will go to
                the right people for the new year.
              </p>
            )}
            {preview.imported > 0 && (
              <p className="text-text-secondary">
                {preview.imported} imported{" "}
                {preview.imported === 1 ? "student who hasn't" : "students who haven't"} signed in
                yet will move up too.
              </p>
            )}
            {preview.finalYearTutors > 0 && (
              <p className="text-text-secondary">
                {preview.finalYearTutors} year 4 tutor{" "}
                {preview.finalYearTutors === 1 ? "assignment ends" : "assignments end"}. Choose
                tutors for the new year 1 classes afterwards.
              </p>
            )}

            <HoldBack held={held} onChange={setHeld} disabled={busy !== null} />

            {preview.hasBackup ? (
              <div className="rounded-md bg-danger/10 p-4">
                <label className="font-medium">
                  Type {preview.label} to confirm
                  <input
                    id="confirm-year"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    disabled={busy !== null}
                    autoComplete="off"
                    className="mt-1 block w-40 rounded-md border border-surface-border bg-surface px-3 py-2"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={busy !== null || typed.trim() !== preview.label}
                  className="mt-3 rounded-md bg-danger px-4 py-2 font-semibold text-white disabled:opacity-60"
                >
                  {busy === "starting" ? `Working… ${position} done` : `Start ${preview.label}`}
                </button>
              </div>
            ) : (
              <p role="alert" className="rounded-md bg-danger/10 px-4 py-3 text-danger">
                A backup from the last 2 days is needed first. Check the Daily Backup page.
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function HoldBack({
  held,
  onChange,
  disabled,
}: {
  held: YearStudent[];
  onChange: (held: YearStudent[]) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<YearStudent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setError(null);
    setFound([]);
    try {
      const result = await findStudentsToHold(text);
      if (result.ok) setFound(result.students);
      else setError(result.error);
    } catch {
      setError("Could not search just now. Please try again.");
    }
    setSearching(false);
  }

  const isHeld = (s: YearStudent) => held.some((h) => h.uid === s.uid);
  return (
    <div>
      <h3 className="font-semibold">Keep some students in their present year</h3>
      <p className="mt-1 text-text-secondary">
        For example, someone repeating the year. First years added in the last 60 days are already
        listed, because they belong to the new year.
      </p>
      {held.length > 0 && (
        <ul className="mt-3 max-h-64 divide-y divide-surface-border overflow-y-auto">
          {held.map((s) => (
            <li key={s.uid} className="flex items-center justify-between gap-3 py-1.5">
              {describe(s)}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Move ${s.name} up after all`}
                onClick={() => onChange(held.filter((h) => h.uid !== s.uid))}
                className="font-medium text-danger hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleSearch} className="mt-3 flex flex-wrap gap-2">
        <input
          id="hold-search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Register number or name"
          placeholder="Register number or name"
          className="min-w-0 flex-1 rounded-md border border-surface-border bg-surface px-3 py-2"
        />
        <button type="submit" disabled={disabled || searching} className={button}>
          {searching ? "Finding…" : "Find"}
        </button>
      </form>
      {found.length > 0 && (
        <ul className="mt-2 divide-y divide-surface-border">
          {found.map((s) => (
            <li key={s.uid} className="flex items-center justify-between gap-3 py-1.5">
              {describe(s)}
              <button
                type="button"
                disabled={disabled || isHeld(s)}
                aria-label={`Keep ${s.name} in year ${s.year}`}
                onClick={() => onChange([...held, s])}
                className="font-medium text-primary hover:underline disabled:text-text-secondary disabled:no-underline"
              >
                {isHeld(s) ? "Kept" : "Keep"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
