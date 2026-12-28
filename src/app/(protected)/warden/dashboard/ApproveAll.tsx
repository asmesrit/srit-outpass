"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { StudentTickList, type TickListStudent } from "@/components/StudentTickList";
import { countOf } from "@/lib/names";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { approveManyAsAssociateWarden } from "@/lib/outpass/wardenActions";

/** The associate warden's waiting requests: one button signs everyone ticked, which is all at first. */
export function ApproveAll({ students }: { students: TickListStudent[] }) {
  const reload = useReloadAfterChange();
  // Stays as it is after approving, so someone held back isn't signed by the next press.
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const chosen = students.filter((s) => !leftOut.includes(s.id));

  function submit() {
    if (!window.confirm(`Sign and approve ${countOf(chosen.length, "request")}?`)) return;
    setMessage(null);
    startTransition(async () => {
      const result = await approveManyAsAssociateWarden(chosen.map((s) => s.id));
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setMessage({
        ok: true,
        text:
          `Approved ${countOf(result.approved, "request")}.` +
          (result.skipped > 0 ? ` ${result.skipped} no longer needed approval.` : ""),
      });
      reload();
    });
  }

  return (
    <>
      {students.length > 0 && (
        <button
          type="button"
          disabled={isPending || chosen.length === 0}
          onClick={submit}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {isPending
            ? "Approving…"
            : chosen.length === students.length
              ? `Approve all ${students.length}`
              : chosen.length === 0
                ? "Tick students to approve"
                : `Approve ${chosen.length} ticked`}
        </button>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-2 text-sm ${message.ok ? "text-success" : "text-danger"}`}
        >
          {message.text}{" "}
          {!message.ok && message.text.toLowerCase().includes("signature") && (
            <Link href="/account/signature" className="font-semibold underline">
              Set up your signature
            </Link>
          )}
        </p>
      )}
      {students.length > 0 && (
        <StudentTickList students={students} leftOut={leftOut} onChange={setLeftOut} />
      )}
    </>
  );
}
