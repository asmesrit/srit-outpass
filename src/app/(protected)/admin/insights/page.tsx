import { requireRole } from "@/lib/auth/session";
import { getInsightsSummary } from "@/lib/admin/actions";
import { AutoRefresh } from "@/components/AutoRefresh";

const STAGE_LABELS: Record<string, string> = {
  PENDING_TUTOR: "Leave, awaiting tutor",
  PENDING_AC: "Leave, awaiting Academic Coordinator",
  PENDING_HOD: "Leave, awaiting HOD",
  PENDING_SLOT: "Needs slot allotment",
  SLOT_ALLOTTED: "Awaiting parent call",
  PARENT_VERIFIED: "Parent verified, awaiting deputy warden",
  TUTOR_APPROVED: "Awaiting deputy warden",
  DEPUTY_WARDEN_APPROVED: "Awaiting associate warden",
  CHIEF_WARDEN_APPROVED: "Awaiting pass issue",
  PASS_ISSUED: "Pass issued",
  OUT: "Currently out",
  OVERDUE: "Overdue, not back yet",
  RETURNED: "Returned late, reason pending",
};

function StatCard({ label, value, tone }: { label: string; value: number; tone?: "danger" }) {
  return (
    <div className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-text-secondary">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${tone === "danger" ? "text-danger" : "text-text-primary"}`}>
        {value}
      </p>
    </div>
  );
}

export default async function AdminInsightsPage() {
  await requireRole(["admin", "head_warden"]);
  const summary = await getInsightsSummary();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <AutoRefresh intervalMs={5 * 60 * 1000} />
      <h1 className="text-2xl font-semibold text-text-primary">Insights</h1>
      <p className="mt-1 text-sm text-text-secondary">
        An overview of outpass activity across the hostels.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Active Passes" value={summary.activeCount} />
        <StatCard label="Overdue" value={summary.overdueCount} tone={summary.overdueCount > 0 ? "danger" : undefined} />
        <StatCard label="Completed This Month" value={summary.completedThisMonth} />
        <StatCard
          label="Total Requests"
          value={Object.values(summary.byStatus).reduce((a, b) => a + (b ?? 0), 0)}
        />
      </div>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          By Pipeline Stage
        </h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-100 border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Stage</th>
                <th className="px-4 py-2 font-medium">Count</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(summary.byStatus)
                .filter(([status]) => STAGE_LABELS[status])
                .map(([status, count]) => (
                  <tr key={status} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">{STAGE_LABELS[status]}</td>
                    <td className="px-4 py-2 text-text-secondary">{count}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          By Hostel
        </h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-100 border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Hostel</th>
                <th className="px-4 py-2 font-medium">Total Requests</th>
              </tr>
            </thead>
            <tbody>
              {summary.byHostel.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-text-secondary">
                    No outpass requests yet.
                  </td>
                </tr>
              ) : (
                summary.byHostel.map((h) => (
                  <tr key={h.hostelName} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">{h.hostelName}</td>
                    <td className="px-4 py-2 text-text-secondary">{h.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
