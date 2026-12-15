import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { NewOutpassForm } from "./NewOutpassForm";

export default async function NewOutpassPage() {
  const user = await requireRole(["student"]);

  if (!user.signatureUrl) {
    redirect("/account/signature");
  }

  let hostelName = user.hostelId ?? "—";
  if (user.hostelId) {
    const hostelSnap = await adminDb
      .collection("hostels")
      .doc(user.hostelId)
      .get();
    hostelName = (hostelSnap.data()?.name as string | undefined) ?? hostelName;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">
        New Outpass Request
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        Review your details below and fill in the reason and timing for your
        outpass.
      </p>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Your Details
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-text-secondary">Name</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.name}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Register Number</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.registerNumber ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Class</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.className ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Year</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.year ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Hostel</dt>
            <dd className="text-sm font-medium text-text-primary">
              {hostelName}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Room</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.roomNo ?? "—"}
              {user.floor ? ` (Floor ${user.floor})` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">Parent Phone</dt>
            <dd className="text-sm font-medium text-text-primary">
              {user.parentPhone ?? "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <NewOutpassForm />
      </section>
    </div>
  );
}
