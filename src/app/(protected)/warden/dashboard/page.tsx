import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import {
  getOutpassesForWarden,
  getPendingExtensionsForWarden,
  listWardenLeaves,
} from "@/lib/warden/routing";
import { PhoneChanges } from "@/components/PhoneChanges";
import { StudentSearch } from "@/components/StudentSearch";
import { listPhoneChanges } from "@/lib/auth/parentPhoneRequests";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import { needsTutor, requestTypeLabel } from "@/lib/outpass/leave";
import type { OutpassStatus, WardenLeave } from "@/lib/types";
import { SlotGroups, toTickListStudent } from "../slots/SlotGroups";
import { ApproveAll } from "./ApproveAll";
import { ExtensionDecisionActions } from "./ExtensionDecisionActions";

interface StatusGroup {
  key: string;
  status: OutpassStatus | OutpassStatus[];
  title: string;
  /** For the Chief Warden, who can do any warden's step. */
  chiefTitle?: string;
  description: string;
  // Which of the warden's assignment combos count for this group. Leave
  // undefined for statuses where either level may act (allotSlots /
  // markVerified both accept deputy_warden OR chief_warden) — but
  // PARENT_VERIFIED/DEPUTY_WARDEN_APPROVED are gated to exactly one level
  // server-side (approveAsDeputyWarden / approveAsAssociateWarden), so a warden
  // covering one hostel as associate and a different one as deputy must not
  // see the other level's items here (see getOutpassesForWarden's doc
  // comment in src/lib/warden/routing.ts).
  level?: "deputy_warden" | "chief_warden";
}

const DEPUTY_GROUPS: StatusGroup[] = [
  {
    key: "PENDING_SLOT",
    status: "PENDING_SLOT",
    title: "Needs slot allotment",
    description: "New requests waiting for a verification call slot.",
  },
  {
    key: "SLOT_ALLOTTED",
    status: "SLOT_ALLOTTED",
    title: "Needs parent verification",
    description: "Call the parent and record the outcome.",
  },
  {
    // Leave also waits here for the class tutor. TUTOR_APPROVED is kept here only for any
    // outpass still sitting at that legacy status from before this change.
    key: "PARENT_VERIFIED",
    status: ["PARENT_VERIFIED", "TUTOR_APPROVED"],
    title: "Needs your approval",
    chiefTitle: "Needs a deputy warden's approval",
    description: "Parent verified — awaiting deputy warden sign-off.",
    level: "deputy_warden",
  },
];

const ASSOCIATE_GROUPS: StatusGroup[] = [
  {
    key: "DEPUTY_WARDEN_APPROVED",
    status: "DEPUTY_WARDEN_APPROVED",
    title: "Needs your final approval",
    chiefTitle: "Needs an associate warden's final approval",
    description: "Deputy warden has approved — awaiting associate warden sign-off.",
    level: "chief_warden",
  },
];

