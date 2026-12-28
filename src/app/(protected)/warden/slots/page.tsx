import { requireRole } from "@/lib/auth/session";
import { coversAllBlocks } from "@/lib/roles";
import { getOutpassesForWarden } from "@/lib/warden/routing";
import { EmptyState } from "@/components/EmptyState";
import { AutoRefresh } from "@/components/AutoRefresh";
import { SlotGroups } from "./SlotGroups";

export default async function WardenSlotsPage() {
  const user = await requireRole(["deputy_warden", "chief_warden", "head_warden", "admin"]);
  const anyBlock = coversAllBlocks(user);
  const outpasses = await getOutpassesForWarden(anyBlock ? null : user.uid, "PENDING_SLOT");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <AutoRefresh view={anyBlock ? "queue" : "warden"} />
      <h1 className="text-2xl font-semibold text-text-primary">Allot Verification Slots</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Choose one parent-call time for everyone leaving on the same day. The earliest day is first.
      </p>
      <div className="mt-6">
        {outpasses.length === 0 ? (
          <EmptyState icon="check" title="No requests awaiting a slot right now" />
        ) : (
          <SlotGroups outpasses={outpasses} open />
        )}
      </div>
    </div>
  );
}
