"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/formatDate";
import {
  findStudents,
  getRequestsOfStudent,
  type FoundStudent,
  type StudentRequest,
} from "@/lib/studentSearch";

/** Finds one of this person's own students, with their details and latest requests. */
export function StudentSearch() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ students: FoundStudent[]; more: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const found = await findStudents(text);
      setResult(found.ok ? found : null);
      setError(found.ok ? null : found.error);
    });
  }

  function clear() {
    setText("");
    setResult(null);
    setError(null);
  }

  return (
    <section
      aria-label="Find a student"
      className="mt-6 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
    >
      <h2 className="text-sm font-semibold text-text-primary">Find a student</h2>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Student's register number or name"
          placeholder="Register number or name"
          className="min-w-0 flex-1 rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
        >
          {isPending ? "Finding…" : "Find"}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      {result && (
        <>
          <ul className="mt-4 divide-y divide-surface-border">
            {result.students.map((student) => (
              <StudentResult key={student.uid} student={student} />
            ))}
          </ul>
          {result.more && (
            <p className="mt-3 text-xs text-text-secondary">
              There may be more. Type more of the register number or name.
            </p>
          )}
          <button
            type="button"
            onClick={clear}
            className="mt-3 text-sm font-semibold text-primary hover:underline"
          >
            Clear
          </button>
        </>
      )}
    </section>
  );
}

function StudentResult({ student: s }: { student: FoundStudent }) {
  const [requests, setRequests] = useState<StudentRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function show() {
    startTransition(async () => {
      const result = await getRequestsOfStudent(s.uid);
      setRequests(result.ok ? result.requests : null);
      setError(result.ok ? null : result.error);
    });
  }

  const place = [
    s.className && `${s.className}, year ${s.year}`,
    s.hostelName,
    s.floor && `Floor ${s.floor}`,
    s.roomNo && `Room ${s.roomNo}`,
  ].filter(Boolean);

  return (
    <li className="py-3 first:pt-0">
      <p className="text-sm font-semibold text-text-primary">
        {s.name} <span className="font-normal text-text-secondary">({s.registerNumber})</span>
        {!s.active && <span className="text-xs text-danger"> · Account turned off</span>}
      </p>
      <p className="text-xs text-text-secondary">{place.join(" · ")}</p>
      <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-text-secondary">
        <Phone label="Student" number={s.phone} />
        <Phone label="Parent" number={s.parentPhone} />
      </p>

      {requests === null ? (
        <button
          type="button"
          onClick={show}
          disabled={isPending}
          aria-label={`Show requests of ${s.name}`}
          className="mt-2 text-sm font-semibold text-primary hover:underline disabled:opacity-60"
        >
          {isPending ? "Loading…" : "Show requests"}
        </button>
      ) : requests.length === 0 ? (
        <p className="mt-2 text-xs text-text-secondary">No requests for you to see.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {requests.map((r) => (
            <li key={r.id}>
              <Link
                href={`/staff/pass/${r.id}`}
                className="flex items-center justify-between gap-3 rounded-md border border-surface-border px-3 py-2 hover:border-primary/40"
              >
                <span className="text-xs text-text-secondary">
                  <span className="font-semibold text-text-primary">
                    {r.isLeave ? "Leave" : "Outpass"} {r.passCode}
                  </span>
                  <br />
                  Leaving {formatDateTime(r.leavingDateTime)}
                </span>
                <StatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

function Phone({ label, number }: { label: string; number: string }) {
  if (!number) return null;
  return (
    <span>
      {label}:{" "}
      <a href={`tel:${number}`} className="font-semibold text-primary hover:underline">
        {number}
      </a>
    </span>
  );
}
