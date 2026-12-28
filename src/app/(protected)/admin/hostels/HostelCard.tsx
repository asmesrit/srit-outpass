import { addFloors, deleteHostel, removeFloor } from "@/lib/admin/setupActions";
import { floorLabel } from "@/lib/names";
import { coversFloor, yearsWithoutWarden } from "@/lib/warden/coverage";
import type { Hostel, WardenAssignment } from "@/lib/types";
import { AddNamesForm } from "../AddNamesForm";
import { RemoveButton } from "../RemoveButton";

/** One block: its associate warden, and each floor with its deputy warden. */
export function HostelCard({
  hostel,
  assignments,
  wardenNames,
}: {
  hostel: Hostel;
  /** Only this block's assignments. */
  assignments: WardenAssignment[];
  wardenNames: Map<string, string>;
}) {
  const associates = assignments.filter((a) => a.level === "chief_warden");
  const deputies = assignments.filter((a) => a.level === "deputy_warden");
  const floors = hostel.floors ?? [];

  return (
    <div className="rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-text-primary">{hostel.name}</h3>
          <p className="text-xs capitalize text-text-secondary">{hostel.type}</p>
        </div>
        <RemoveButton
          action={deleteHostel.bind(null, hostel.id)}
          describe={`Remove ${hostel.name}`}
          confirmText={`Remove ${hostel.name}?`}
        />
      </div>

      <div className="mt-3 text-sm">
        <p className="text-xs text-text-secondary">Associate Warden</p>
        <Wardens assignments={associates} names={wardenNames} missing="No associate warden" />
      </div>

      <p className="mt-4 text-xs text-text-secondary">Floors and Deputy Wardens</p>
      {floors.length === 0 ? (
        <div className="mt-1 text-sm">
          <Wardens assignments={deputies} names={wardenNames} missing="No deputy warden" />
          <p className="mt-1 text-xs text-text-secondary">
            No floors added yet, so every deputy warden here gets all requests.
          </p>
        </div>
      ) : (
        <ul className="mt-1 divide-y divide-surface-border">
          {floors.map((floor) => (
            <li key={floor} className="flex items-start justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-text-primary">{floorLabel(floor)}</p>
                <Wardens
                  assignments={deputies.filter((a) => coversFloor(a, floor))}
                  names={wardenNames}
                  missing="No deputy warden"
                />
              </div>
              <RemoveButton
                action={removeFloor.bind(null, hostel.id, floor)}
                describe={`Remove ${floorLabel(floor)} from ${hostel.name}`}
              />
            </li>
          ))}
        </ul>
      )}

      <AddNamesForm
        action={addFloors.bind(null, hostel.id)}
        label="Add Floors"
        placeholder="e.g. Ground, 1, 2"
      />
    </div>
  );
}

function Wardens({
  assignments,
  names,
  missing,
}: {
  assignments: WardenAssignment[];
  names: Map<string, string>;
  missing: string;
}) {
  const uncovered = yearsWithoutWarden(assignments);
  return (
    <>
      {assignments.map((a) => (
        <p key={a.id} className="text-text-secondary">
          {names.get(a.wardenUid) ?? "Unknown account"}
          {a.year !== "all" && ` (Year ${a.year})`}
        </p>
      ))}
      {uncovered.length > 0 && (
        <p className="text-xs font-medium text-danger">
          {missing}
          {assignments.length > 0 && ` for year ${uncovered.join(", ")}`}
        </p>
      )}
    </>
  );
}
