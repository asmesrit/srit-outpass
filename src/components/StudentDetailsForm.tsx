"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { ActionResult } from "@/lib/admin/result";
import { floorLabel } from "@/lib/names";
import {
  ownDetailsSchema,
  studentDetailsSchema,
  type StudentDetails,
  type StudentDetailsInput,
} from "@/lib/studentDetails";
import type { StudentLists } from "@/lib/studentLists";
import { YEARS, wardensFor } from "@/lib/warden/coverage";
import type { AcademicYear, UserProfile } from "@/lib/types";

const inputClassName =
  "w-full rounded-md border border-surface-border bg-white px-3 py-2 text-sm font-normal text-text-primary outline-none focus:border-primary disabled:bg-surface";

/** A profile as this form shows it. A choice that isn't on the lists is left empty to pick again. */
function valuesFrom(profile: Partial<UserProfile>, lists: StudentLists) {
  const hostel =
    lists.hostels.find((h) => h.id === profile.hostelId) ??
    (lists.hostels.length === 1 ? lists.hostels[0] : undefined);
  const pick = (options: string[], value = "") =>
    options.length === 0 || options.includes(value) ? value : "";
  return {
    registerNumber: profile.registerNumber ?? "",
    name: profile.name ?? "",
    phone: profile.phone ?? "",
    parentPhone: profile.parentPhone ?? "",
    year: (profile.year ?? "") as AcademicYear,
    className: pick(
      lists.departments.flatMap((d) => d.classes),
      profile.className
    ),
    hostelId: hostel?.id ?? "",
    floor: pick(hostel?.floors ?? [], profile.floor),
    roomNo: profile.roomNo ?? "",
    personalEmail: profile.personalEmail ?? "",
  };
}

/**
 * The details of one student, for the student at sign-up and for the staff who
 * correct them. The wardens and tutor are shown, not chosen: they follow from
 * the block, floor, class and year.
 */
export function StudentDetailsForm({
  profile,
  lists,
  collegeEmail,
  own,
  submitLabel,
  onSubmit,
  onSaved,
}: {
  profile: Partial<UserProfile>;
  lists: StudentLists;
  collegeEmail: string;
  /** True when students fill in their own details. */
  own: boolean;
  submitLabel: string;
  onSubmit: (details: StudentDetails) => Promise<ActionResult>;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<StudentDetailsInput, unknown, StudentDetails>({
    resolver: zodResolver(own ? ownDetailsSchema : studentDetailsSchema),
    defaultValues: valuesFrom(profile, lists),
  });
  const [hostelId, floor, className, year] = useWatch({
    control,
    name: ["hostelId", "floor", "className", "year"],
  });

  const departments = lists.departments.filter((d) => d.classes.length > 0);
  const [departmentId, setDepartmentId] = useState(
    () => departments.find((d) => d.classes.includes(className))?.id ?? ""
  );
  const classes = departments.find((d) => d.id === departmentId)?.classes ?? [];
  const floors = lists.hostels.find((h) => h.id === hostelId)?.floors ?? [];

  const names = (uids: string[]) =>
    [...new Set(uids)].map((uid) => lists.staffNames[uid] ?? "Unknown").join(", ") ||
    "Not assigned yet";
  const place = { hostelId, floor, year };
  const deputy =
    hostelId && floor && year
      ? names(wardensFor(lists.wardenAssignments, place, "deputy_warden"))
      : "Choose the year, block and floor";
  const associate =
    hostelId && year
      ? names(wardensFor(lists.wardenAssignments, place, "chief_warden"))
      : "Choose the year and block";
  const tutor =
    className && year
      ? names(
          lists.tutorAssignments
            .filter((t) => t.className === className && t.year === year)
            .map((t) => t.tutorUid)
        )
      : "Choose the year and class";

  async function submit(details: StudentDetails) {
    setError(null);
    try {
      const result = await onSubmit(details);
      if (result.ok) onSaved();
      else setError(result.error);
    } catch {
      setError("Something went wrong. Please try again.");
    }
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      noValidate
      className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2"
    >
      <Field label="Full Name" error={errors.name?.message}>
        <input {...register("name")} autoComplete="off" className={inputClassName} />
      </Field>
      <Field label="Register Number" error={errors.registerNumber?.message}>
        <input
          {...register("registerNumber")}
          autoComplete="off"
          autoCapitalize="characters"
          className={inputClassName}
        />
      </Field>

      <Field label="Year" error={errors.year?.message}>
        <select {...register("year")} className={inputClassName}>
          <option value="">Select the year</option>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
      </Field>
      {departments.length > 0 && (
        <Field label="Department">
          <select
            name="department"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setValue("className", "");
            }}
            className={inputClassName}
          >
            <option value="">Select the department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Class" error={errors.className?.message}>
        {departments.length > 0 ? (
          <select {...register("className")} className={inputClassName}>
            <option value="">
              {departmentId ? "Select the class" : "Select the department first"}
            </option>
            {classes.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input {...register("className")} className={inputClassName} />
        )}
      </Field>

      <Field label="Hostel Block" error={errors.hostelId?.message}>
        <select
          {...register("hostelId", { onChange: () => setValue("floor", "") })}
          className={inputClassName}
        >
          <option value="">Select the block</option>
          {lists.hostels.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Floor" error={errors.floor?.message}>
        {floors.length > 0 ? (
          <select {...register("floor")} className={inputClassName}>
            <option value="">Select the floor</option>
            {floors.map((name) => (
              <option key={name} value={name}>
                {floorLabel(name)}
              </option>
            ))}
          </select>
        ) : (
          <input {...register("floor")} className={inputClassName} />
        )}
      </Field>
      <Field label="Room Number" error={errors.roomNo?.message}>
        <input {...register("roomNo")} autoComplete="off" className={inputClassName} />
      </Field>

      <Field label="College Email">
        <input value={collegeEmail} disabled className={inputClassName} />
      </Field>
      <Field
        label={own ? "Personal Email" : "Personal Email (optional)"}
        error={errors.personalEmail?.message}
      >
        <input
          {...register("personalEmail")}
          type="email"
          autoComplete={own ? "email" : "off"}
          className={inputClassName}
        />
      </Field>
      <Field label={own ? "Your Phone" : "Student's Phone"} error={errors.phone?.message}>
        <input
          {...register("phone")}
          type="tel"
          autoComplete={own ? "tel" : "off"}
          className={inputClassName}
        />
      </Field>
      <Field label="Parent's Phone" error={errors.parentPhone?.message}>
        <input {...register("parentPhone")} type="tel" autoComplete="off" className={inputClassName} />
      </Field>

      <dl
        aria-live="polite"
        className="grid grid-cols-1 gap-3 rounded-md bg-surface p-4 text-sm sm:col-span-2 sm:grid-cols-3"
      >
        <Person label="Deputy Warden" name={deputy} />
        <Person label="Associate Warden" name={associate} />
        <Person label="Class Tutor" name={tutor} />
      </dl>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-2"
        >
          {error}
        </div>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50 sm:col-span-2"
      >
        {isSubmitting ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-text-primary">
      {label}
      {children}
      {error && <span className="text-xs font-normal text-danger">{error}</span>}
    </label>
  );
}

function Person({ label, name }: { label: string; name: string }) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="font-medium text-text-primary">{name}</dd>
    </div>
  );
}
