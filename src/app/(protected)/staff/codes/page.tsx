import { RefreshButton } from "@/components/RefreshButton";
import { formatCode } from "@/lib/accessCodes";
import { getCodeLimits, listAccessCodes } from "@/lib/auth/accessCodeStore";
import { getDeputyBlocks } from "@/lib/warden/routing";
import { requireRole } from "@/lib/auth/session";
import { listHostels } from "@/lib/hostels";
import { coversAllBlocks } from "@/lib/roles";
import { StudentTabs } from "../StudentTabs";
import { CodeCard } from "./CodeCard";
import { CreateCodeForm } from "./CreateCodeForm";

export default async function AccessCodesPage() {
  const user = await requireRole(["admin", "head_warden", "deputy_warden"]);
  const anyBlock = coversAllBlocks(user);

  const [limits, allBlocks, ownBlockIds, codes] = await Promise.all([
    getCodeLimits(),
    listHostels(),
    anyBlock ? null : getDeputyBlocks(user.uid),
    listAccessCodes(user),
  ]);
  const blocks = ownBlockIds ? allBlocks.filter((h) => ownBlockIds.includes(h.id)) : allBlocks;
  const blockName = (id: string | null) =>
    id === null ? "All blocks" : (allBlocks.find((h) => h.id === id)?.name ?? "Removed block");

  // A full code stays with the working ones: a place can open up again if
  // someone doesn't finish the form.
  const current = codes.filter((c) => c.state === "open" || c.state === "full");
  const past = codes.filter((c) => c.state === "expired" || c.state === "stopped");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <StudentTabs current="/staff/codes" isAdmin={user.roles.includes("admin")} />
      <h1 className="text-2xl font-semibold text-text-primary">Access Codes</h1>
      <p className="mt-1 text-sm text-text-secondary">
        New students need a code to sign up. Create one, share it with them, and stop it when
        everyone has joined.
      </p>

      <div className="mt-6">
        {blocks.length === 0 ? (
          <p className="rounded-lg border border-surface-border bg-surface-card p-4 text-sm text-text-secondary shadow-sm">
            {anyBlock
              ? "Add a block on the Hostels page before creating codes."
              : "You haven't been assigned to a block yet. Ask the admin to assign you."}
          </p>
        ) : (
          <CreateCodeForm
            blocks={blocks.map(({ id, name }) => ({ id, name }))}
            isAdmin={anyBlock}
            limits={limits}
          />
        )}
      </div>

      <section className="mt-10">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Working Now
          </h2>
          <RefreshButton />
        </div>
        {current.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">No codes are working right now.</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {current.map((c) => (
              <CodeCard
                key={c.code}
                item={c}
                shownCode={formatCode(c.code)}
                block={blockName(c.hostelId)}
                showCreator={anyBlock}
              />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Finished
          </h2>
          <ul className="mt-3 space-y-4">
            {past.map((c) => (
              <CodeCard
                key={c.code}
                item={c}
                shownCode={formatCode(c.code)}
                block={blockName(c.hostelId)}
                showCreator={anyBlock}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
