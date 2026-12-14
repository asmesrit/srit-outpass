"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createOutpass } from "@/lib/outpass/studentActions";

const formSchema = z
  .object({
    reason: z.string().trim().min(1, "Please provide a reason for leaving"),
    leavingDateTime: z.string().min(1, "Leaving date/time is required"),
    enteringDateTimeExpected: z
      .string()
      .min(1, "Expected return date/time is required"),
  })
  .refine(
    (data) =>
      !data.leavingDateTime ||
      !data.enteringDateTimeExpected ||
      new Date(data.enteringDateTimeExpected).getTime() >
        new Date(data.leavingDateTime).getTime(),
    {
      message: "Expected return must be after the leaving time",
      path: ["enteringDateTimeExpected"],
    }
  );

type FormValues = z.infer<typeof formSchema>;

export function NewOutpassForm() {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      reason: "",
      leavingDateTime: "",
      enteringDateTimeExpected: "",
    },
  });

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    try {
      // datetime-local inputs produce a local time string with no timezone
      // offset (e.g. "2026-12-14T18:30"); convert to a real ISO instant
      // before sending it to the server action.
      const { id } = await createOutpass({
        reason: values.reason,
        leavingDateTime: new Date(values.leavingDateTime).toISOString(),
        enteringDateTimeExpected: new Date(
          values.enteringDateTimeExpected
        ).toISOString(),
      });
      router.push(`/student/pass/${id}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit request."
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div>
        <label
          htmlFor="reason"
          className="block text-sm font-medium text-text-primary"
        >
          Reason for leaving
        </label>
        <textarea
          id="reason"
          rows={4}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="e.g. Visiting home for the weekend"
          {...register("reason")}
        />
        {errors.reason && (
          <p className="mt-1 text-xs text-danger">{errors.reason.message}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="leavingDateTime"
            className="block text-sm font-medium text-text-primary"
          >
            Leaving date &amp; time
          </label>
          <input
            id="leavingDateTime"
            type="datetime-local"
            className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            {...register("leavingDateTime")}
          />
          {errors.leavingDateTime && (
            <p className="mt-1 text-xs text-danger">
              {errors.leavingDateTime.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="enteringDateTimeExpected"
            className="block text-sm font-medium text-text-primary"
          >
            Expected return date &amp; time
          </label>
          <input
            id="enteringDateTimeExpected"
            type="datetime-local"
            className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            {...register("enteringDateTimeExpected")}
          />
          {errors.enteringDateTimeExpected && (
            <p className="mt-1 text-xs text-danger">
              {errors.enteringDateTimeExpected.message}
            </p>
          )}
        </div>
      </div>

      {submitError && (
        <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {submitError}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Submitting…" : "Submit Request"}
      </button>
    </form>
  );
}
