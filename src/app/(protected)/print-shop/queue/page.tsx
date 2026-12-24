import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { PASS_LIST_FIELDS } from "@/lib/outpass/livePasses";
import { PRINTABLE_STATUSES } from "@/lib/outpass/printStatuses";
import type { Outpass } from "@/lib/types";
import { MarkPrintedButton } from "./MarkPrintedButton";

export default async function PrintShopQueuePage() {
  await requireRole(["print_shop"]);

  const snap = await adminDb
    .collection("outpasses")
    .where("printRequest.status", "==", "requested")
    .select(...PASS_LIST_FIELDS)
    .get();

  const requests = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass)
    // Defensive: cancelOutpass() clears printRequest on cancel, so this
    // should never actually filter anything out, but a pass that somehow
    // left PASS_ISSUED/OUT without that happening (legacy data, a future
    // code path) shouldn't show up as something to print.
    .filter((outpass) => PRINTABLE_STATUSES.includes(outpass.status))
    .sort((a, b) => (a.printRequest?.requestedAt ?? "").localeCompare(b.printRequest?.requestedAt ?? ""));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Print Queue</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Passes students have sent over for printing.
          </p>
        </div>
        {requests.length > 0 && (
          <span className="shrink-0 rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent-dark">
            {requests.length} pending
          </span>
        )}
      </div>

      {requests.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon="check"
            title="Nothing to print right now"
            description="New print requests will show up here as students send them."
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {requests.map((outpass) => (
            <li
              key={outpass.id}
              className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {outpass.studentSnapshot.name}{" "}
                    <span className="font-normal text-text-secondary">
                      ({outpass.studentSnapshot.registerNumber})
                    </span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    {outpass.studentSnapshot.hostelName} · Room {outpass.studentSnapshot.roomNo}
                  </p>
                </div>
                <span className="font-mono text-xs text-text-secondary">{outpass.passCode}</span>
              </div>

              <p className="mt-3 text-xs text-text-secondary">
                Leaving {formatDateTime(outpass.leavingDateTime)} · Sent{" "}
                {formatDateTime(outpass.printRequest?.requestedAt ?? null)}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={`/api/pdf/${outpass.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
                >
                  View / Print PDF
                </a>
                <MarkPrintedButton outpassId={outpass.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
