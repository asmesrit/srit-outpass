import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PhoneChanges } from "@/components/PhoneChanges";
import { RefreshButton } from "@/components/RefreshButton";
import { requireRole } from "@/lib/auth/session";
import { listPhoneChanges } from "@/lib/auth/parentPhoneRequests";
import { getManagedBlockIds, listWaitingStudents, managesBlock } from "@/lib/auth/studentApproval";
import { adminDb } from "@/lib/firebase/admin";
import { getStudentLists } from "@/lib/studentLists";
import type { UserProfile } from "@/lib/types";
import { StudentTabs } from "../StudentTabs";
import { StudentCard } from "./StudentCard";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireRole(["admin", "head_warden", "deputy_warden"]);
  const search = (await searchParams).q?.trim() ?? "";

  const blockIds = await getManagedBlockIds(user);
  const [{ students, more }, found, lists, phoneChanges] = await Promise.all([
    listWaitingStudents(blockIds),
    search ? findStudent(search, blockIds) : null,
    getStudentLists(),
    // Usually the associate warden's to decide, but a student may have none.
    blockIds === null ? listPhoneChanges(null) : [],
  ]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {/* Whoever can approve a new student is notified about them. */}
      <AutoRefresh view="notifications" />
      <StudentTabs current="/staff/students" isAdmin={user.roles.includes("admin")} />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary">Waiting for Approval</h1>
        <RefreshButton />
      </div>
      <p className="mt-1 text-sm text-text-secondary">
        Check each new student&apos;s details, above all the parent&apos;s phone number, and correct
        anything that is wrong before you approve.
      </p>

      {students.length === 0 ? (
        <p className="mt-6 rounded-lg border border-surface-border bg-surface-card p-4 text-sm text-text-secondary shadow-sm">
          {blockIds?.length === 0
            ? "You have no block to look after right now. If you aren't on leave, ask the admin to assign you."
            : "No students are waiting."}
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {students.map((student) => (
            <StudentCard
              key={`${student.uid}-${student.approval!.submittedAt}`}
              student={student}
              lists={lists}
            />
          ))}
        </ul>
      )}
      {more && (
        <p className="mt-4 text-sm text-text-secondary">
          More students are waiting. They appear here as you finish these.
        </p>
      )}

      {phoneChanges.length > 0 && (
        <div className="mt-10">
          <PhoneChanges changes={phoneChanges} />
        </div>
      )}

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Correct a Student&apos;s Details
        </h2>
        <form className="mt-3 flex gap-2">
          <input
            key={search}
            type="search"
            name="q"
            required
            defaultValue={search}
            aria-label="Register number"
            placeholder="Register number"
            className="min-w-0 flex-1 rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Find
          </button>
        </form>
        {search &&
          (found ? (
            <ul className="mt-4">
              <StudentCard key={found.uid} student={found} lists={lists} />
            </ul>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">
              No student {blockIds ? "in your block " : ""}has the register number &ldquo;{search}
              &rdquo;.{" "}
              <Link href="/staff/students" className="font-medium text-primary hover:underline">
                Clear
              </Link>
            </p>
          ))}
      </section>
    </div>
  );
}

async function findStudent(
  registerNumber: string,
  blockIds: string[] | null
): Promise<UserProfile | null> {
  // Numbers saved before they were put in capitals are found as typed.
  const typed = registerNumber.replace(/\s+/g, "");
  const snap = await adminDb
    .collection("users")
    .where("registerNumber", "in", [...new Set([typed, typed.toUpperCase()])])
    .limit(5)
    .get();
  const student = snap.docs
    .map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile)
    .find((s) => managesBlock(blockIds, s.hostelId));
  return student ?? null;
}
