import type { TickListStudent } from "@/components/StudentTickList";
import { dayKey, formatDateTime, formatDay } from "@/lib/formatDate";
import { requestTypeLabel } from "@/lib/outpass/leave";
import type { Outpass } from "@/lib/types";
import { SlotGroup } from "./SlotGroup";

export function toTickListStudent({ id, studentSnapshot: s, ...outpass }: Outpass): TickListStudent {
  return {
    id,
    name: s.name,
    details: `${s.registerNumber} · ${s.className} · ${s.hostelName} · Room ${s.roomNo}`,
    request: `${requestTypeLabel(outpass)}, leaving ${formatDateTime(outpass.leavingDateTime)}: ${outpass.reason}`,
  };
}

/**
 * Requests waiting for a call time, grouped by the day the student leaves. The
 * earliest day comes first, because those parents have to be called first.
 */
export function SlotGroups({ outpasses, open }: { outpasses: Outpass[]; open: boolean }) {
  const days = new Map<string, Outpass[]>();
  for (const outpass of [...outpasses].sort((a, b) =>
    a.leavingDateTime.localeCompare(b.leavingDateTime)
  )) {
    const day = dayKey(outpass.leavingDateTime);
    days.set(day, [...(days.get(day) ?? []), outpass]);
  }

  return (
    <div className="space-y-4">
      {[...days].map(([day, passes]) => (
        <SlotGroup
          key={day}
          day={formatDay(passes[0]!.leavingDateTime)}
          startOpen={open}
          students={passes.map(toTickListStudent)}
        />
      ))}
    </div>
  );
}
