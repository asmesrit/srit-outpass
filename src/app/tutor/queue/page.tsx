import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { StatusBadge } from "@/components/StatusBadge";
import type { Outpass, UserProfile } from "@/lib/types";
import { TutorQueueCard } from "./TutorQueueCard";

export default async function TutorQueuePage() {
  const user = await requireRole(["tutor"]);

  // Outpasses can't be queried by tutorId directly (tutorId lives on the
  // student's user doc, not on the outpass), so fetch every PARENT_VERIFIED
  // outpass and filter in JS by checking each student's tutorId. Fine at
  // pilot scale (one class's worth of pending approvals at a time).
  const snap = await adminDb
    .collection("outpasses")
    .where("status", "==", "PARENT_VERIFIED")
    .get();

  const candidates = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Outpass);

  const myOutpasses: Outpass[] = [];
  await Promise.all(
    candidates.map(async (outpass) => {
      const studentSnap = await adminDb.collection("users").doc(outpass.studentId).get();
      const studentData = studentSnap.data() as UserProfile | undefined;
      if (studentData?.tutorId === user.uid) {
        myOutpasses.push(outpass);
      }
    })
  );

  myOutpasses.sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Approval Queue</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Outpass requests whose parent verification is complete and are now
        awaiting your approval.
      </p>

      {myOutpasses.length === 0 ? (
        <p className="mt-8 rounded-lg border border-surface-border bg-surface-card p-6 text-sm text-text-secondary">
          No pending requests right now.
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {myOutpasses.map((outpass) => (
            <li
              key={outpass.id}
              className="rounded-lg border border-surface-border bg-surface-card p-5"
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
                    {new Date(outpass.leavingDateTime).toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Expected Return</dt>
                  <dd className="text-text-primary">
                    {new Date(outpass.enteringDateTimeExpected).toLocaleString()}
                  </dd>
                </div>
              </dl>

              <TutorQueueCard outpassId={outpass.id} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
