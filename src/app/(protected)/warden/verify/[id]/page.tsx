import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import type { Outpass } from "@/lib/types";
import { VerifyActions } from "./VerifyActions";

export default async function WardenVerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(["deputy_warden", "chief_warden"]);
  const { id } = await params;

  const snap = await adminDb.collection("outpasses").doc(id).get();
  if (!snap.exists) notFound();
  const outpass = { id: snap.id, ...snap.data() } as Outpass;

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Parent Verification Call</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Call the parent now, then record the outcome below.
      </p>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 text-center shadow-sm">
        <p className="text-xs uppercase tracking-wide text-text-secondary">Student</p>
        <p className="mt-1 text-2xl font-bold text-text-primary">
          {outpass.studentSnapshot.name}
        </p>
        <p className="text-sm text-text-secondary">
          {outpass.studentSnapshot.registerNumber} · {outpass.studentSnapshot.className}
        </p>

        <p className="mt-6 text-xs uppercase tracking-wide text-text-secondary">
          Parent Phone
        </p>
        <a
          href={`tel:${outpass.studentSnapshot.parentPhone}`}
          className="mt-1 block text-3xl font-bold text-primary"
        >
          {outpass.studentSnapshot.parentPhone}
        </a>

        <div className="mt-6 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
          <div className="rounded-md bg-surface p-3">
            <p className="text-xs text-text-secondary">Reason</p>
            <p className="text-sm font-medium text-text-primary">{outpass.reason}</p>
          </div>
          <div className="rounded-md bg-surface p-3">
            <p className="text-xs text-text-secondary">Leaving</p>
            <p className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.leavingDateTime)}
            </p>
          </div>
          <div className="rounded-md bg-surface p-3">
            <p className="text-xs text-text-secondary">Expected Return</p>
            <p className="text-sm font-medium text-text-primary">
              {formatDateTime(outpass.enteringDateTimeExpected)}
            </p>
          </div>
          <div className="rounded-md bg-surface p-3">
            <p className="text-xs text-text-secondary">Room</p>
            <p className="text-sm font-medium text-text-primary">
              {outpass.studentSnapshot.roomNo} (Floor {outpass.studentSnapshot.floor})
            </p>
          </div>
        </div>

        <VerifyActions outpassId={outpass.id} />
      </section>
    </div>
  );
}
