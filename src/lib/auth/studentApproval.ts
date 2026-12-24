import "server-only";

import { getDeputyBlockIds } from "@/lib/auth/accessCodeStore";
import { adminDb } from "@/lib/firebase/admin";
import { notifyUsers } from "@/lib/notifications";
import { getWardenUidsFor } from "@/lib/warden/routing";
import type { StudentPlace } from "@/lib/warden/coverage";
import type { UserProfile } from "@/lib/types";

// Students who signed up with an access code can't request outpasses until the
// admin, or any deputy warden of their block, has approved their details.

/** The blocks whose students this person may approve and correct. Null means all. */
export async function getManagedBlockIds(user: UserProfile): Promise<string[] | null> {
  return user.roles.includes("admin") ? null : getDeputyBlockIds(user.uid);
}

export const managesBlock = (blockIds: string[] | null, hostelId: string | undefined): boolean =>
  blockIds === null || (hostelId !== undefined && blockIds.includes(hostelId));

const LIST_SIZE = 100;

/** Students waiting for approval, the longest waiting first. */
export async function listWaitingStudents(
  blockIds: string[] | null
): Promise<{ students: UserProfile[]; more: boolean }> {
  const waiting = adminDb.collection("users").where("approval.status", "==", "waiting");
  // One query per block: filters that are all "==" need no index of their own.
  const queries = blockIds ? blockIds.map((id) => waiting.where("hostelId", "==", id)) : [waiting];
  const snaps = await Promise.all(queries.map((query) => query.limit(LIST_SIZE + 1).get()));
  return {
    students: snaps
      .flatMap((snap) => snap.docs.slice(0, LIST_SIZE))
      .map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile)
      .filter((student) => student.active !== false)
      .sort((a, b) => a.approval!.submittedAt.localeCompare(b.approval!.submittedAt)),
    more: snaps.some((snap) => snap.docs.length > LIST_SIZE),
  };
}

/**
 * Tells the deputy warden of the student's floor that someone is waiting, or
 * the admin if the block has no deputy warden. Never throws.
 */
export async function notifyApprovers(name: string, place: StudentPlace): Promise<void> {
  try {
    let uids = await getWardenUidsFor(place, "deputy_warden");
    if (uids.length === 0) {
      const admins = await adminDb
        .collection("users")
        .where("roles", "array-contains", "admin")
        .select()
        .get();
      uids = admins.docs.map((doc) => doc.id);
    }
    await notifyUsers(uids, {
      title: "New student to approve",
      body: `${name} has signed up and is waiting for approval`,
      data: { url: "/staff/students" },
    });
  } catch (err) {
    console.error("notifyApprovers failed", err);
  }
}