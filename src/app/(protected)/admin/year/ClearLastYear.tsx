"use client";

import { countLastYearsPasses, removeLastYearsPasses } from "@/lib/year/actions";
import { RemovePasses } from "../RemovePasses";

export function ClearLastYear({ before }: { before: string }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-text-primary">Clear last year&apos;s passes</h2>
      <div className="mt-3 space-y-4 rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm">
        <p className="text-text-primary">
          Removes passes and leave forms finished before {before}, so the new year starts fresh.
          Only those already in the backup are removed. They stay in the backup files, but
          can&apos;t be put back from here.
        </p>
        <p className="text-text-secondary">
          Students, staff and hostels are kept. So are passes that aren&apos;t finished.
        </p>
        <RemovePasses
          count={countLastYearsPasses}
          remove={removeLastYearsPasses}
          noneText="There are no passes from last year."
        />
      </div>
    </section>
  );
}
