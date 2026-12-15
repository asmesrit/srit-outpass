import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import type { Outpass } from "@/lib/types";

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export default async function OutpassHistoryPage() {
  const user = await requireRole(["student"]);

  const snap = await adminDb
    .collection("outpasses")
    .where("studentId", "==", user.uid)
    .orderBy("createdAt", "desc")
    .get();

  const outpasses = snap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as Outpass
  );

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
          You have not submitted any outpass requests yet.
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
    </div>
  );
}
