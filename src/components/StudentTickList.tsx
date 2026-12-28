import Link from "next/link";

export interface TickListStudent {
  id: string;
  name: string;
  details: string;
  request: string;
}

/** Requests with a tick box each. Works from the ones left out, so everyone starts ticked. */
export function StudentTickList({
  students,
  leftOut,
  onChange,
}: {
  students: TickListStudent[];
  leftOut: string[];
  onChange: (leftOut: string[]) => void;
}) {
  return (
    <ul className="mt-2 divide-y divide-surface-border">
      {students.map((student) => (
        <li key={student.id} className="flex items-start gap-3 py-2.5">
          <input
            type="checkbox"
            aria-label={student.name}
            checked={!leftOut.includes(student.id)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? leftOut.filter((id) => id !== student.id)
                  : [...leftOut, student.id]
              )
            }
            className="mt-1 h-4 w-4 accent-primary"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text-primary">{student.name}</p>
            <p className="text-xs text-text-secondary">{student.details}</p>
            <p className="text-xs text-text-primary">{student.request}</p>
          </div>
          <Link
            href={`/staff/pass/${student.id}`}
            className="shrink-0 text-sm font-semibold text-primary hover:underline"
          >
            Open
          </Link>
        </li>
      ))}
    </ul>
  );
}
