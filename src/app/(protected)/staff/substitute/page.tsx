import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { formatDateTime } from "@/lib/formatDate";
import { coversAllBlocks } from "@/lib/roles";
import { getAssignedLevels, listWardenLeaves } from "@/lib/warden/routing";
import type { UserProfile } from "@/lib/types";
import { EndLeaveButton } from "./EndLeaveButton";
import { SubstituteForm } from "./SubstituteForm";

/** A warden going away chooses who does their work, and for how long. */
export default async function SubstitutePage() {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
  const forAnyone = coversAllBlocks(user);

  const [allLeaves, levels, wardensSnap] = await Promise.all([
    listWardenLeaves(),
    getAssignedLevels(),
    adminDb
      .collection("users")
      .where("roles", "array-contains-any", ["deputy_warden", "chief_warden"])
      .select("name", "roles", "active")
      .get(),
  ]);
  const leaves = allLeaves.filter(
    (l) => forAnyone || l.wardenUid === user.uid || l.substituteUid === user.uid
  );
  const wardens = wardensSnap.docs
    .map((doc) => ({ ...doc.data(), uid: doc.id }) as UserProfile)
    .filter((w) => w.active !== false)
    .map((w) => ({ uid: w.uid, name: w.name, roles: w.roles, levels: [...(levels.get(w.uid) ?? [])] }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const now = new Date().toISOString();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Substitute Warden</h1>
      <p className="mt-1 text-sm text-text-secondary">
        {forAnyone ? "When a warden goes away, choose" : "Going on leave? Choose"} who handles the
        students and for how long. Only the substitute can act during that time. Afterwards the work
        returns by itself.
      </p>

      {leaves.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Now and coming up
          </h2>
          <ul className="mt-3 space-y-3">
            {leaves.map((leave) => (
              <li
                key={leave.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm"
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {leave.substituteName} for {leave.wardenName}
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                        leave.startsAt <= now ? "bg-success/10 text-success" : "bg-surface text-text-secondary"
                      }`}
                    >
                      {leave.startsAt <= now ? "Now" : "Coming up"}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {formatDateTime(leave.startsAt)} to {formatDateTime(leave.endsAt)}
                  </p>
                </div>
                {(forAnyone || leave.wardenUid === user.uid) && (
                  <EndLeaveButton id={leave.id} started={leave.startsAt <= now} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
        {forAnyone || levels.has(user.uid) ? (
          <SubstituteForm wardens={wardens} ownUid={forAnyone ? null : user.uid} />
        ) : (
          <p className="text-sm text-text-secondary">
            You have no block or floor assigned, so there is no work to hand over.
          </p>
        )}
      </section>
    </div>
  );
}
