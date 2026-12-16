import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import type { TutorAssignment } from "@/lib/types";
import { CreateTutorAssignmentForm } from "./CreateTutorAssignmentForm";
import { DeleteTutorAssignmentButton } from "./DeleteTutorAssignmentButton";

export default async function AdminAcademicsPage() {
  await requireRole(["admin"]);

  const [tutorsSnap, assignmentsSnap] = await Promise.all([
    adminDb.collection("users").where("roles", "array-contains", "tutor").get(),
    adminDb.collection("tutorAssignments").get(),
  ]);

  const tutors = tutorsSnap.docs.map((doc) => ({
    uid: doc.id,
    name: doc.data().name as string,
  }));
  const tutorNameByUid = new Map(tutors.map((t) => [t.uid, t.name]));

  const assignments = assignmentsSnap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as TutorAssignment
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Academics</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Assign tutors to classes so student requests route to the right person.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tutor-Class Assignments
        </h2>
        <div className="mt-3">
          <CreateTutorAssignmentForm tutors={tutors} />
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-120 border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Tutor</th>
                <th className="px-4 py-2 font-medium">Class</th>
                <th className="px-4 py-2 font-medium">Year</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-text-secondary">
                    No tutor-class assignments yet.
                  </td>
                </tr>
              ) : (
                assignments.map((a) => (
                  <tr key={a.id} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">
                      {tutorNameByUid.get(a.tutorUid) ?? a.tutorUid}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">{a.className}</td>
                    <td className="px-4 py-2 text-text-secondary">Year {a.year}</td>
                    <td className="px-4 py-2 text-right">
                      <DeleteTutorAssignmentButton id={a.id} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
