"use server";

import { FieldValue } from "firebase-admin/firestore";
import { academicsRef } from "@/lib/academics";
import { toActionResult, type ActionResult } from "@/lib/admin/result";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { ROLE_LABELS } from "@/lib/roles";
import type { Department, UserProfile, UserRole } from "@/lib/types";

// Who approves each department's leave forms (see src/lib/academics.ts). A
// change also applies to forms that are already waiting.

async function checkPerson(uid: string, role: UserRole): Promise<void> {
  const person = uid
    ? ((await adminDb.collection("users").doc(uid).get()).data() as UserProfile | undefined)
    : undefined;
  if (!person) throw new Error("Choose a name.");
  if (person.active === false) throw new Error(`${person.name}'s account is switched off.`);
  if (!person.roles.includes(role)) {
    throw new Error(`${person.name} doesn't have the ${ROLE_LABELS[role]} role. Add it on the Users page.`);
  }
}

async function changeDepartment(
  id: string,
  change: (department: Department) => Record<string, unknown>
): Promise<void> {
  const ref = adminDb.collection("departments").doc(id);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("That department no longer exists. Refresh the page.");
    tx.update(ref, change(snap.data() as Department));
  });
}

/** An empty uid leaves the department without an HOD. */
export async function setDepartmentHod(departmentId: string, uid: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (uid) await checkPerson(uid, "hod");
    await changeDepartment(departmentId, () => ({ hodUid: uid || FieldValue.delete() }));
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

/** First years of every department share one HOD. */
export async function setFirstYearHod(uid: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    if (uid) await checkPerson(uid, "hod");
    await academicsRef().set({ firstYearHodUid: uid || null }, { merge: true });
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

export async function addCoordinator(departmentId: string, uid: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await checkPerson(uid, "academic_coordinator");
    await changeDepartment(departmentId, () => ({ acUids: FieldValue.arrayUnion(uid) }));
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}

export async function removeCoordinator(departmentId: string, uid: string): Promise<ActionResult> {
  await requireRole(["admin"]);
  try {
    await changeDepartment(departmentId, () => ({ acUids: FieldValue.arrayRemove(uid) }));
    return { ok: true };
  } catch (err) {
    return toActionResult(err);
  }
}
