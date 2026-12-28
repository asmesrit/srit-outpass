import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { isPastTime, toInputValue } from "@/lib/formatDate";
import { floorLabel } from "@/lib/names";
import { findUnresolvedLateReturn } from "@/lib/outpass/lateness";
import { getMyLeaveRoute } from "@/lib/outpass/leaveActions";
import { toLeaveFormInput } from "@/lib/outpass/leaveForm";
import type { Outpass } from "@/lib/types";
import { NewOutpassForm } from "./NewOutpassForm";

/** A rejected leave request of this student, ready to be corrected. */
async function getRejectedLeave(id: string | undefined, uid: string) {
  if (!id || !/^[\w-]+$/.test(id)) return undefined;
  const outpass = (await adminDb.collection("outpasses").doc(id).get()).data() as
    | Outpass
    | undefined;
  if (outpass?.studentId !== uid || outpass.status !== "CLOSED_REJECTED" || !outpass.leaveForm) {
    return undefined;
  }
  const result = await getMyLeaveRoute();
  const leave = toLeaveFormInput(outpass.leaveForm);
  const coordinators = result.ok ? result.route.coordinators : [];
  // Times that have gone have to be chosen again.
  const stillAhead = (iso: string) => (isPastTime(iso) ? "" : toInputValue(new Date(iso)));
  return {
    route: result.ok ? result.route : null,
    routeError: result.ok ? null : result.error,
    values: {
      type: "leave" as const,
      reason: outpass.reason,
      leavingDateTime: stillAhead(outpass.leavingDateTime),
      enteringDateTimeExpected: stillAhead(outpass.enteringDateTimeExpected),
      leave: {
        ...leave,
        acUid: coordinators.some((c) => c.uid === leave.acUid) ? leave.acUid : "",
      },
    },
  };
}

export default async function NewOutpassPage({
  searchParams,
}: {
  searchParams: Promise<{ again?: string }>;
}) {
  const user = await requireRole(["student"]);

  if (user.approval) redirect("/student");
  if (!user.signatureUrl) {
    redirect("/account/signature");
  }

  const unresolvedLate = await findUnresolvedLateReturn(user.uid);
  if (unresolvedLate) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-semibold text-text-primary">New Request</h1>
        <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-6 text-amber-900">
          <p className="text-sm font-semibold">You returned late without explaining why.</p>
          <p className="mt-1 text-sm">
            Before requesting a new outpass, please add a reason on pass{" "}
            <span className="font-semibold">{unresolvedLate.passCode}</span>.
          </p>
          <Link
            href={`/student/pass/${unresolvedLate.id}`}
            className="mt-3 inline-block text-sm font-semibold underline"
          >
            Go to that pass →
          </Link>
        </div>
      </div>
    );
  }

  const again = await getRejectedLeave((await searchParams).again, user.uid);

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
        New Request
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        Check your details below, then choose an outpass or leave.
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
              {user.floor ? ` (${floorLabel(user.floor)})` : ""}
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
        <NewOutpassForm leaveDefaults={user.leaveDefaults ?? {}} again={again} />
      </section>
    </div>
  );
}
