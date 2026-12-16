import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { getOutpassesForWarden } from "@/lib/warden/routing";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import type { Outpass } from "@/lib/types";
import { SlotForm } from "./SlotForm";

export default async function WardenSlotsPage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string }>;
}) {
  const user = await requireRole(["deputy_warden", "chief_warden", "admin"]);
  const { highlight } = await searchParams;

  // Admin acts as the super-role — sees every pending-slot request, not
  // just the ones matching their own warden assignments.
  let outpasses: Outpass[];
  if (user.roles.includes("admin")) {
    const snap = await adminDb.collection("outpasses").where("status", "==", "PENDING_SLOT").get();
    outpasses = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass);
  } else {
    outpasses = await getOutpassesForWarden(user.uid, "PENDING_SLOT");
  }

  outpasses.sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh />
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
              id={`outpass-${outpass.id}`}
              className={`rounded-lg border bg-surface-card p-5 shadow-sm ${
                highlight === outpass.id
                  ? "border-accent ring-2 ring-accent/40"
                  : "border-surface-border"
              }`}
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
      {highlight && (
        <script
          // Scroll the highlighted card into view after a QR-scan redirect
          // (see /staff/scan) — plain inline script since this is a
          // one-off, non-interactive scroll, not worth a client component.
          dangerouslySetInnerHTML={{
            __html: `document.getElementById(${JSON.stringify(`outpass-${highlight}`)})?.scrollIntoView({block:"center"});`,
          }}
        />
      )}
    </div>
  );
}
