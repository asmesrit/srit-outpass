import { PageLinks } from "@/components/PageLinks";
import { removeAllImportedStudents, removeImportedStudent } from "@/lib/admin/importActions";
import { requireRole } from "@/lib/auth/session";
import { studentImports } from "@/lib/auth/studentImports";
import { listHostels } from "@/lib/hostels";
import { floorLabel } from "@/lib/names";
import type { ImportedStudent } from "@/lib/studentImport";
import { RemoveButton } from "../../admin/RemoveButton";
import { StudentTabs } from "../StudentTabs";
import { ImportForm } from "./ImportForm";

const PER_PAGE = 25;

export default async function ImportStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ after?: string }>;
}) {
  await requireRole(["admin"]);
  const { after } = await searchParams;

  const byNumber = studentImports().orderBy("registerNumber");
  const [count, snap, hostels] = await Promise.all([
    studentImports().count().get(),
    (after ? byNumber.startAfter(after) : byNumber).limit(PER_PAGE + 1).get(),
    listHostels(),
  ]);
  const total = count.data().count;
  const students = snap.docs.slice(0, PER_PAGE).map((doc) => doc.data() as ImportedStudent);
  const last = students[students.length - 1];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <StudentTabs current="/staff/import" isAdmin />
      <h1 className="text-2xl font-semibold text-text-primary">Import from Excel</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Students on your list need no access code and no approval. They just press Sign in with
        Google on the login page and choose their college email.
      </p>

      <div className="mt-6">
        <ImportForm />
      </div>

      <section className="mt-10">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Imported, Not Signed In Yet ({total})
          </h2>
          {total > 0 && (
            <RemoveButton
              action={removeAllImportedStudents}
              label="Remove All"
              describe="Remove all imported students"
              confirmText={`Remove all ${total} students from this list? Students who have already signed in keep their accounts.`}
            />
          )}
        </div>
        {students.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">Nobody is on the list.</p>
        ) : (
          <ul className="mt-3 divide-y divide-surface-border rounded-lg border border-surface-border bg-surface-card">
            {students.map((s) => (
              <li key={s.email} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-text-primary">
                    {s.name}{" "}
                    <span className="font-normal text-text-secondary">({s.registerNumber})</span>
                  </p>
                  <p className="break-words text-xs text-text-secondary">
                    {s.email} · {s.className}, year {s.year} ·{" "}
                    {hostels.find((h) => h.id === s.hostelId)?.name ?? "Removed block"},{" "}
                    {floorLabel(s.floor)}
                  </p>
                </div>
                <RemoveButton
                  action={removeImportedStudent.bind(null, s.email)}
                  describe={`Remove ${s.name}`}
                  confirmText={`Remove ${s.name} from the list?`}
                />
              </li>
            ))}
          </ul>
        )}
        <PageLinks
          firstHref={after ? "/staff/import" : null}
          nextHref={
            snap.docs.length > PER_PAGE && last
              ? `/staff/import?after=${encodeURIComponent(last.registerNumber)}`
              : null
          }
        />
      </section>
    </div>
  );
}
