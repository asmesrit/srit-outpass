import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getOutpassesForWarden, getPendingExtensionsForWarden } from "@/lib/warden/routing";
import { AutoRefresh } from "@/components/AutoRefresh";
import { formatDateTime } from "@/lib/formatDate";
import type { Outpass, OutpassStatus } from "@/lib/types";
import { ExtensionDecisionActions } from "./ExtensionDecisionActions";

interface StatusGroup {
  key: string;
  status: OutpassStatus | OutpassStatus[];
  title: string;
  description: string;
  href: (outpass: Outpass) => string;
  // Which of the warden's assignment combos count for this group. Leave
  // undefined for statuses where either level may act (allotSlot /
  // markVerified both accept deputy_warden OR chief_warden) — but
  // PARENT_VERIFIED/DEPUTY_WARDEN_APPROVED are gated to exactly one level
  // server-side (approveAsDeputyWarden / approveAsChiefWarden), so a warden
  // covering one hostel as chief and a different one as deputy must not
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
    href: () => "/warden/slots",
  },
  {
    key: "SLOT_ALLOTTED",
    status: "SLOT_ALLOTTED",
    title: "Needs parent verification",
    description: "Call the parent and record the outcome.",
    href: (o) => `/warden/verify/${o.id}`,
  },
  {
    // PARENT_VERIFIED is the real gate now — tutor approval never blocks
    // this (see stateMachine.ts). TUTOR_APPROVED is kept here only for any
    // outpass still sitting at that legacy status from before this change.
    key: "PARENT_VERIFIED",
    status: ["PARENT_VERIFIED", "TUTOR_APPROVED"],
    title: "Needs your approval",
    description: "Parent verified — awaiting deputy warden sign-off.",
    href: (o) => `/warden/approve/${o.id}`,
    level: "deputy_warden",
  },
];

const CHIEF_GROUPS: StatusGroup[] = [
  {
    key: "DEPUTY_WARDEN_APPROVED",
    status: "DEPUTY_WARDEN_APPROVED",
    title: "Needs your final approval",
    description: "Deputy warden has approved — awaiting chief warden sign-off.",
    href: (o) => `/warden/approve/${o.id}`,
    level: "chief_warden",
  },
];

export default async function WardenDashboardPage() {
  const user = await requireRole(["deputy_warden", "chief_warden"]);
  // A person can hold both warden levels at once (e.g. covering one hostel
  // as deputy and another as chief) — show every queue that applies to
  // them, not just one.
  const groups = [
    ...(user.roles.includes("deputy_warden") ? DEPUTY_GROUPS : []),
    ...(user.roles.includes("chief_warden") ? CHIEF_GROUPS : []),
  ];

  const groupsWithOutpasses = await Promise.all(
    groups.map(async (group) => ({
      group,
      outpasses: await getOutpassesForWarden(user.uid, group.status, group.level),
    }))
  );

  const pendingExtensions = user.roles.includes("deputy_warden")
    ? await getPendingExtensionsForWarden(user.uid)
    : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh />
      <h1 className="text-2xl font-semibold text-text-primary">
        {user.roles.includes("chief_warden") && user.roles.includes("deputy_warden")
          ? "Warden"
          : user.roles.includes("chief_warden")
            ? "Chief Warden"
            : "Deputy Warden"}{" "}
        Dashboard
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        Welcome, {user.name}. Here&apos;s what&apos;s waiting on you.
      </p>

      <div className="mt-6 space-y-6">
        {groupsWithOutpasses.map(({ group, outpasses }) => (
          <section
            key={group.key}
            className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">{group.title}</h2>
                <p className="text-xs text-text-secondary">{group.description}</p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                {outpasses.length}
              </span>
            </div>

            {outpasses.length > 0 && (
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
                    </div>
                    <Link
                      href={group.href(outpass)}
                      className="text-sm font-semibold text-primary hover:underline"
                    >
                      Review →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {user.roles.includes("deputy_warden") && (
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
