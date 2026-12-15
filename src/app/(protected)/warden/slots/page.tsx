import { requireRole } from "@/lib/auth/session";
import { getOutpassesForWarden } from "@/lib/warden/routing";
import { EmptyState } from "@/components/EmptyState";
import { formatDateTime } from "@/lib/formatDate";
import { SlotForm } from "./SlotForm";

export default async function WardenSlotsPage() {
  const user = await requireRole(["deputy_warden", "chief_warden"]);
  const outpasses = await getOutpassesForWarden(user.uid, "PENDING_SLOT");

  outpasses.sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Allot Verification Slots</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Pick a date/time for each student&apos;s parent-verification call.
      </p>

      {outpasses.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon="check" title="No requests awaiting a slot right now" />
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {outpasses.map((outpass) => (
            <li
              key={outpass.id}
              className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
            >
              <p className="text-sm font-semibold text-text-primary">
                {outpass.studentSnapshot.name}{" "}
                <span className="font-normal text-text-secondary">
                  ({outpass.studentSnapshot.registerNumber})
                </span>
              </p>
              <p className="text-xs text-text-secondary">
                {outpass.studentSnapshot.className} · {outpass.studentSnapshot.hostelName} · Room{" "}
                {outpass.studentSnapshot.roomNo}
              </p>
              <p className="mt-2 text-sm text-text-primary">Reason: {outpass.reason}</p>
              <p className="text-xs text-text-secondary">
                Wants to leave {formatDateTime(outpass.leavingDateTime)}
              </p>

              <SlotForm outpassId={outpass.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
