import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { getTodaysOutpasses } from "@/lib/security/todayRoster";
import type { Outpass } from "@/lib/types";
import { GateScanForm } from "./GateScanForm";

export default async function SecurityManualGatePage() {
  await requireRole(["security"]);

  const [snap, todaysPasses] = await Promise.all([
    adminDb
      .collection("outpasses")
      .where("status", "in", ["OUT", "RETURNED"])
      .orderBy("updatedAt", "desc")
      .limit(20)
      .get(),
    getTodaysOutpasses(),
  ]);

  const recent = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold text-text-primary">Manual Entry</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Type the pass code printed on the student&apos;s copy, then tap Record Exit or
        Record Entry. Prefer scanning? Use{" "}
        <Link href="/security/scan" className="font-medium text-primary hover:underline">
          Scan QR
        </Link>{" "}
        instead.
      </p>

      <div className="mt-6">
        <GateScanForm />
      </div>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Today&apos;s Passes
        </h2>

        {todaysPasses.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon="clock" title="No passes scheduled for today" />
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {todaysPasses.map((outpass) => (
              <li
                key={outpass.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card px-4 py-3 shadow-sm"
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {outpass.studentSnapshot.name}{" "}
                    <span className="font-normal text-text-secondary">
                      ({outpass.passCode})
                    </span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    Out: {formatDateTime(outpass.leavingDateTime)} · Expected back:{" "}
                    {formatDateTime(outpass.enteringDateTimeExpected)}
                  </p>
                </div>
                <StatusBadge status={outpass.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Today&apos;s Activity
        </h2>

        {recent.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon="clock" title="No gate activity yet" />
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {recent.map((outpass) => (
              <li
                key={outpass.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card px-4 py-3 shadow-sm"
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {outpass.studentSnapshot.name}{" "}
                    <span className="font-normal text-text-secondary">
                      ({outpass.passCode})
                    </span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    Updated: {formatDateTime(outpass.updatedAt)}
                  </p>
                </div>
                <StatusBadge status={outpass.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
