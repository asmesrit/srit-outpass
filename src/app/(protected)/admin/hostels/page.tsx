import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { deleteWardenAssignment } from "@/lib/admin/setupActions";
import { listHostels } from "@/lib/hostels";
import type { WardenAssignment } from "@/lib/types";
import { RemoveButton } from "../RemoveButton";
import { CreateHostelForm } from "./CreateHostelForm";
import { CreateWardenAssignmentForm } from "./CreateWardenAssignmentForm";
import { HostelCard } from "./HostelCard";

export default async function AdminHostelsPage() {
  await requireRole(["admin", "head_warden"]);

  const [hostels, wardensSnap, assignmentsSnap] = await Promise.all([
    listHostels(),
    adminDb
      .collection("users")
      .where("roles", "array-contains-any", ["deputy_warden", "chief_warden"])
      .get(),
    adminDb.collection("wardenAssignments").get(),
  ]);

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

  const wardenNames = new Map(wardens.map((w) => [w.uid, w.name]));
  const hostelNames = new Map(hostels.map((h) => [h.id, h.name]));

  const assignments = assignmentsSnap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as WardenAssignment)
    .sort((a, b) =>
      (hostelNames.get(a.hostelId) ?? "").localeCompare(hostelNames.get(b.hostelId) ?? "")
    );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Hostels &amp; Wardens</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Add each block and its floors, then link every floor to its deputy warden. Requests go to
        the warden of the student&apos;s floor.
      </p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Hostel Blocks
        </h2>
        <div className="mt-3">
          <CreateHostelForm />
        </div>

        {hostels.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">No blocks yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            {hostels.map((hostel) => (
              <HostelCard
                key={hostel.id}
                hostel={hostel}
                assignments={assignments.filter((a) => a.hostelId === hostel.id)}
                wardenNames={wardenNames}
              />
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Warden Assignments
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          If a floor has no deputy warden, its requests go to every deputy warden of that block.
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          Warden on leave?{" "}
          <Link href="/staff/substitute" className="font-semibold text-primary hover:underline">
            Choose a substitute
          </Link>{" "}
          instead of changing the assignment.
        </p>
        <div className="mt-3">
          <CreateWardenAssignmentForm hostels={hostels} wardens={wardens} />
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-surface-border">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-card text-left text-text-secondary">
                <th className="px-4 py-2 font-medium">Warden</th>
                <th className="px-4 py-2 font-medium">Level</th>
                <th className="px-4 py-2 font-medium">Block</th>
                <th className="px-4 py-2 font-medium">Floors</th>
                <th className="px-4 py-2 font-medium">Year</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-3 text-text-secondary">
                    No assignments yet.
                  </td>
                </tr>
              ) : (
                assignments.map((a) => (
                  <tr key={a.id} className="border-b border-surface-border last:border-b-0">
                    <td className="px-4 py-2 text-text-primary">
                      {wardenNames.get(a.wardenUid) ?? "Unknown account"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.level === "chief_warden" ? "Associate Warden" : "Deputy Warden"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {hostelNames.get(a.hostelId) ?? "Removed block"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.floors?.length ? a.floors.join(", ") : "All floors"}
                    </td>
                    <td className="px-4 py-2 text-text-secondary">
                      {a.year === "all" ? "All years" : `Year ${a.year}`}
                    </td>
                    <td className="px-4 py-2">
                      <RemoveButton
                        action={deleteWardenAssignment.bind(null, a.id)}
                        describe={`Remove ${wardenNames.get(a.wardenUid) ?? "this warden"}'s assignment`}
                      />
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
