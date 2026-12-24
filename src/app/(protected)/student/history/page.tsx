import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { PageLinks } from "@/components/PageLinks";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateTime } from "@/lib/formatDate";
import { PASS_LIST_FIELDS } from "@/lib/outpass/livePasses";
import type { Outpass } from "@/lib/types";

const PER_PAGE = 20;

export default async function OutpassHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string }>;
}) {
  const user = await requireRole(["student"]);
  const { before } = await searchParams;

  let query = adminDb
    .collection("outpasses")
    .where("studentId", "==", user.uid)
    .orderBy("createdAt", "desc");
  if (before) query = query.startAfter(before);
  // One extra shows whether there is another page.
  const snap = await query.limit(PER_PAGE + 1).select(...PASS_LIST_FIELDS).get();

  const outpasses = snap.docs
    .slice(0, PER_PAGE)
    .map((doc) => ({ ...doc.data(), id: doc.id }) as Outpass);
  const hasOlder = snap.docs.length > PER_PAGE;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary">
          My Outpass Requests
        </h1>
        <Link
          href="/student/new"
          className="rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
        >
          New Request
        </Link>
      </div>

      {outpasses.length === 0 ? (
        <p className="mt-6 text-sm text-text-secondary">
          {before ? "No older requests." : "You have not submitted any outpass requests yet."}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {outpasses.map((outpass) => (
            <li key={outpass.id}>
              <Link
                href={`/student/pass/${outpass.id}`}
                className="block rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm transition hover:border-primary/40"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-text-primary">
                    {outpass.passCode}
                  </span>
                  <StatusBadge status={outpass.status} />
                </div>
                <p className="mt-2 line-clamp-1 text-sm text-text-secondary">
                  {outpass.reason}
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  Leaving: {formatDateTime(outpass.leavingDateTime)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <PageLinks
        firstHref={before ? "/student/history" : null}
        nextHref={
          hasOlder
            ? `/student/history?before=${encodeURIComponent(outpasses[outpasses.length - 1]!.createdAt)}`
            : null
        }
      />
    </div>
  );
}
