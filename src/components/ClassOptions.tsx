import type { Department } from "@/lib/types";

/** The classes for a <select>, grouped by department. */
export function ClassOptions({ departments }: { departments: Department[] }) {
  return departments
    .filter((department) => department.classes.length > 0)
    .map((department) => (
      <optgroup key={department.id} label={department.name}>
        {department.classes.map((className) => (
          <option key={className} value={className}>
            {className}
          </option>
        ))}
      </optgroup>
    ));
}
