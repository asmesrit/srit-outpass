import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { getClassesForTutor } from "@/lib/tutor/routing";
import type { Outpass } from "@/lib/types";
import { TutorQueueCard } from "./TutorQueueCard";

export default async function TutorQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string }>;
}) {
  const user = await requireRole(["tutor", "admin"]);
  const { highlight } = await searchParams;

  // Tutor approval doesn't wait on parent verification (the two are
  // independent tracks — see stateMachine.ts), so a request shows up here
  // the moment it's submitted, not just once PARENT_VERIFIED. We fetch
  // every outpass still pre-TUTOR_APPROVED and drop any the tutor has
  // already decided on (status may not have moved yet if the parent track
  // is still pending), then filter in JS against which (className, year)
  // combos this tutor is assigned to (see src/lib/tutor/routing.ts) —
  // `studentSnapshot` already carries both fields, so no extra per-student
  // reads are needed here. Fine at pilot scale (one class's worth of
  // pending approvals at a time). Admin sees every class's queue (acting
  // as the super-role — see adminActions.ts).
  const isAdmin = user.roles.includes("admin");
  const myClasses = isAdmin ? null : new Set(
    (await getClassesForTutor(user.uid)).map((c) => `${c.className}|${c.year}`)
  );

  const snap = await adminDb
    .collection("outpasses")
    .where("status", "in", ["PENDING_SLOT", "SLOT_ALLOTTED", "PARENT_VERIFIED"])
    .get();

  const myOutpasses = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass)
    .filter((o) => !o.tutorApproval)
    .filter(
      (o) =>
        isAdmin ||
        myClasses!.has(`${o.studentSnapshot.className}|${o.studentSnapshot.year}`)
    );

  myOutpasses.sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Approval Queue</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Outpass requests from your students awaiting your approval. You
            can approve before or after the warden&apos;s parent verification.
          </p>
        </div>
        {myOutpasses.length > 0 && (
          <span className="shrink-0 rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent-dark">
            {myOutpasses.length} pending
          </span>
        )}
      </div>

      {myOutpasses.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon="check"
            title="You're all caught up"
            description="No outpass requests are waiting on your approval right now."
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {myOutpasses.map((outpass) => (
            <li
              key={outpass.id}
              id={`outpass-${outpass.id}`}
              className={`rounded-lg border bg-surface-card p-5 shadow-sm ${
                highlight === outpass.id
                  ? "border-accent ring-2 ring-accent/40"
                  : "border-surface-border"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {outpass.studentSnapshot.name}{" "}
                    <span className="font-normal text-text-secondary">
                      ({outpass.studentSnapshot.registerNumber})
                    </span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    {outpass.studentSnapshot.className} · {outpass.studentSnapshot.hostelName} ·
                    Room {outpass.studentSnapshot.roomNo}
                  </p>
                </div>
                <StatusBadge status={outpass.status} />
              </div>

              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-text-secondary">Reason</dt>
                  <dd className="text-text-primary">{outpass.reason}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Leaving</dt>
                  <dd className="text-text-primary">
                    {formatDateTime(outpass.leavingDateTime)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Expected Return</dt>
                  <dd className="text-text-primary">
                    {formatDateTime(outpass.enteringDateTimeExpected)}
                  </dd>
                </div>
              </dl>

              <TutorQueueCard outpassId={outpass.id} />
            </li>
          ))}
        </ul>
      )}
      {highlight && (
        <script
          dangerouslySetInnerHTML={{
            __html: `document.getElementById(${JSON.stringify(`outpass-${highlight}`)})?.scrollIntoView({block:"center"});`,
          }}
        />
      )}
    </div>
  );
}
