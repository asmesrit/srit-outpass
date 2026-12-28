"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FutureTimeInput } from "@/components/FutureTimeInput";
import type { LeaveRoute } from "@/lib/academics";
import { fromInputValue, isPastTime } from "@/lib/formatDate";
import { getMyLeaveRoute } from "@/lib/outpass/leaveActions";
import {
  EMPTY_LEAVE_FORM,
  leaveDatesProblem,
  leaveFormSchema,
  type LeaveFormInput,
} from "@/lib/outpass/leaveForm";
import { createOutpass } from "@/lib/outpass/studentActions";
import { LeaveFields } from "./LeaveFields";

const formSchema = z
  .object({
    type: z.enum(["outpass", "leave"], { error: "Choose outpass or leave" }),
    reason: z
      .string()
      .trim()
      .min(1, "Please provide a reason for leaving")
      .max(500, "Keep the reason under 500 letters"),
    leavingDateTime: z
      .string()
      .min(1, "Leaving date/time is required")
      .refine((v) => !isPastTime(fromInputValue(v) ?? ""), {
        message: "This time has already gone. Choose a time from now onwards.",
      }),
    enteringDateTimeExpected: z
      .string()
      .min(1, "Expected return date/time is required"),
    // Checked below, and only for leave.
    leave: z.custom<LeaveFormInput>(),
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
  )
  .superRefine((data, ctx) => {
    if (data.type !== "leave") return;
    const add = (field: PropertyKey[], message: string) =>
      ctx.addIssue({ code: "custom", path: ["leave", ...field], message });
    const form = leaveFormSchema.safeParse(data.leave);
    if (!form.success) {
      form.error.issues.forEach((issue) => add(issue.path, issue.message));
      return;
    }
    const leaving = fromInputValue(data.leavingDateTime);
    const returning = fromInputValue(data.enteringDateTimeExpected);
    const problem = leaving && returning && leaveDatesProblem(form.data, leaving, returning);
    if (problem) add([problem.field], problem.message);
  });

export type FormValues = z.infer<typeof formSchema>;

const REQUEST_TYPES = [
  { value: "outpass", label: "Outpass", hint: "No class is missed. Your wardens approve it." },
  { value: "leave", label: "Leave", hint: "You will miss class. Your tutor, AC and HOD approve it first." },
] as const;

/** The student's only AC, or the one they chose last time if that is still possible. */
const startingAc = (route: LeaveRoute, last: string) =>
  route.coordinators.length === 1
    ? route.coordinators[0]!.uid
    : route.coordinators.some((c) => c.uid === last)
      ? last
      : "";

/** `again` fills in a rejected leave request, to be corrected and sent once more. */
export function NewOutpassForm({
  leaveDefaults,
  again,
}: {
  leaveDefaults: Partial<LeaveFormInput>;
  again?: { values: FormValues; route: LeaveRoute | null; routeError: string | null };
}) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Who the leave form goes to. Loaded only when leave is chosen.
  const [route, setRoute] = useState<LeaveRoute | null>(again?.route ?? null);
  const [routeError, setRouteError] = useState<string | null>(again?.routeError ?? null);
  const [isLoadingRoute, startLoadingRoute] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: again?.values ?? {
      type: undefined,
      reason: "",
      leavingDateTime: "",
      enteringDateTimeExpected: "",
      leave: { ...EMPTY_LEAVE_FORM, ...leaveDefaults },
    },
  });
  const isLeave = useWatch({ control, name: "type" }) === "leave";

  function loadRoute() {
    if (route) return;
    setRouteError(null);
    startLoadingRoute(async () => {
      const result = await getMyLeaveRoute();
      if (!result.ok) {
        setRouteError(result.error);
        return;
      }
      setRoute(result.route);
      setValue("leave.acUid", startingAc(result.route, getValues("leave.acUid")));
    });
  }

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    const result = await createOutpass({
      reason: values.reason,
      isLeave: values.type === "leave",
      leaveForm: values.type === "leave" ? values.leave : null,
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
                {...register("type", {
                  onChange: (e) => e.target.value === "leave" && loadRoute(),
                })}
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
          {isLeave ? "Reason for leave" : "Reason for leaving"}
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

      {isLeave && isLoadingRoute && (
        <p className="text-sm text-text-secondary">Loading the leave form…</p>
      )}
      {isLeave && routeError && (
        <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {routeError}
        </p>
      )}
      {isLeave && route && <LeaveFields route={route} register={register} errors={errors.leave} />}

      {submitError && (
        <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {submitError}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting || (isLeave && !route)}
        className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Submitting…" : "Submit Request"}
      </button>
    </form>
  );
}
