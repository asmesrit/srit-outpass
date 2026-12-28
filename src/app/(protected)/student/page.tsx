import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { PASS_LIST_FIELDS } from "@/lib/outpass/livePasses";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { SectionHeader } from "@/components/SectionHeader";
import { formatDate, formatDateTime } from "@/lib/formatDate";
import type { Outpass } from "@/lib/types";
import { ApprovalNotice } from "./ApprovalNotice";

export default async function StudentDashboardPage() {
  const user = await requireRole(["student"]);

  if (user.approval) return <ApprovalNotice user={user} />;
  if (!user.signatureUrl) {
    redirect("/account/signature");
  }

  const snap = await adminDb
    .collection("outpasses")
    .where("studentId", "==", user.uid)
    .orderBy("createdAt", "desc")
    .limit(6)
    .select(...PASS_LIST_FIELDS)
    .get();

  const recent = snap.docs.map((d) => ({ ...(d.data() as Outpass), id: d.id }));
  const activePass = recent.find((o) => !isTerminalStatus(o.status)) ?? null;
  const pastPasses = recent.filter((o) => o.id !== activePass?.id).slice(0, 5);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      {/* Every step of a request also notifies the student. */}
      <AutoRefresh view="notifications" intervalMs={120_000} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-[1.6rem] font-semibold tracking-tight text-text-primary">
          Welcome, {user.name.split(" ")[0]}
        </h1>
        <p className="text-sm text-text-secondary">
          {user.registerNumber} &middot; {user.className}
        </p>
      </div>

      {activePass ? (
        <section className="relative mt-6 overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-md">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-accent" aria-hidden="true" />
          <div className="p-6 pl-7 sm:p-7 sm:pl-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Current Outpass
              </span>
              <StatusBadge status={activePass.status} />
            </div>
            <p className="mt-3 text-lg font-medium text-text-primary">{activePass.reason}</p>
            <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-secondary">Pass Code</dt>
                <dd className="font-mono text-sm font-medium tracking-wide text-text-primary">
                  {activePass.passCode}
                </dd>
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
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-dark"
            >
              View Full Status
              <ChevronRight />
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-6">
          <EmptyState
            title="No active outpass request"
            description="When you need to step out, start a new request here."
            action={
              <Link
                href="/student/new"
                className="mt-1 inline-block rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark"
              >
                Create New Request
              </Link>
            }
          />
        </div>
      )}

      <section className="mt-9">
        <SectionHeader
          title="Recent Activity"
          action={
            <Link href="/student/history" className="text-sm font-medium text-primary hover:underline">
              View all
            </Link>
          }
        />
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
                  className="group flex items-center justify-between gap-3 rounded-xl border border-surface-border bg-surface-card px-4 py-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{o.reason}</p>
                    <p className="text-xs text-text-secondary">{formatDate(o.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={o.status} />
                    <span className="text-text-secondary/50 transition group-hover:text-text-secondary">
                      <ChevronRight />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 3.5l5 4.5-5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
