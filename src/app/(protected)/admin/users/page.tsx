import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import type { StaffInvite, UserProfile } from "@/lib/types";
import { formatRoles } from "@/lib/roles";
import { ActiveToggle } from "./ActiveToggle";
import { CreateStaffForm } from "./CreateStaffForm";
import { InviteFacultyForm } from "./InviteFacultyForm";
import { RevokeInviteButton } from "./RevokeInviteButton";
import { EditRolesControl } from "./EditRolesControl";

export default async function AdminUsersPage() {
  await requireRole(["admin"]);

  const [usersSnap, invitesSnap] = await Promise.all([
    adminDb.collection("users").orderBy("name").get(),
    adminDb.collection("staffInvites").get(),
  ]);

  const users = usersSnap.docs.map((doc) => ({ uid: doc.id, ...doc.data() }) as UserProfile);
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
          <InviteFacultyForm />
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
          <CreateStaffForm />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          All Accounts ({users.length})
        </h2>

        <div className="mt-3 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email / Register No</th>
                <th className="px-4 py-2 font-medium">Role(s)</th>
                <th className="px-4 py-2 font-medium">Hostel(s)</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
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
                    {u.hostelId ?? u.hostelIds?.join(", ") ?? "—"}
                  </td>
                  <td className="px-4 py-2">
                    <ActiveToggle uid={u.uid} active={u.active} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
