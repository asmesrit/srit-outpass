import "server-only";

import { listDepartments } from "@/lib/departments";
import { adminDb } from "@/lib/firebase/admin";
import { listHostels } from "@/lib/hostels";
import type { Assignment } from "@/lib/warden/coverage";
import type { Department, Hostel, TutorAssignment } from "@/lib/types";

/** What the student details form offers, and who each choice leads to. */
export interface StudentLists {
  hostels: Hostel[];
  departments: Department[];
  wardenAssignments: Assignment[];
  tutorAssignments: Omit<TutorAssignment, "id">[];
  /** Names of the wardens and tutors above, by uid. */
  staffNames: Record<string, string>;
}

// Loading these takes well over 100 reads. A room full of new students opens
// the form within minutes, so they are remembered for a minute. Saving a
// student's details always checks against the current lists.
const MAX_AGE_MS = 60 * 1000;
let remembered: { at: number; lists: Promise<StudentLists> } | null = null;

export function getStudentLists(): Promise<StudentLists> {
  if (!remembered || Date.now() - remembered.at > MAX_AGE_MS) {
    const lists = loadLists();
    remembered = { at: Date.now(), lists };
    // Don't keep a failure for the next minute.
    lists.catch(() => {
      remembered = null;
    });
  }
  return remembered.lists;
}

/** Call after changing any of the lists, so the forms follow at once. */
export function forgetStudentLists(): void {
  remembered = null;
}

async function loadLists(): Promise<StudentLists> {
  const [hostels, departments, wardens, tutors, staff] = await Promise.all([
    listHostels(),
    listDepartments(),
    adminDb.collection("wardenAssignments").get(),
    adminDb.collection("tutorAssignments").get(),
    adminDb
      .collection("users")
      .where("roles", "array-contains-any", ["tutor", "deputy_warden", "chief_warden"])
      .select("name")
      .get(),
  ]);
  return {
    hostels,
    departments,
    wardenAssignments: wardens.docs.map((doc) => doc.data() as Assignment),
    tutorAssignments: tutors.docs.map((doc) => doc.data() as Omit<TutorAssignment, "id">),
    staffNames: Object.fromEntries(staff.docs.map((doc) => [doc.id, doc.data().name as string])),
  };
}
