import "server-only";

import type { DocumentSnapshot, Query } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { STAFF_ROLES } from "@/lib/roles";
import type { Hostel, UserProfile } from "@/lib/types";

// Loads the admin's Users page a part at a time. With 800 students, loading
// everyone would cost 800 of the free plan's 50,000 daily reads on every view.
// Every query here filters or sorts on one field, so none needs its own index.

export const ACCOUNTS_PER_PAGE = 25;

export type AccountsView = "staff" | "students" | "hostel";

export interface AccountsPage {
  users: UserProfile[];
  /** Pass back as `after` for the next page; null on the last one. */
  nextAfter: string | null;
}

const users = () => adminDb.collection("users");
const toUser = (doc: DocumentSnapshot) => ({ ...doc.data(), uid: doc.id }) as UserProfile;
const byName = (a: UserProfile, b: UserProfile) => (a.name ?? "").localeCompare(b.name ?? "");

async function loadPage(query: Query, after: string | undefined): Promise<AccountsPage> {
  let page = query;
  if (after) {
    const last = await users().doc(after).get();
    if (last.exists) page = page.startAfter(last);
  }
  // One extra shows whether there is another page.
  const snap = await page.limit(ACCOUNTS_PER_PAGE + 1).get();
  const shown = snap.docs.slice(0, ACCOUNTS_PER_PAGE);
  return {
    users: shown.map(toUser),
    nextAfter: snap.docs.length > ACCOUNTS_PER_PAGE ? shown[shown.length - 1]!.id : null,
  };
}

export async function getAdminUids(): Promise<string[]> {
  const snap = await users().where("roles", "array-contains", "admin").select().get();
  return snap.docs.map((doc) => doc.id);
}

/** Everyone with a staff role, by name. There are only ever a few dozen. */
export async function listStaff(): Promise<UserProfile[]> {
  const snap = await users()
    .where("roles", "array-contains-any", [...STAFF_ROLES])
    .get();
  return snap.docs.map(toUser).sort(byName);
}

/** Students by register number, which only students have. */
export function listStudents(after?: string): Promise<AccountsPage> {
  return loadPage(users().orderBy("registerNumber"), after);
}

export async function countStudents(): Promise<number> {
  return (await users().orderBy("registerNumber").count().get()).data().count;
}

// Firestore's limit for one "not in" filter.
const MAX_NOT_IN = 10;

/** Students whose saved hostel isn't a real one, so their requests reach no warden. */
function withoutHostel(hostels: Hostel[]): Query | null {
  const ids = hostels.map((h) => h.id);
  if (ids.length === 0 || ids.length > MAX_NOT_IN) return null;
  return users().where("hostelId", "not-in", ids);
}

export async function listStudentsWithoutHostel(
  hostels: Hostel[],
  after?: string
): Promise<AccountsPage> {
  const query = withoutHostel(hostels);
  return query ? loadPage(query.orderBy("hostelId"), after) : { users: [], nextAfter: null };
}

export async function countStudentsWithoutHostel(hostels: Hostel[]): Promise<number> {
  const query = withoutHostel(hostels);
  return query ? (await query.count().get()).data().count : 0;
}

/**
 * Finds accounts whose register number, email or name starts with `text`.
 * Firestore's matching is case-sensitive, so names are tried as typed, in
 * capitals and with Capitalised Words.
 */
export async function searchAccounts(text: string): Promise<UserProfile[]> {
  return (await accountsStartingWith(text, ACCOUNTS_PER_PAGE)).users.slice(0, ACCOUNTS_PER_PAGE);
}

// Enough that a warden's own students are rarely crowded out by others'.
const STUDENTS_PER_SEARCH = 50;

/** The same for approved students only. `cutOff` means that more would have matched. */
export async function searchStudentAccounts(
  text: string
): Promise<{ students: UserProfile[]; cutOff: boolean }> {
  const { users: found, cutOff } = await accountsStartingWith(text, STUDENTS_PER_SEARCH);
  return { students: found.filter((u) => u.roles.includes("student") && !u.approval), cutOff };
}

async function accountsStartingWith(
  text: string,
  limit: number
): Promise<{ users: UserProfile[]; cutOff: boolean }> {
  const typed = text.trim().replace(/\s+/g, " ");
  if (!typed) return { users: [], cutOff: false };

  const lower = typed.toLowerCase();
  const upper = typed.toUpperCase();
  const capitalised = lower.replace(/(^|[\s.])\S/g, (c) => c.toUpperCase());

  const startsWith = (field: string, value: string) =>
    users().orderBy(field).startAt(value).endAt(`${value}\uf8ff`).limit(limit).get();

  const snaps = await Promise.all([
    ...[...new Set([typed, lower, upper])].map((v) => startsWith("registerNumber", v)),
    startsWith("email", lower),
    ...[...new Set([typed, upper, capitalised])].map((v) => startsWith("name", v)),
  ]);

  const found = new Map<string, UserProfile>();
  snaps.forEach((snap) => snap.docs.forEach((doc) => found.set(doc.id, toUser(doc))));
  return {
    users: [...found.values()].sort(byName),
    cutOff: snaps.some((snap) => snap.size === limit),
  };
}
