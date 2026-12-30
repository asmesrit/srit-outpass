import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { PageLinks } from "@/components/PageLinks";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { PASS_LIST_FIELDS } from "@/lib/outpass/livePasses";
import type { Outpass, OutpassStatus } from "@/lib/types";

const STATUS_FILTERS: { value: OutpassStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PENDING_TUTOR", label: "Leave: Tutor" },
  { value: "PENDING_AC", label: "Leave: AC" },
  { value: "PENDING_HOD", label: "Leave: HOD" },
  { value: "PENDING_SLOT", label: "Pending Slot" },
  { value: "SLOT_ALLOTTED", label: "Slot Allotted" },
  { value: "PARENT_VERIFIED", label: "Parent Verified" },
  { value: "TUTOR_APPROVED", label: "Tutor Approved" },
  { value: "DEPUTY_WARDEN_APPROVED", label: "Deputy Approved" },
  { value: "PASS_ISSUED", label: "Pass Issued" },
  { value: "OUT", label: "Out" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "CLOSED_COMPLETED", label: "Completed" },
];

const PER_PAGE = 25;

export default async function AdminPassesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; before?: string }>;
}) {
  await requireRole(["admin", "head_warden"]);
  const { status, before } = await searchParams;
  const activeFilter = (status as OutpassStatus | undefined) ?? "all";

  const passes = adminDb.collection("outpasses");
  let query =
    activeFilter === "all"
      ? passes.orderBy("updatedAt", "desc")
      : passes.where("status", "==", activeFilter).orderBy("updatedAt", "desc");
  if (before) query = query.startAfter(before);
  // One extra shows whether there is another page.
  const snap = await query.limit(PER_PAGE + 1).select(...PASS_LIST_FIELDS).get();
  const outpasses = snap.docs
    .slice(0, PER_PAGE)
    .map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass);
  const hasOlder = snap.docs.length > PER_PAGE;

  const firstHref = activeFilter === "all" ? "/admin/passes" : `/admin/passes?status=${activeFilter}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {!before && <AutoRefresh />}
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold text-text-primary">All Passes</h1>
        <Link
          href="/staff/export"
          className="shrink-0 text-sm font-semibold text-primary hover:underline"
        >
          Export to CSV
        </Link>
      </div>
      <p className="mt-1 text-sm text-text-secondary">
        Every outpass across every hostel — open one to act on it directly, in any role.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value === "all" ? "/admin/passes" : `/admin/passes?status=${f.value}`}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              activeFilter === f.value
                ? "bg-primary text-white"
                : "bg-surface-card text-text-secondary hover:bg-surface"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {outpasses.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon="check" title="No passes match this filter" />
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {outpasses.map((outpass) => (
            <li key={outpass.id}>
              <Link
                href={`/staff/pass/${outpass.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card px-4 py-3 shadow-sm transition hover:border-primary/40"
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {outpass.studentSnapshot.name}{" "}
                    <span className="font-normal text-text-secondary">
                      ({outpass.passCode})
                    </span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    {outpass.studentSnapshot.className} · {outpass.studentSnapshot.hostelName} ·
                    Updated {formatDateTime(outpass.updatedAt)}
                  </p>
                </div>
                <StatusBadge status={outpass.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <PageLinks
        firstHref={before ? firstHref : null}
        nextHref={
          hasOlder
            ? `${firstHref}${activeFilter === "all" ? "?" : "&"}before=${encodeURIComponent(outpasses[outpasses.length - 1]!.updatedAt)}`
            : null
        }
      />
    </div>
  );
}
