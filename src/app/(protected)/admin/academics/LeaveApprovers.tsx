import {
  addCoordinator,
  removeCoordinator,
  setDepartmentHod,
  setFirstYearHod,
} from "@/lib/admin/academicActions";
import type { Department, UserProfile } from "@/lib/types";
import { RemoveButton } from "../RemoveButton";
import { PickPersonForm, type Person } from "./PickPersonForm";

const CARD = "rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm";

/** Who approves leave forms: each department's ACs and HOD, and the first years' HOD. */
export function LeaveApprovers({
  departments,
  firstYearHodUid,
  staff,
}: {
  departments: Department[];
  firstYearHodUid: string | null;
  /** Everyone with the AC or HOD role. */
  staff: UserProfile[];
}) {
  const withRole = (role: "academic_coordinator" | "hod"): Person[] =>
    staff
      .filter((p) => p.active !== false && p.roles.includes(role))
      .map((p) => ({ uid: p.uid, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  const coordinators = withRole("academic_coordinator");
  const hods = withRole("hod");

  // Someone who has lost the role, or whose account is off, can't approve any more.
  const hodForm = (label: string, current: string | null | undefined, action: (uid: string) => ReturnType<typeof setFirstYearHod>) => {
    const isWorking = !current || hods.some((p) => p.uid === current);
    return (
      <>
        <PickPersonForm
          key={current ?? "none"}
          action={action}
          label={label}
          people={hods}
          current={isWorking ? (current ?? "") : ""}
          button="Save"
        />
        {!isWorking && (
          <p className="mt-1 text-xs text-danger">
            The person chosen before can&apos;t approve any more. Choose someone else.
          </p>
        )}
      </>
    );
  };

  return (
    <section className="mt-10">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
        Leave Form Approvers
      </h2>
      <p className="mt-1 text-xs text-text-secondary">
        A leave form goes to the class tutor, then to the Academic Coordinator (AC) the student
        chooses, then to the HOD. Students only see the ACs of their own department.
      </p>
      {(coordinators.length === 0 || hods.length === 0) && (
        <p className="mt-3 rounded-md bg-accent/10 px-3 py-2 text-sm text-accent-dark">
          First add accounts with the Academic Coordinator and HOD roles on the Users page.
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <div className={CARD}>
          <h3 className="font-semibold text-text-primary">First years, all departments</h3>
          <p className="mt-3 mb-1 text-xs text-text-secondary">HOD</p>
          {hodForm("HOD of the first years", firstYearHodUid, setFirstYearHod)}
        </div>
        {departments.map((department) => (
          <div key={department.id} className={CARD}>
            <h3 className="font-semibold text-text-primary">{department.name}</h3>
            <p className="mt-3 mb-1 text-xs text-text-secondary">HOD, years 2 to 4</p>
            {hodForm(
              `HOD of ${department.name}`,
              department.hodUid,
              setDepartmentHod.bind(null, department.id)
            )}
            <p className="mt-4 text-xs text-text-secondary">Academic Coordinators, all years</p>
            <ul className="divide-y divide-surface-border">
              {(department.acUids ?? []).map((uid) => {
                const name = coordinators.find((p) => p.uid === uid)?.name;
                return (
                  <li
                    key={uid}
                    className="flex items-center justify-between gap-3 py-1 text-sm text-text-primary"
                  >
                    {name ?? <span className="text-danger">Can&apos;t approve any more</span>}
                    <RemoveButton
                      action={removeCoordinator.bind(null, department.id, uid)}
                      describe={`Remove ${name ?? "this person"} from ${department.name}`}
                    />
                  </li>
                );
              })}
            </ul>
            <div className="mt-2">
              <PickPersonForm
                action={addCoordinator.bind(null, department.id)}
                label={`Academic Coordinator of ${department.name}`}
                people={coordinators.filter((p) => !department.acUids?.includes(p.uid))}
                button="Add"
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
