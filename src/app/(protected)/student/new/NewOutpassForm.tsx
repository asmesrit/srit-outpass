"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FutureTimeInput } from "@/components/FutureTimeInput";
import { fromInputValue, isPastTime } from "@/lib/formatDate";
import { createOutpass } from "@/lib/outpass/studentActions";

const formSchema = z
  .object({
    type: z.enum(["outpass", "leave"], { error: "Choose outpass or leave" }),
    reason: z.string().trim().min(1, "Please provide a reason for leaving"),
    leavingDateTime: z
      .string()
      .min(1, "Leaving date/time is required")
      .refine((v) => !isPastTime(fromInputValue(v) ?? ""), {
        message: "This time has already gone. Choose a time from now onwards.",
      }),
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

const REQUEST_TYPES = [
  { value: "outpass", label: "Outpass", hint: "No class is missed. Your wardens approve it." },
  { value: "leave", label: "Leave", hint: "You will miss class. Your tutor must approve it too." },
] as const;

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
      type: undefined,
      reason: "",
      leavingDateTime: "",
      enteringDateTimeExpected: "",
    },
  });

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    const result = await createOutpass({
      reason: values.reason,
      isLeave: values.type === "leave",
      leavingDateTime: fromInputValue(values.leavingDateTime) ?? "",
      enteringDateTimeExpected: fromInputValue(values.enteringDateTimeExpected) ?? "",
    });
    if (result.ok) {
      router.push(`/student/pass/${result.id}`);
    } else {
      setSubmitError(result.error);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <fieldset>
        <legend className="text-sm font-medium text-text-primary">What do you need?</legend>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {REQUEST_TYPES.map((type) => (
            <label
              key={type.value}
              className="flex cursor-pointer items-start gap-3 rounded-md border border-surface-border bg-surface px-3 py-3 has-checked:border-primary has-checked:bg-primary/5"
            >
              <input
                type="radio"
                value={type.value}
                className="mt-1 accent-primary"
                {...register("type")}
              />
              <span>
                <span className="block text-sm font-semibold text-text-primary">{type.label}</span>
                <span className="block text-xs text-text-secondary">{type.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.type && <p className="mt-1 text-xs text-danger">{errors.type.message}</p>}
      </fieldset>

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
          <FutureTimeInput
            id="leavingDateTime"
            className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            {...register("leavingDateTime")}
          />
          {errors.leavingDateTime && (
            <p className="mt-1 text-xs text-danger">
              {errors.leavingDateTime.message}
            </p>
          )}
          <p className="mt-1 text-xs text-text-secondary">
            The gate won&apos;t let you out before this time.
          </p>
        </div>

        <div>
          <label
            htmlFor="enteringDateTimeExpected"
            className="block text-sm font-medium text-text-primary"
          >
            Expected return date &amp; time
          </label>
          <FutureTimeInput
            id="enteringDateTimeExpected"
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
