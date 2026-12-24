"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClassOptions } from "@/components/ClassOptions";
import { setStudentPlace } from "@/lib/admin/setupActions";
import { floorLabel } from "@/lib/names";
import type { Department, Hostel } from "@/lib/types";

/**
 * Lets the admin set a student's block, floor and class. Shows in red anything
 * that isn't on the admin's lists (typed by hand at sign-up), because it
 * decides which wardens and tutor get the student's requests.
 */
export function StudentPlaceEditor({
  student,
  hostels,
  departments,
}: {
  student: { uid: string; name: string; hostelId?: string; floor?: string; className?: string };
  hostels: Hostel[];
  departments: Department[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [hostelId, setHostelId] = useState(student.hostelId ?? "");
  const [floor, setFloor] = useState(student.floor ?? "");
  const [className, setClassName] = useState(student.className ?? "");

  const hostel = hostels.find((h) => h.id === hostelId);
  const floors = hostel?.floors ?? [];
  const classes = departments.flatMap((d) => d.classes);

  const changed =
    hostelId !== (student.hostelId ?? "") ||
    floor !== (student.floor ?? "") ||
    className !== (student.className ?? "");

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await setStudentPlace({ uid: student.uid, hostelId, floor, className });
      if (result.ok) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex min-w-40 flex-col gap-1">
      <PlaceSelect
        label={`Block for ${student.name}`}
        value={hostelId}
        valid={!!hostel}
        placeholder="Select block"
        disabled={isPending}
        onChange={(value) => {
          setHostelId(value);
          const nextFloors = hostels.find((h) => h.id === value)?.floors ?? [];
          // Keep the floor only where it can still be right.
          if (nextFloors.length > 0 && !nextFloors.includes(floor)) setFloor("");
        }}
      >
        {hostels.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </PlaceSelect>

      {floors.length > 0 && (
        <PlaceSelect
          label={`Floor for ${student.name}`}
          value={floor}
          valid={floors.includes(floor)}
          placeholder="Select floor"
          disabled={isPending}
          onChange={setFloor}
        >
          {floors.map((name) => (
            <option key={name} value={name}>
              {floorLabel(name)}
            </option>
          ))}
        </PlaceSelect>
      )}

      {classes.length > 0 && (
        <PlaceSelect
          label={`Class for ${student.name}`}
          value={className}
          valid={classes.includes(className)}
          placeholder="Select class"
          disabled={isPending}
          onChange={setClassName}
        >
          <ClassOptions departments={departments} />
        </PlaceSelect>
      )}

      {changed && (
        <button
          type="button"
          disabled={isPending}
          onClick={handleSave}
          className="rounded-md bg-primary px-2 py-1 text-xs font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function PlaceSelect({
  label,
  value,
  valid,
  placeholder,
  disabled,
  onChange,
  children,
}: {
  label: string;
  value: string;
  valid: boolean;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <select
        aria-label={label}
        value={valid ? value : ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border bg-white px-2 py-1 text-xs text-text-primary disabled:opacity-60 ${
          valid ? "border-surface-border" : "border-danger"
        }`}
      >
        {!valid && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {children}
      </select>
      {!valid && value && (
        <p className="text-xs text-danger">Typed at sign-up: &quot;{value}&quot;</p>
      )}
    </div>
  );
}
