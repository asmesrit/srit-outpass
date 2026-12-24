import Link from "next/link";
import { PageLinks } from "@/components/PageLinks";
import { requireRole } from "@/lib/auth/session";
import {
  countStudents,
  countStudentsWithoutHostel,
  listStaff,
  listStudents,
  listStudentsWithoutHostel,
  searchAccounts,
  type AccountsPage,
  type AccountsView,
} from "@/lib/admin/accounts";
import { adminDb } from "@/lib/firebase/admin";
import type { Hostel, StaffInvite } from "@/lib/types";
import { formatRoles } from "@/lib/roles";
import { listDepartments } from "@/lib/departments";
import { listHostels } from "@/lib/hostels";
import { ActiveToggle } from "./ActiveToggle";
import { CreateStaffForm } from "./CreateStaffForm";
import { InviteFacultyForm } from "./InviteFacultyForm";
import { RevokeInviteButton } from "./RevokeInviteButton";
import { EditRolesControl } from "./EditRolesControl";
import { StudentPlaceEditor } from "./StudentPlaceEditor";

const VIEWS: AccountsView[] = ["staff", "students", "hostel"];

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string; after?: string }>;
}) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const search = params.q?.trim() ?? "";
  const view = VIEWS.find((v) => v === params.view) ?? "staff";

  const [invitesSnap, hostels, departments] = await Promise.all([
    adminDb.collection("staffInvites").get(),
    listHostels(),
    listDepartments(),
  ]);
  const [{ users, nextAfter }, studentCount, noHostelCount] = await Promise.all([
    loadAccounts(view, search, hostels, params.after),
    countStudents(),
    countStudentsWithoutHostel(hostels),
  ]);

  const tabs = [
    { view: "staff", label: "Staff" },
    { view: "students", label: `Students (${studentCount})` },
    ...(noHostelCount > 0 || view === "hostel"
      ? [{ view: "hostel", label: `Hostel not set (${noHostelCount})` }]
      : []),
  ];
  const invites = invitesSnap.docs.map((doc) => doc.data() as StaffInvite);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Accounts</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Manage user roles and provision new staff accounts.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Invite Faculty (Google Sign-In)
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          For staff with a college email — no password needed. They just sign in with
          Google and get the access you grant here.
        </p>
        <div className="mt-3">
          <InviteFacultyForm departments={departments} />
        </div>
      </section>

      {invites.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Pending Invites ({invites.length})
          </h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Role(s)</th>
                  <th className="px-4 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {invites.map((invite) => (
                  <tr key={invite.email} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">{invite.email}</td>
                    <td className="px-4 py-2 text-text-secondary">
                      {formatRoles(invite.roles)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <RevokeInviteButton email={invite.email} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Create Local Account (username / password)
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          For staff without a college Google account — e.g. the print shop.
        </p>
        <div className="mt-3">
          <CreateStaffForm departments={departments} />
        </div>
      </section>

      <section id="accounts" className="mt-10 scroll-mt-20">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          All Accounts
        </h2>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <Link
                key={tab.view}
                href={`/admin/users?view=${tab.view}#accounts`}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  !search && view === tab.view
                    ? "bg-primary text-white"
                    : "bg-surface-card text-text-secondary hover:bg-surface"
                }`}
              >
                {tab.label}
              </Link>
            ))}
          </div>
          <form action="/admin/users#accounts" className="flex w-full gap-2 sm:w-auto">
            <input
              key={search}
              type="search"
              name="q"
              defaultValue={search}
              aria-label="Search accounts"
              placeholder="Name, register no. or email"
              className="min-w-0 flex-1 rounded-md border border-surface-border bg-white px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:w-60"
            />
            <button
              type="submit"
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              Search
            </button>
          </form>
        </div>
        {search && (
          <p className="mt-3 text-sm text-text-secondary">
            Accounts starting with &ldquo;{search}&rdquo;.{" "}
            <Link href="/admin/users#accounts" className="font-medium text-primary hover:underline">
              Clear search
            </Link>
          </p>
        )}

        <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email / Register No</th>
                <th className="px-4 py-2 font-medium">Role(s)</th>
                <th className="px-4 py-2 font-medium">Hostel, Floor &amp; Class</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-text-secondary">
                    No accounts found.
                  </td>
                </tr>
              )}
              {users.map((u) => (
                <tr key={u.uid} className="border-b border-surface-border last:border-b-0">
                  <td className="px-4 py-2 text-text-primary">{u.name}</td>
                  <td className="px-4 py-2 text-text-secondary">
                    {u.registerNumber ?? u.email}
                  </td>
                  <td className="px-4 py-2 text-text-primary">
                    {/* Role-editing only covers staff roles (tutor/warden/
                        security/print_shop/admin) — student accounts are
                        self-onboarded and not meant to be reassigned here,
                        so just show their role as text. */}
                    {u.roles.includes("student") ? (
                      formatRoles(u.roles)
                    ) : (
                      <EditRolesControl uid={u.uid} roles={u.roles} />
                    )}
                  </td>
                  <td className="px-4 py-2 text-text-secondary">
                    {u.roles.includes("student") ? (
                      <StudentPlaceEditor
                        key={`${u.uid}-${u.hostelId}-${u.floor}-${u.className}`}
                        student={{
                          uid: u.uid,
                          name: u.name,
                          hostelId: u.hostelId,
                          floor: u.floor,
                          className: u.className,
                        }}
                        hostels={hostels}
                        departments={departments}
                      />
                    ) : (
                      (u.hostelIds?.join(", ") ?? "—")
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <ActiveToggle uid={u.uid} active={u.active} />
                    {u.approval && (
                      <p className="mt-1 text-xs text-text-secondary">
                        {u.approval.status === "waiting" ? "Waiting for approval" : "Rejected"}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PageLinks
          firstHref={params.after ? `/admin/users?view=${view}#accounts` : null}
          nextHref={
            nextAfter ? `/admin/users?view=${view}&after=${encodeURIComponent(nextAfter)}#accounts` : null
          }
        />
      </section>
    </div>
  );
}

async function loadAccounts(
  view: AccountsView,
  search: string,
  hostels: Hostel[],
  after: string | undefined
): Promise<AccountsPage> {
  if (search) return { users: await searchAccounts(search), nextAfter: null };
  if (view === "students") return listStudents(after);
  if (view === "hostel") return listStudentsWithoutHostel(hostels, after);
  return { users: await listStaff(), nextAfter: null };
}
