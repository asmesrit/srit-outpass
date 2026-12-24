import "server-only";

import { adminDb } from "@/lib/firebase/admin";
import { findName } from "@/lib/names";
import type { Department } from "@/lib/types";

/** Every department with its classes, sorted by name. There are only a few. */
export async function listDepartments(): Promise<Department[]> {
  const snap = await adminDb.collection("departments").get();
  return snap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as Department)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The class to save for a typed or picked `value`, spelled as in the admin's
 * list. Null means it isn't on the list. Until the admin has added any
 * classes, whatever was typed is accepted.
 */
export function resolveClass(departments: Department[], value: string): string | null {
  const classes = departments.flatMap((d) => d.classes);
  return classes.length === 0 ? value.trim() || null : findName(classes, value);
}