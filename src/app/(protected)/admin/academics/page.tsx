import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import {
  addClasses,
  deleteDepartment,
  deleteTutorAssignment,
  removeClass,
} from "@/lib/admin/setupActions";
import { getAcademics } from "@/lib/academics";
import { resolveClass } from "@/lib/departments";
import type { TutorAssignment, UserProfile } from "@/lib/types";
import { AddNamesForm } from "../AddNamesForm";
import { RemoveButton } from "../RemoveButton";
import { CreateDepartmentForm } from "./CreateDepartmentForm";
import { CreateTutorAssignmentForm } from "./CreateTutorAssignmentForm";
import { LeaveApprovers } from "./LeaveApprovers";

export default async function AdminAcademicsPage() {
  await requireRole(["admin"]);

  const [{ departments, firstYearHodUid }, staffSnap, assignmentsSnap] = await Promise.all([
    getAcademics(),
    adminDb
      .collection("users")
      .where("roles", "array-contains-any", ["tutor", "academic_coordinator", "hod"])
      .get(),
    adminDb.collection("tutorAssignments").get(),
  ]);

  const staff = staffSnap.docs.map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile);
  const tutors = staff
    .filter((p) => p.roles.includes("tutor"))
    .map((p) => ({ uid: p.uid, name: p.name }));
  const tutorNameByUid = new Map(tutors.map((t) => [t.uid, t.name]));

  const assignments = assignmentsSnap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as TutorAssignment)
    .sort((a, b) => a.className.localeCompare(b.className) || a.year.localeCompare(b.year));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Academics</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Add departments and their classes, then choose the tutors, Academic Coordinators and HODs,
        so that leave requests reach the right people.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Departments &amp; Classes
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          Name classes without the year, such as CSE A, because a class keeps its name each year.
        </p>
        <div className="mt-3">
          <CreateDepartmentForm />
        </div>

        {departments.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">No departments yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            {departments.map((department) => (
              <div
                key={department.id}
                className="rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold text-text-primary">{department.name}</h3>
                  <RemoveButton
                    action={deleteDepartment.bind(null, department.id)}
                    describe={`Remove ${department.name}`}
                    confirmText={`Remove ${department.name} and its classes?`}
                  />
                </div>
                <ul className="mt-2 divide-y divide-surface-border">
                  {department.classes.map((className) => (
                    <li
                      key={className}
                      className="flex items-center justify-between gap-3 py-1 text-sm text-text-primary"
                    >
                      {className}
                      <RemoveButton
                        action={removeClass.bind(null, department.id, className)}
                        describe={`Remove class ${className}`}
                      />
                    </li>
                  ))}
                </ul>
                <AddNamesForm
                  action={addClasses.bind(null, department.id)}
                  label="Add Classes"
                  placeholder={`e.g. ${department.name} C`}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {departments.length > 0 && (
        <LeaveApprovers departments={departments} firstYearHodUid={firstYearHodUid} staff={staff} />
      )}

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Tutor-Class Assignments
        </h2>
        <div className="mt-3">
          <CreateTutorAssignmentForm tutors={tutors} departments={departments} />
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
                      {tutorNameByUid.get(a.tutorUid) ?? "Unknown account"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.className}
                      {resolveClass(departments, a.className) !== a.className && (
                        <p className="text-xs text-danger">Not on the class list</p>
                      )}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">Year {a.year}</td>
                    <td className="px-4 py-2">
                      <RemoveButton
                        action={deleteTutorAssignment.bind(null, a.id)}
                        describe={`Remove the tutor for ${a.className}, year ${a.year}`}
                      />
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
