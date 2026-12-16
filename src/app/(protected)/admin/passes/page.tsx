import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import type { Outpass, OutpassStatus } from "@/lib/types";

const STATUS_FILTERS: { value: OutpassStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PENDING_SLOT", label: "Pending Slot" },
  { value: "SLOT_ALLOTTED", label: "Slot Allotted" },
  { value: "PARENT_VERIFIED", label: "Parent Verified" },
  { value: "TUTOR_APPROVED", label: "Tutor Approved" },
  { value: "DEPUTY_WARDEN_APPROVED", label: "Deputy Approved" },
  { value: "PASS_ISSUED", label: "Pass Issued" },
  { value: "OUT", label: "Out" },
  { value: "OVERDUE", label: "Overdue" },
];

export default async function AdminPassesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireRole(["admin"]);
  const { status } = await searchParams;
  const activeFilter = (status as OutpassStatus | undefined) ?? "all";

  const base = adminDb.collection("outpasses");
  const query =
    activeFilter === "all"
      ? base.orderBy("updatedAt", "desc").limit(200)
      : base.where("status", "==", activeFilter).orderBy("updatedAt", "desc").limit(200);
  const snap = await query.get();
  const outpasses = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold text-text-primary">All Passes</h1>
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
                href={`/admin/passes/${outpass.id}`}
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
    </div>
  );
}
