"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { establishSession, registerWithRegisterNumber } from "@/lib/firebase/auth-helpers";
import { Footer } from "@/components/Footer";

const signupSchema = z.object({
  registerNumber: z.string().trim().min(1, "Register number is required"),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().min(10, "Enter a valid phone number"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  className: z.string().trim().min(1, "Class is required"),
  year: z.enum(["1", "2", "3", "4"]),
  // Free-text hostel name instead of a live dropdown: Firestore rules
  // require authentication to read the `hostels` collection, but signup
  // happens before the user is authenticated. Admin can reconcile this
  // free-text value against the real `hostels` collection later via
  // `/admin/hostels`.
  hostelId: z.string().trim().min(1, "Hostel name is required"),
  roomNo: z.string().trim().min(1, "Room number is required"),
  floor: z.string().trim().min(1, "Floor is required"),
  parentPhone: z.string().trim().min(10, "Enter a valid parent phone number"),
});

type SignupFormValues = z.infer<typeof signupSchema>;

const inputClassName =
  "w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary";

export default function SignupPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { year: "1" },
  });

  async function onSubmit(values: SignupFormValues) {
    setError(null);
    try {
      await registerWithRegisterNumber(values);
      await establishSession();
      router.push("/account/signature");
    } catch {
      setError(
        "Could not create your account. The register number may already be registered."
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface font-sans">
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <Image
          src="/logos/srit.png"
          alt="SRIT"
          width={64}
          height={86}
          className="mb-6 h-16 w-auto"
          priority
        />
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-text-primary">
          Student Sign Up
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Create your outpass account using your register number.
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <Field label="Register Number" error={errors.registerNumber?.message}>
            <input
              {...register("registerNumber")}
              className={inputClassName}
              placeholder="e.g. 21CS001"
            />
          </Field>

          <Field label="Full Name" error={errors.name?.message}>
            <input {...register("name")} className={inputClassName} />
          </Field>

          <Field label="Phone" error={errors.phone?.message}>
            <input {...register("phone")} className={inputClassName} />
          </Field>

          <Field label="Password" error={errors.password?.message}>
            <input
              type="password"
              {...register("password")}
              className={inputClassName}
            />
          </Field>

          <Field label="Class" error={errors.className?.message}>
            <input
              {...register("className")}
              className={inputClassName}
              placeholder="e.g. CSE-B"
            />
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
            <input
              {...register("hostelId")}
              className={inputClassName}
              placeholder="e.g. Boys Hostel A"
            />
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
            {isSubmitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-text-secondary">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
      </div>
      <Footer />
    </div>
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
