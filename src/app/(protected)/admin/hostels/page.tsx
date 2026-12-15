import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import type { Hostel, WardenAssignment } from "@/lib/types";
import { CreateHostelForm } from "./CreateHostelForm";
import { CreateWardenAssignmentForm } from "./CreateWardenAssignmentForm";
import { DeleteAssignmentButton } from "./DeleteAssignmentButton";

export default async function AdminHostelsPage() {
  await requireRole(["admin"]);

  const [hostelsSnap, wardensSnap, assignmentsSnap] = await Promise.all([
    adminDb.collection("hostels").orderBy("name").get(),
    adminDb
      .collection("users")
      .where("roles", "array-contains-any", ["deputy_warden", "chief_warden"])
      .get(),
    adminDb.collection("wardenAssignments").get(),
  ]);

  const hostels = hostelsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Hostel);

  const wardens = wardensSnap.docs.map((doc) => {
    const data = doc.data();
    const roles = (data.roles as string[]) ?? [];
    const levels = roles.filter(
      (r): r is "deputy_warden" | "chief_warden" => r === "deputy_warden" || r === "chief_warden"
    );
    return {
      uid: doc.id,
      name: data.name as string,
      levels,
    };
  });

  const wardenNameByUid = new Map(wardens.map((w) => [w.uid, w.name]));
  const hostelNameById = new Map(hostels.map((h) => [h.id, h.name]));

  const assignments = assignmentsSnap.docs.map(
    (doc) => ({ id: doc.id, ...doc.data() }) as WardenAssignment
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Hostels &amp; Wardens</h1>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Hostels
        </h2>
        <div className="mt-3">
          <CreateHostelForm />
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[400px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Type</th>
              </tr>
            </thead>
            <tbody>
              {hostels.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-text-secondary">
                    No hostels yet.
                  </td>
                </tr>
              ) : (
                hostels.map((h) => (
                  <tr key={h.id} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">{h.name}</td>
                    <td className="px-4 py-2 capitalize text-text-secondary">{h.type}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Warden-Year Assignments
        </h2>
        <div className="mt-3">
          <CreateWardenAssignmentForm hostels={hostels} wardens={wardens} />
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Warden</th>
                <th className="px-4 py-2 font-medium">Level</th>
                <th className="px-4 py-2 font-medium">Hostel</th>
                <th className="px-4 py-2 font-medium">Year</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-text-secondary">
                    No assignments yet.
                  </td>
                </tr>
              ) : (
                assignments.map((a) => (
                  <tr key={a.id} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">
                      {wardenNameByUid.get(a.wardenUid) ?? a.wardenUid}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.level === "chief_warden" ? "Chief Warden" : "Deputy Warden"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {hostelNameById.get(a.hostelId) ?? a.hostelId}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.year === "all" ? "All Years" : `Year ${a.year}`}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <DeleteAssignmentButton id={a.id} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
