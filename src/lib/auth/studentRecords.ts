import "server-only";

import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { listDepartments, resolveClass } from "@/lib/departments";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels, resolveFloor } from "@/lib/hostels";
import { isTerminalStatus } from "@/lib/outpass/stateMachine";
import { studentDetailsSchema, type StudentDetails } from "@/lib/studentDetails";
import type { Hostel, OutpassStatus } from "@/lib/types";

/**
 * Checks a student's details against the admin's current lists and returns them
 * as they should be saved. Throws an Error with a message for the person who
 * filled them in. `uid` is the student they belong to.
 */
export async function checkStudentDetails(
  input: unknown,
  uid: string
): Promise<{ details: StudentDetails; hostel: Hostel }> {
  const details = studentDetailsSchema.parse(input);
  const users = adminDb.collection("users");
  const [hostels, departments, sameNumber, importedNumber, emailTaken] = await Promise.all([
    listHostels(),
    listDepartments(),
    users.where("registerNumber", "==", details.registerNumber).limit(2).get(),
    adminDb
      .collection("studentImports")
      .where("registerNumber", "==", details.registerNumber)
      .limit(1)
      .get(),
    details.personalEmail ? isLoginEmailOfAnother(details.personalEmail, uid) : false,
  ]);

  const hostel = hostels.find((h) => h.id === details.hostelId);
  if (!hostel) throw new Error("Please select the hostel block from the list.");
  // The floor and class decide which deputy warden and tutor get the requests.
  const floor = resolveFloor(hostel, details.floor);
  if (!floor) throw new Error("Please select the floor from the list.");
  const className = resolveClass(departments, details.className);
  if (!className) throw new Error("Please select the class from the list.");
  if (sameNumber.docs.some((doc) => doc.id !== uid)) {
    throw new Error("Another account already uses this register number. Please check it.");
  }
  if (!importedNumber.empty) {
    throw new Error(
      "The admin has already added this register number. Sign in with that student's college email on the login page."
    );
  }
  if (emailTaken) throw new Error(PERSONAL_EMAIL_TAKEN);
  return { details: { ...details, floor, className }, hostel };
}

/**
 * Signing in looks up personal emails first, so taking someone else's login
 * email as one's own personal email would lock them out.
 */
export async function isLoginEmailOfAnother(email: string, uid: string): Promise<boolean> {
  const snap = await adminDb.collection("users").where("email", "==", email).limit(2).get();
  return snap.docs.some((doc) => doc.id !== uid);
}

/** The details as written over an existing profile: a blank email is removed. */
export function asProfileUpdate(details: StudentDetails) {
  return { ...details, personalEmail: details.personalEmail || FieldValue.delete() };
}

export const personalEmailRef = (email: string) =>
  adminDb.collection("personalEmails").doc(email);

export const PERSONAL_EMAIL_TAKEN = "That personal email already belongs to another account.";

/**
 * Inside a transaction, before any writes: checks that a personal email is free
 * for this student. Returns a function that reserves it and gives up `previous`.
 * A new address has to be confirmed before it works with Google sign-in.
 */
export async function preparePersonalEmail(
  tx: Transaction,
  uid: string,
  email: string,
  previous?: string
): Promise<() => void> {
  if (email === (previous ?? "")) return () => {};
  if (email) {
    const snap = await tx.get(personalEmailRef(email));
    if (snap.exists && snap.data()!.uid !== uid) throw new Error(PERSONAL_EMAIL_TAKEN);
  }
  return () => {
    if (previous) tx.delete(personalEmailRef(previous));
    if (email) tx.set(personalEmailRef(email), { uid });
  };
}

/** A student's unfinished requests, which carry a copy of their details. */
export async function getUnfinishedPasses(uid: string): Promise<DocumentReference[]> {
  const snap = await adminDb.collection("outpasses").where("studentId", "==", uid).get();
  return snap.docs
    .filter((doc) => !isTerminalStatus(doc.data().status as OutpassStatus))
    .map((doc) => doc.ref);
}