export default async function WardenDashboardPage() {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden"]);
  // A person can hold both warden levels at once (e.g. covering one hostel
  // as deputy and another as associate) — show every queue that applies to
  // them, not just one. The Chief Warden sees both, for every block.
  const isChief = user.roles.includes("head_warden");
  const isDeputy = isChief || user.roles.includes("deputy_warden");
  const isAssociate = isChief || user.roles.includes("chief_warden");
  const scope = isChief ? null : user.uid;
  const groups = [...(isDeputy ? DEPUTY_GROUPS : []), ...(isAssociate ? ASSOCIATE_GROUPS : [])];

  const groupsWithOutpasses = await Promise.all(
    groups.map(async (group) => ({
      group,
      outpasses: await getOutpassesForWarden(scope, group.status, group.level),
    }))
  );

  // The earliest leaving first.
  for (const { outpasses } of groupsWithOutpasses) {
    outpasses.sort((a, b) => a.leavingDateTime.localeCompare(b.leavingDateTime));
  }

  const leaves = await listWardenLeaves();

  const phoneChanges = isAssociate ? await listPhoneChanges(scope) : [];

  const pendingExtensions = isDeputy ? await getPendingExtensionsForWarden(scope) : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh view={isChief ? "queue" : "warden"} />
      <h1 className="text-2xl font-semibold text-text-primary">
        {isChief
          ? "Chief Warden"
          : isAssociate && isDeputy
            ? "Warden"
            : isAssociate
              ? "Associate Warden"
              : "Deputy Warden"}{" "}
        Dashboard
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        Welcome, {user.name}. Here&apos;s what&apos;s waiting{" "}
        {isChief ? "in every block" : "on you"}.
      </p>
      <Link
        href="/staff/export"
        className="mt-2 inline-block text-sm font-semibold text-primary hover:underline"
      >
        Export passes to CSV
      </Link>

      <LeaveNotices uid={user.uid} leaves={leaves} />

      <StudentSearch />

      <div className="mt-6 space-y-6">
        {groupsWithOutpasses.map(({ group, outpasses }) => (
          <section
            key={group.key}
            className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">
                  {(isChief && group.chiefTitle) || group.title}
                </h2>
                <p className="text-xs text-text-secondary">{group.description}</p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                {outpasses.length}
              </span>
            </div>

            {group.key === "PENDING_SLOT" && outpasses.length > 0 && (
              <div className="mt-4">
                <SlotGroups outpasses={outpasses} open={false} />
              </div>
            )}

            {group.key === "DEPUTY_WARDEN_APPROVED" && (
              <ApproveAll students={outpasses.map(toTickListStudent)} />
            )}

            {(group.key === "SLOT_ALLOTTED" || group.key === "PARENT_VERIFIED") && outpasses.length > 0 && (
              <ul className="mt-4 divide-y divide-surface-border">
                {outpasses.map((outpass) => (
                  <li key={outpass.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium text-text-primary">
                        {outpass.studentSnapshot.name}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {outpass.studentSnapshot.className} ·{" "}
                        {outpass.studentSnapshot.hostelName}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {requestTypeLabel(outpass)}, leaving {formatDateTime(outpass.leavingDateTime)}
                        {group.key === "PARENT_VERIFIED" && needsTutor(outpass) && (
                          <span className="font-semibold text-accent-dark"> · Waiting for tutor</span>
                        )}
                      </p>
                    </div>
                    <Link
                      href={`/staff/pass/${outpass.id}`}
                      className="shrink-0 text-sm font-semibold text-primary hover:underline"
                    >
                      Review →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {isAssociate && <PhoneChanges changes={phoneChanges} />}

        {isDeputy && (
          <section className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">Extension Requests</h2>
                <p className="text-xs text-text-secondary">
                  Students asking for more time on an already-issued pass.
                </p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                {pendingExtensions.length}
              </span>
            </div>

            {pendingExtensions.length > 0 && (
              <ul className="mt-4 space-y-3 divide-y divide-surface-border">
                {pendingExtensions.map((outpass) => (
                  <li key={outpass.id} className="pt-3 first:pt-0">
                    <p className="text-sm font-medium text-text-primary">
                      {outpass.studentSnapshot.name}{" "}
                      <span className="font-normal text-text-secondary">
                        ({outpass.passCode})
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Current return: {formatDateTime(outpass.enteringDateTimeExpected)} → Requested:{" "}
                      {formatDateTime(outpass.extensionRequest?.newEnteringDateTimeExpected ?? null)}
                    </p>
                    <p className="mt-1 text-xs text-text-primary">
                      &ldquo;{outpass.extensionRequest?.reason}&rdquo;
                    </p>
                    <ExtensionDecisionActions outpassId={outpass.id} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/** Tells a warden that someone else has their work, or that they have someone else's. */
function LeaveNotices({ uid, leaves }: { uid: string; leaves: WardenLeave[] }) {
  const mine = leaves.filter((l) => l.wardenUid === uid || l.substituteUid === uid);
  if (mine.length === 0) return null;
  const now = new Date().toISOString();
  return (
    <ul className="mt-4 space-y-2">
      {mine.map((leave) => {
        const isOn = leave.startsAt <= now;
        const when = isOn
          ? `until ${formatDateTime(leave.endsAt)}`
          : `from ${formatDateTime(leave.startsAt)} to ${formatDateTime(leave.endsAt)}`;
        return (
          <li
            key={leave.id}
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {leave.wardenUid === uid ? (
              <>
                <span className="font-semibold">{leave.substituteName}</span>{" "}
                {isOn ? "is handling" : "will handle"} your students {when}.{" "}
                <Link href="/staff/substitute" className="font-semibold underline">
                  Change
                </Link>
              </>
            ) : (
              <>
                You {isOn ? "are handling" : "will handle"}{" "}
                <span className="font-semibold">{leave.wardenName}</span>&apos;s students {when}.
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
