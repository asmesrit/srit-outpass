"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { FutureTimeInput } from "@/components/FutureTimeInput";
import { fromInputValue } from "@/lib/formatDate";
import { countOf } from "@/lib/names";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { allotSlots } from "@/lib/outpass/wardenActions";

interface Student {
  id: string;
  name: string;
  details: string;
  request: string;
}

/** One leaving day: a single call time for everyone ticked, which is all of them at first. */
export function SlotGroup({
  day,
  students,
  startOpen,
}: {
  day: string;
  students: Student[];
  startOpen: boolean;
}) {
  const reload = useReloadAfterChange();
  // Kept as the ones left out, so students who appear later are ticked too.
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const chosen = students.filter((s) => !leftOut.includes(s.id));
  const allChosen = chosen.length === students.length;

  function submit() {
    setMessage(null);
    const slot = fromInputValue(time);
    if (!slot) {
      setMessage({ ok: false, text: "Choose the date and time of the call." });
      return;
    }
    startTransition(async () => {
      const result = await allotSlots(chosen.map((s) => s.id), slot);
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setMessage({
        ok: true,
        text:
          `Call time set for ${countOf(result.allotted, "student")}.` +
          (result.skipped > 0 ? ` ${result.skipped} no longer needed one.` : ""),
      });
      setLeftOut([]);
      setTime("");
      reload();
    });
  }

  return (
    <section
      aria-label={`Leaving ${day}`}
      className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-text-primary">Leaving {day}</h3>
        <span className="text-sm text-text-secondary">{countOf(students.length, "student")}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <FutureTimeInput
          aria-label={`Call time for students leaving ${day}`}
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary"
        />
        <button
          type="button"
          disabled={isPending || chosen.length === 0}
          onClick={submit}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {isPending
            ? "Saving…"
            : allChosen
              ? `Allot to all ${students.length}`
              : `Allot to ${chosen.length} ticked`}
        </button>
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-2 text-sm ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}
        </p>
      )}

      <details open={startOpen} className="mt-3">
        <summary className="cursor-pointer text-sm font-medium text-primary">
          Students (untick anyone who needs a different time)
        </summary>
        <ul className="mt-2 divide-y divide-surface-border">
          {students.map((student) => (
            <li key={student.id} className="flex items-start gap-3 py-2.5">
              <input
                type="checkbox"
                aria-label={student.name}
                checked={!leftOut.includes(student.id)}
                onChange={(e) =>
                  setLeftOut((ids) =>
                    e.target.checked ? ids.filter((id) => id !== student.id) : [...ids, student.id]
                  )
                }
                className="mt-1 h-4 w-4 accent-primary"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text-primary">{student.name}</p>
                <p className="text-xs text-text-secondary">{student.details}</p>
                <p className="text-xs text-text-primary">{student.request}</p>
              </div>
              <Link
                href={`/staff/pass/${student.id}`}
                className="shrink-0 text-sm font-semibold text-primary hover:underline"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
