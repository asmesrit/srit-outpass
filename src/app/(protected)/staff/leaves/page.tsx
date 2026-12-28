import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { EmptyState } from "@/components/EmptyState";
import { LeaveFormDetails } from "@/components/LeaveFormDetails";
import { StatusBadge } from "@/components/StatusBadge";
import { StudentSearch } from "@/components/StudentSearch";
import { getLeavesWaitingFor } from "@/lib/academics";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/formatDate";
import { leaveStepOf } from "@/lib/outpass/leave";
import { LeaveDecision } from "./LeaveDecision";

/** Leave requests waiting for this tutor, AC or HOD. The admin sees everyone's. */
export default async function LeaveRequestsPage() {
  const user = await requireRole(["tutor", "academic_coordinator", "hod", "admin"]);
  const isAdmin = user.roles.includes("admin");
  const leaves = (await getLeavesWaitingFor(isAdmin ? null : user.uid)).sort((a, b) =>
    a.leavingDateTime.localeCompare(b.leavingDateTime)
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh view={isAdmin ? "queue" : "leaves"} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Leave Requests</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {isAdmin
              ? "Every leave waiting for a tutor, Academic Coordinator or HOD. Decide here only when they can't be reached. The form shows that the admin did it."
              : "Leave waiting for your approval. Ordinary outpasses don't come to you."}
          </p>
        </div>
        {leaves.length > 0 && (
          <span className="shrink-0 rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent-dark">
            {leaves.length} waiting
          </span>
        )}
      </div>

      {!user.signatureUrl && (
        <p className="mt-4 text-sm text-danger">
          <Link href="/account/signature" className="font-semibold underline">
            Set up your signature
          </Link>{" "}
          before you can approve.
        </p>
      )}

      <StudentSearch />

      {leaves.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon="check"
            title="You're all caught up"
            description="No leave requests are waiting for your approval."
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {leaves.map((outpass) => {
            const s = outpass.studentSnapshot;
            const step = leaveStepOf(outpass)!;
            return (
              <li
                key={outpass.id}
                className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      {s.name}{" "}
                      <span className="font-normal text-text-secondary">({s.registerNumber})</span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      {s.className}, year {s.year} · {s.hostelName} · Room {s.roomNo}
                    </p>
                  </div>
                  <StatusBadge status={outpass.status} />
                </div>

                <p className="mt-3 text-sm text-text-primary">{outpass.reason}</p>
                <p className="mt-1 text-xs text-text-secondary">
                  Leaving {formatDateTime(outpass.leavingDateTime)}, back by{" "}
                  {formatDateTime(outpass.enteringDateTimeExpected)}
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  Parent:{" "}
                  <a href={`tel:${s.parentPhone}`} className="font-semibold text-primary hover:underline">
                    {s.parentPhone}
                  </a>
                </p>

                {outpass.leaveForm && <LeaveFormDetails form={outpass.leaveForm} />}
                <Link
                  href={`/staff/pass/${outpass.id}`}
                  className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                >
                  Open with approvals →
                </Link>

                <LeaveDecision
                  key={step}
                  outpassId={outpass.id}
                  step={step}
                  studentName={s.name}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
