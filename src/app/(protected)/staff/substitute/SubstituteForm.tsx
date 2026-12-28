"use client";

import { useState, useTransition } from "react";
import { FutureTimeInput } from "@/components/FutureTimeInput";
import { fromInputValue } from "@/lib/formatDate";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { createWardenLeave } from "@/lib/warden/leaveActions";

interface Warden {
  uid: string;
  name: string;
  roles: string[];
  /** What the admin has assigned them to. */
  levels: string[];
}

const FIELD =
  "mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const LABEL = "block text-sm font-medium text-text-primary";

/** `ownUid` is null for the admin, who chooses the warden too. */
export function SubstituteForm({ wardens, ownUid }: { wardens: Warden[]; ownUid: string | null }) {
  const reload = useReloadAfterChange();
  const [wardenUid, setWardenUid] = useState(ownUid ?? "");
  const [substituteUid, setSubstituteUid] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const warden = wardens.find((w) => w.uid === wardenUid);
  const candidates = warden
    ? wardens.filter((w) => w.uid !== warden.uid && warden.levels.every((l) => w.roles.includes(l)))
    : [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await createWardenLeave({
        wardenUid,
        substituteUid,
        startsAt: fromInputValue(startsAt) ?? "",
        endsAt: fromInputValue(endsAt) ?? "",
      });
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      setMessage({ ok: true, text: "Substitute saved. They have been notified." });
      setSubstituteUid("");
      setStartsAt("");
      setEndsAt("");
      reload();
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {ownUid === null && (
        <div>
          <label htmlFor="warden" className={LABEL}>
            Warden going away
          </label>
          <select
            id="warden"
            value={wardenUid}
            onChange={(e) => {
              setWardenUid(e.target.value);
              setSubstituteUid("");
            }}
            className={FIELD}
          >
            <option value="">Choose a warden</option>
            {wardens
              .filter((w) => w.levels.length > 0)
              .map((w) => (
                <option key={w.uid} value={w.uid}>
                  {w.name}
                </option>
              ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="substitute" className={LABEL}>
          Substitute
        </label>
        <select
          id="substitute"
          value={substituteUid}
          onChange={(e) => setSubstituteUid(e.target.value)}
          className={FIELD}
        >
          <option value="">Choose a substitute</option>
          {candidates.map((w) => (
            <option key={w.uid} value={w.uid}>
              {w.name}
            </option>
          ))}
        </select>
        {warden && candidates.length === 0 && (
          <p className="mt-1 text-xs text-danger">
            Nobody else has the same warden role. The admin can give it to someone on the Users page.
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startsAt" className={LABEL}>
            From
          </label>
          <FutureTimeInput
            id="startsAt"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor="endsAt" className={LABEL}>
            Until
          </label>
          <FutureTimeInput
            id="endsAt"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className={FIELD}
          />
        </div>
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-md px-3 py-2 text-sm ${
            message.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          }`}
        >
          {message.text}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-60"
      >
        {isPending ? "Saving…" : "Save Substitute"}
      </button>
    </form>
  );
}
