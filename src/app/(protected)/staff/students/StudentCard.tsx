"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { StudentDetailsForm } from "@/components/StudentDetailsForm";
import type { ActionResult } from "@/lib/admin/result";
import { approveStudent, correctStudent, rejectStudent } from "@/lib/admin/studentActions";
import { formatDateTime } from "@/lib/formatDate";
import { floorLabel } from "@/lib/names";
import type { StudentLists } from "@/lib/studentLists";
import type { UserProfile } from "@/lib/types";

const quietButton =
  "rounded-md border border-surface-border bg-white px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-60";

/** One student's details, with Approve and Reject while they are waiting. */
export function StudentCard({ student, lists }: { student: UserProfile; lists: StudentLists }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState<"correct" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const waiting = student.approval?.status === "waiting";
  const hostel = lists.hostels.find((h) => h.id === student.hostelId);
  const department = lists.departments.find((d) => d.classes.includes(student.className ?? ""));

  function run(action: () => Promise<ActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) router.refresh();
      else setMessage({ ok: false, text: result.error });
    });
  }

  return (
    <li className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold text-text-primary">
          {student.name}{" "}
          <span className="font-normal text-text-secondary">({student.registerNumber})</span>
        </h3>
        <p className="text-xs text-text-secondary">
          {!student.approval
            ? "Approved"
            : waiting
              ? `Sent ${formatDateTime(student.approval.submittedAt)}`
              : "Rejected, waiting for the student to correct it"}
        </p>
      </div>

      {open === "correct" ? (
        <div className="mt-4">
          <StudentDetailsForm
            own={false}
            profile={student}
            lists={lists}
            collegeEmail={student.email}
            submitLabel="Save Corrections"
            onSubmit={(details) => correctStudent(student.uid, details)}
            onSaved={() => {
              setOpen(null);
              setMessage({ ok: true, text: "Corrections saved." });
              router.refresh();
            }}
          />
        </div>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <Detail label="Parent's Phone" value={student.parentPhone} strong />
          <Detail label="Student's Phone" value={student.phone} />
          <Detail label="Year" value={student.year} />
          <Detail
            label="Department and Class"
            value={[department?.name, student.className].filter(Boolean).join(" · ")}
          />
          <Detail
            label="Block and Floor"
            value={[hostel?.name ?? student.hostelId, student.floor && floorLabel(student.floor)]
              .filter(Boolean)
              .join(" · ")}
          />
          <Detail label="Room" value={student.roomNo} />
          <Detail label="College Email" value={student.email} />
          <Detail label="Personal Email" value={student.personalEmail} />
        </dl>
      )}

      {open === "reject" && (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => rejectStudent(student.uid, student.approval!.submittedAt, reason));
          }}
        >
          <label className="block text-sm font-medium text-text-primary">
            What should the student correct?
            <textarea
              required
              maxLength={300}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. The parent's phone number is wrong"
              className="mt-1 w-full rounded-md border border-surface-border bg-white px-3 py-2 text-sm font-normal outline-none focus:border-primary"
            />
          </label>
          <button
            type="submit"
            disabled={isPending}
            className="mt-2 rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {isPending ? "Sending…" : "Reject and Tell Student"}
          </button>
        </form>
      )}

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-3 text-sm ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {waiting && open === null && (
          <button
            type="button"
            disabled={isPending}
            aria-label={`Approve ${student.name}`}
            onClick={() => run(() => approveStudent(student.uid, student.approval!.submittedAt))}
            className="rounded-md bg-success px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {isPending ? "Saving…" : "Approve"}
          </button>
        )}
        {open === null ? (
          <>
            <button
              type="button"
              disabled={isPending}
              aria-label={`Correct details of ${student.name}`}
              onClick={() => {
                setMessage(null);
                setOpen("correct");
              }}
              className={quietButton}
            >
              Correct Details
            </button>
            {waiting && (
              <button
                type="button"
                disabled={isPending}
                aria-label={`Reject ${student.name}`}
                onClick={() => {
                  setMessage(null);
                  setOpen("reject");
                }}
                className={quietButton}
              >
                Reject
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            disabled={isPending}
            onClick={() => setOpen(null)}
            className={quietButton}
          >
            Cancel
          </button>
        )}
      </div>
    </li>
  );
}

function Detail({ label, value, strong }: { label: string; value?: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd
        className={`break-words text-text-primary ${strong ? "text-base font-semibold" : "font-medium"}`}
      >
        {value || "—"}
      </dd>
    </div>
  );
}
