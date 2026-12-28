import { z } from "zod";
import { dayKey } from "@/lib/formatDate";
import { phoneSchema } from "@/lib/studentDetails";
import type { LeaveForm } from "@/lib/types";

// What the student types on the leave form. The same rules check it in the
// browser and again on the server.

const text = (message: string, max: number) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(max, `Keep this under ${max} letters`)
    .transform((value) => value.replace(/\s+/g, " "));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} letters`)
    .transform((value) => value.replace(/\s+/g, " "));

const isDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);

const number = (message: string, isValid: (n: number) => boolean) =>
  z
    .string({ error: message })
    .trim()
    .refine((value) => value !== "" && isValid(Number(value)), message)
    .transform(Number);

const count = (message: string) =>
  number(message, (n) => Number.isInteger(n) && n >= 0 && n <= 200);

/** Both days counted: from the 30th to the 31st is 2 days. */
export const daysBetween = (fromDate: string, toDate: string) =>
  Math.round((Date.parse(toDate) - Date.parse(fromDate)) / (24 * 60 * 60 * 1000)) + 1;

export const leaveFormSchema = z
  .object({
    acUid: z.string().min(1, "Choose your Academic Coordinator"),
    fromDate: z.string().refine(isDay, "Choose the first day of leave"),
    toDate: z.string().refine(isDay, "Choose the last day of leave"),
    classDaysMissed: number(
      "Enter the days of class you will miss, such as 1 or 1.5",
      (n) => n >= 0.5 && Number.isInteger(n * 2)
    ),
    lecturesMissed: count("Enter the number of lectures. Enter 0 if none"),
    labsMissed: count("Enter the number of labs. Enter 0 if none"),
    subjects: text("Enter the subjects you will miss", 300),
    parentName: text("Enter your parent's name", 100),
    address: text("Enter the address where you will stay", 250),
    earlierLeave: optionalText(100),
    attendancePercent: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || (Number(value) >= 0 && Number(value) <= 100),
        "Enter a percentage from 0 to 100"
      )
      .transform((value) => (value === "" ? null : Number(value))),
    emergencyName: optionalText(100),
    emergencyPhone: z
      .union([z.literal(""), phoneSchema("Enter a valid phone number")], {
        error: "Enter a valid phone number",
      })
      .default(""),
    transportToCity: optionalText(60),
    transportToDestination: optionalText(60),
  })
  .refine((f) => f.toDate >= f.fromDate, {
    message: "The last day can't be before the first day",
    path: ["toDate"],
  })
  .refine((f) => f.toDate < f.fromDate || f.classDaysMissed <= daysBetween(f.fromDate, f.toDate), {
    message: "This is more than the number of days of leave",
    path: ["classDaysMissed"],
  });

export type LeaveFormInput = z.input<typeof leaveFormSchema>;
export type LeaveFormValues = z.output<typeof leaveFormSchema>;

/** The leave has to fit within the time the student is away. */
export function leaveDatesProblem(
  form: Pick<LeaveForm, "fromDate" | "toDate">,
  leavingDateTime: string,
  returnDateTime: string
): { field: "fromDate" | "toDate"; message: string } | null {
  if (form.fromDate < dayKey(leavingDateTime)) {
    return { field: "fromDate", message: "The leave can't start before the day you leave" };
  }
  if (form.toDate > dayKey(returnDateTime)) {
    return { field: "toDate", message: "The leave can't end after the day you return" };
  }
  return null;
}

/** The form as text again, for sending a rejected request once more. */
export function toLeaveFormInput(form: LeaveForm): LeaveFormInput {
  return {
    acUid: form.acUid,
    fromDate: form.fromDate,
    toDate: form.toDate,
    classDaysMissed: String(form.classDaysMissed),
    lecturesMissed: String(form.lecturesMissed),
    labsMissed: String(form.labsMissed),
    subjects: form.subjects,
    parentName: form.parentName,
    address: form.address,
    earlierLeave: form.earlierLeave,
    attendancePercent: form.attendancePercent === null ? "" : String(form.attendancePercent),
    emergencyName: form.emergencyName,
    emergencyPhone: form.emergencyPhone,
    transportToCity: form.transportToCity,
    transportToDestination: form.transportToDestination,
  };
}

export const EMPTY_LEAVE_FORM: LeaveFormInput = {
  acUid: "",
  fromDate: "",
  toDate: "",
  classDaysMissed: "",
  lecturesMissed: "",
  labsMissed: "",
  subjects: "",
  parentName: "",
  address: "",
  earlierLeave: "",
  attendancePercent: "",
  emergencyName: "",
  emergencyPhone: "",
  transportToCity: "",
  transportToDestination: "",
};
