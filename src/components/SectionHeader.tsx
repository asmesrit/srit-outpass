import type { ReactNode } from "react";

/** Small-caps section label with an optional right-aligned action — the
 * repeated "RECENT ACTIVITY ... View all" pattern, formalized so every
 * section across the app uses identical spacing/weight/tracking. */
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
        {title}
      </h2>
      {action}
    </div>
  );
}
