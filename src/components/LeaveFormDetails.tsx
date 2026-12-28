import { countOf } from "@/lib/names";
import { formatDate } from "@/lib/formatDate";
import type { LeaveForm } from "@/lib/types";

/** What the student wrote on the leave form. Optional fields left empty aren't shown. */
export function LeaveFormDetails({ form }: { form: LeaveForm }) {
  const rows: [label: string, value: string, wide?: boolean][] = [
    [
      "Leave",
      form.fromDate === form.toDate
        ? `${formatDate(form.fromDate)} (1 day)`
        : `${formatDate(form.fromDate)} to ${formatDate(form.toDate)} (${countOf(form.days, "day")})`,
      true,
    ],
    ["Days of Class Missed", String(form.classDaysMissed)],
    ["Lectures / Labs Missed", `${form.lecturesMissed} / ${form.labsMissed}`],
    ["Subjects", form.subjects, true],
    ["Earlier Leave This Semester", form.earlierLeave],
    ["Attendance", form.attendancePercent === null ? "" : `${form.attendancePercent}%`],
    ["Department", form.department],
    ["Academic Coordinator", form.acName],
    ["Student's Phone", form.studentPhone],
    ["Parent's Name", form.parentName],
    ["Address During Leave", form.address, true],
    ["Emergency Contact", [form.emergencyName, form.emergencyPhone].filter(Boolean).join(", ")],
    [
      "Transport",
      [
        form.transportToCity && `Campus to city: ${form.transportToCity}`,
        form.transportToDestination && `City to destination: ${form.transportToDestination}`,
      ]
        .filter(Boolean)
        .join(". "),
    ],
  ];
  return (
    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows
        .filter(([, value]) => value)
        .map(([label, value, wide]) => (
          <div key={label} className={wide ? "sm:col-span-2" : undefined}>
            <dt className="text-xs text-text-secondary">{label}</dt>
            <dd className="text-sm font-medium break-words text-text-primary">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
