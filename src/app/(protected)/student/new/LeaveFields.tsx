"use client";

import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { LeaveRoute } from "@/lib/academics";
import type { LeaveFormInput } from "@/lib/outpass/leaveForm";
import type { FormValues } from "./NewOutpassForm";

const inputClassName =
  "mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

interface Field {
  name: Exclude<keyof LeaveFormInput, "acUid">;
  label: string;
  type?: "text" | "date" | "tel" | "number";
  step?: string;
  max?: number;
  placeholder?: string;
  wide?: boolean;
}

const REQUIRED: Field[] = [
  { name: "fromDate", label: "First day of leave", type: "date" },
  { name: "toDate", label: "Last day of leave", type: "date" },
  { name: "classDaysMissed", label: "Days of class you will miss", type: "number", step: "0.5", placeholder: "e.g. 1.5" },
  { name: "lecturesMissed", label: "Lectures you will miss", type: "number", placeholder: "e.g. 6" },
  { name: "labsMissed", label: "Labs you will miss", type: "number", placeholder: "0 if none" },
  { name: "subjects", label: "Subjects you will miss", placeholder: "e.g. Maths, DBMS, DBMS Lab", wide: true },
  { name: "parentName", label: "Parent's name" },
  { name: "address", label: "Address during the leave", wide: true },
];

const OPTIONAL: Field[] = [
  { name: "earlierLeave", label: "Leave taken earlier this semester", placeholder: "e.g. 2 days in November" },
  { name: "attendancePercent", label: "Attendance so far (%)", type: "number", step: "any", max: 100 },
  { name: "emergencyName", label: "Emergency contact person" },
  { name: "emergencyPhone", label: "Emergency contact's phone", type: "tel" },
  { name: "transportToCity", label: "Transport from campus to city", placeholder: "e.g. College bus" },
  { name: "transportToDestination", label: "Transport from city to destination", placeholder: "e.g. Train" },
];

/** The part of the request that only leave needs: the college's HL2 form. */
export function LeaveFields({
  route,
  register,
  errors,
}: {
  route: LeaveRoute;
  register: UseFormRegister<FormValues>;
  errors: FieldErrors<LeaveFormInput> | undefined;
}) {
  const field = ({ name, label, type = "text", wide, ...input }: Field) => (
    <div key={name} className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={name} className="block text-sm font-medium text-text-primary">
        {label}
      </label>
      <input
        id={name}
        type={type}
        {...(type === "number" ? { min: 0, inputMode: "decimal" as const } : {})}
        {...input}
        aria-invalid={Boolean(errors?.[name])}
        className={inputClassName}
        {...register(`leave.${name}`)}
      />
      {errors?.[name] && <p className="mt-1 text-xs text-danger">{errors[name]?.message}</p>}
    </div>
  );

  return (
    <div className="space-y-5 rounded-lg border border-surface-border p-4">
      <div>
        <h2 className="text-sm font-semibold text-text-primary">Leave Form (HL2)</h2>
        <p className="mt-1 text-xs text-text-secondary">
          Goes to your tutor ({route.tutors.join(", ")}), then your Academic Coordinator, then the
          HOD ({route.hod}). Your wardens get it after that. Your name, class, phone numbers and
          signature are added for you.
        </p>
      </div>

      <div>
        <label htmlFor="acUid" className="block text-sm font-medium text-text-primary">
          Your Academic Coordinator ({route.department})
        </label>
        <select
          id="acUid"
          aria-invalid={Boolean(errors?.acUid)}
          className={inputClassName}
          {...register("leave.acUid")}
        >
          <option value="">Choose a name</option>
          {route.coordinators.map((c) => (
            <option key={c.uid} value={c.uid}>
              {c.name}
            </option>
          ))}
        </select>
        {errors?.acUid && <p className="mt-1 text-xs text-danger">{errors.acUid.message}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{REQUIRED.map(field)}</div>

      <fieldset>
        <legend className="text-sm font-semibold text-text-secondary">Optional</legend>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">{OPTIONAL.map(field)}</div>
      </fieldset>
    </div>
  );
}
