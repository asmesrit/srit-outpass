"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { completeStudentOnboarding } from "@/lib/auth/studentOnboarding";

const formSchema = z.object({
  registerNumber: z.string().trim().min(1, "Register number is required"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(10, "Enter a valid phone number"),
  className: z.string().trim().min(1, "Class is required"),
  year: z.enum(["1", "2", "3", "4"]),
  hostelId: z.string().trim().min(1, "Hostel name is required"),
  roomNo: z.string().trim().min(1, "Room number is required"),
  floor: z.string().trim().min(1, "Floor is required"),
  parentPhone: z.string().trim().min(10, "Enter a valid parent phone number"),
});

type FormValues = z.infer<typeof formSchema>;

const inputClassName =
  "w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary";

export function ProfileSetupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { year: "1" },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const result = await completeStudentOnboarding(values);
    if (result.ok) {
      router.push("/account/signature");
    } else {
      setError(result.error);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {error && (
        <div className="col-span-1 rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-2">
          {error}
        </div>
      )}

      <Field label="Register Number" error={errors.registerNumber?.message}>
        <input {...register("registerNumber")} className={inputClassName} placeholder="e.g. 21CS001" />
      </Field>

      <Field label="Full Name" error={errors.name?.message}>
        <input {...register("name")} className={inputClassName} />
      </Field>

      <Field label="Phone" error={errors.phone?.message}>
        <input {...register("phone")} className={inputClassName} />
      </Field>

      <Field label="Class" error={errors.className?.message}>
        <input {...register("className")} className={inputClassName} placeholder="e.g. CSE-B" />
      </Field>

      <Field label="Year" error={errors.year?.message}>
        <select {...register("year")} className={inputClassName}>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="4">4</option>
        </select>
      </Field>

      <Field label="Hostel Name" error={errors.hostelId?.message}>
        <input {...register("hostelId")} className={inputClassName} placeholder="e.g. Boys Hostel A" />
      </Field>

      <Field label="Room No" error={errors.roomNo?.message}>
        <input {...register("roomNo")} className={inputClassName} />
      </Field>

      <Field label="Floor" error={errors.floor?.message}>
        <input {...register("floor")} className={inputClassName} />
      </Field>

      <Field label="Parent Phone" error={errors.parentPhone?.message}>
        <input {...register("parentPhone")} className={inputClassName} />
      </Field>

      <button
        type="submit"
        disabled={isSubmitting}
        className="col-span-1 mt-2 w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50 sm:col-span-2"
      >
        {isSubmitting ? "Saving..." : "Continue to Signature"}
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
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-text-primary">{label}</label>
      {children}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
