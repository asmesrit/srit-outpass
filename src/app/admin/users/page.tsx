import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import type { UserProfile } from "@/lib/types";
import { ActiveToggle } from "./ActiveToggle";
import { CreateStaffForm } from "./CreateStaffForm";

const ROLE_LABELS: Record<UserProfile["role"], string> = {
  student: "Student",
  tutor: "Tutor",
  deputy_warden: "Deputy Warden",
  chief_warden: "Chief Warden",
  security: "Security",
  admin: "Admin",
};

export default async function AdminUsersPage() {
  await requireRole(["admin"]);

  const snap = await adminDb.collection("users").orderBy("name").get();
  const users = snap.docs.map((doc) => ({ uid: doc.id, ...doc.data() }) as UserProfile);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Accounts</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Manage user roles and provision new staff accounts.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Create Staff Account
        </h2>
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
                <th className="px-4 py-2 font-medium">Role</th>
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
                  <td className="px-4 py-2 text-text-primary">{ROLE_LABELS[u.role]}</td>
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
    </main>
  );
}
