"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { previewStudentImport, saveStudentImport } from "@/lib/admin/importActions";
import { countOf } from "@/lib/names";
import type { CheckedRow } from "@/lib/studentImport";

// Next.js refuses requests over 1 MB. A thousand students take about 100 KB.
const MAX_FILE_BYTES = 900 * 1024;

const STATUS: Record<CheckedRow["status"], { label: string; className: string }> = {
  problem: { label: "To correct", className: "text-danger" },
  joined: { label: "Already has an account", className: "text-text-secondary" },
  update: { label: "Replaces earlier import", className: "text-text-primary" },
  new: { label: "Ready", className: "text-success" },
};
const ORDER = Object.keys(STATUS) as CheckedRow["status"][];

export function ImportForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ rows: CheckedRow[]; unused: string[] } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function run(work: () => Promise<void>) {
    setMessage(null);
    startTransition(async () => {
      try {
        await work();
      } catch {
        setMessage({ ok: false, text: "Something went wrong. Please try again." });
      }
    });
  }

  function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setPreview(null);
      setMessage({ ok: false, text: "That file is too big. Remove any pictures and extra sheets." });
      return;
    }
    run(async () => {
      const form = new FormData();
      form.set("file", file);
      const result = await previewStudentImport(form);
      setPreview(result.ok ? result : null);
      if (!result.ok) setMessage({ ok: false, text: result.error });
    });
  }

  const rows = preview?.rows ?? [];
  const count = (status: CheckedRow["status"]) => rows.filter((r) => r.status === status).length;
  const ready = rows.filter((r) => r.status === "new" || r.status === "update");
  const sorted = [...rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  function handleSave() {
    run(async () => {
      const result = await saveStudentImport(ready.map((r) => r.row));
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setPreview(null);
      setMessage({
        ok: result.notSaved === 0,
        text:
          `${countOf(result.saved, "student")} imported.` +
          (result.notSaved > 0
            ? ` ${result.notSaved} could not be saved because something changed. Check the file again.`
            : " They can sign in now."),
      });
      router.refresh();
    });
  }

  return (
    <div className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-text-primary">
        <li>
          <a
            href="/api/student-template"
            download
            className="font-medium text-primary hover:underline"
          >
            Download the template
          </a>{" "}
          and fill in one student per row. The Help sheet lists the blocks, floors and classes.
        </li>
        <li>Choose the file and press Check File. Nothing is saved yet.</li>
        <li>Look through the result, then import.</li>
      </ol>

      <form onSubmit={handleCheck} className="mt-4 flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept=".xlsx"
          aria-label="Excel file"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreview(null);
            setMessage(null);
          }}
          className="min-w-0 max-w-full flex-1 text-sm text-text-secondary file:mr-3 file:rounded-md file:border file:border-solid file:border-surface-border file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-text-primary"
        />
        <button
          type="submit"
          disabled={!file || isPending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {isPending && !preview ? "Checking…" : "Check File"}
        </button>
      </form>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-4 text-sm ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}
        </p>
      )}

      {preview && (
        <div className="mt-5 border-t border-surface-border pt-5">
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {[...ORDER].reverse().map(
              (status) =>
                count(status) > 0 && (
                  <li key={status} className={STATUS[status].className}>
                    <span className="font-semibold">{count(status)}</span> {STATUS[status].label}
                  </li>
                )
            )}
          </ul>
          {preview.unused.length > 0 && (
            <p className="mt-2 text-xs text-text-secondary">
              Columns not used: {preview.unused.join(", ")}
            </p>
          )}
          <div className="mt-3 max-h-96 overflow-auto rounded-md border border-surface-border">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-surface text-text-secondary">
                <tr>
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Student</th>
                  <th className="px-3 py-2 font-medium">Class</th>
                  <th className="px-3 py-2 font-medium">Hostel</th>
                  <th className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map(({ row, status, problem }) => (
                  <tr key={row.row} className="border-t border-surface-border align-top">
                    <td className="px-3 py-2 text-text-secondary">{row.row}</td>
                    <td className="px-3 py-2 text-text-primary">
                      {row.name || "—"}
                      <span className="block text-xs text-text-secondary">{row.registerNumber}</span>
                    </td>
                    <td className="px-3 py-2 text-text-primary">
                      {row.className} · year {row.year}
                    </td>
                    <td className="px-3 py-2 text-text-primary">
                      {row.hostel} · floor {row.floor} · room {row.roomNo}
                    </td>
                    <td className={`px-3 py-2 ${STATUS[status].className}`}>
                      {problem ?? STATUS[status].label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {count("problem") > 0 && (
            <p className="mt-3 text-sm text-text-secondary">
              Rows to correct are left out. Correct them in Excel and check the file again.
              Importing the same student twice is safe.
            </p>
          )}
          <button
            type="button"
            disabled={ready.length === 0 || isPending}
            onClick={handleSave}
            className="mt-4 rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50"
          >
            {isPending
              ? "Working…"
              : ready.length === 0
                ? "Nothing to Import"
                : `Import ${countOf(ready.length, "Student")}`}
          </button>
        </div>
      )}
    </div>
  );
}
