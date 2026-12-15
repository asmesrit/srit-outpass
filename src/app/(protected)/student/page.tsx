import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { formatDate, formatDateTime } from "@/lib/formatDate";
import type { Outpass } from "@/lib/types";

export default async function StudentDashboardPage() {
  const user = await requireRole(["student"]);

  if (!user.signatureUrl) {
    redirect("/account/signature");
  }

  const snap = await adminDb
    .collection("outpasses")
    .where("studentId", "==", user.uid)
    .orderBy("createdAt", "desc")
    .limit(10)
    .get();

  const recent = snap.docs.map((d) => ({ ...(d.data() as Outpass), id: d.id }));
  const activePass = recent.find((o) => !isTerminalStatus(o.status)) ?? null;
  const pastPasses = recent.filter((o) => o.id !== activePass?.id).slice(0, 5);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">
        Welcome, {user.name.split(" ")[0]}
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        {user.registerNumber} &middot; {user.className}
      </p>

      {activePass ? (
        <section className="mt-6 rounded-lg border border-accent/30 bg-accent/5 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
              Current Outpass
            </h2>
            <StatusBadge status={activePass.status} />
          </div>
          <p className="mt-3 text-base font-medium text-text-primary">
            {activePass.reason}
          </p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-text-secondary">Pass Code</dt>
              <dd className="font-medium text-text-primary">{activePass.passCode}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Leaving</dt>
              <dd className="font-medium text-text-primary">
                {formatDateTime(activePass.leavingDateTime)}
              </dd>
            </div>
          </dl>
          <Link
            href={`/student/pass/${activePass.id}`}
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            View Full Status
          </Link>
        </section>
      ) : (
        <div className="mt-6">
          <EmptyState
            title="No active outpass request"
            description="When you need to step out, start a new request here."
            action={
              <Link
                href="/student/new"
                className="mt-1 inline-block rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark"
              >
                Create New Request
              </Link>
            }
          />
        </div>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Recent Activity
          </h2>
          <Link href="/student/history" className="text-sm font-medium text-primary hover:underline">
            View all
          </Link>
        </div>
        {pastPasses.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No past requests yet" />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {pastPasses.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/student/pass/${o.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card px-4 py-3 shadow-sm hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{o.reason}</p>
                    <p className="text-xs text-text-secondary">
                      {formatDate(o.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
