"use client";

import { useState } from "react";
import { countOldPasses, removeOldPasses } from "@/lib/admin/backupActions";
import { RemovePasses } from "../RemovePasses";

/** Removes finished passes from the database once they are in the backup. */
export function ArchiveSection() {
  const [months, setMonths] = useState(6);

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-text-primary">Remove Old Passes</h2>
      <div className="mt-3 space-y-4 rounded-lg border border-surface-border bg-surface-card p-5 text-sm shadow-sm">
        <p className="text-text-primary">
          Frees up space in the database. Only finished passes that are already in the backup are
          removed. They stay in the backup files, but no longer show in the app, and can&apos;t be put
          back from here.
        </p>
        <label className="block font-medium text-text-primary">
          Finished more than
          <select
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
            className="mt-1 block rounded-md border border-surface-border bg-surface px-3 py-2"
          >
            <option value={3}>3 months ago</option>
            <option value={6}>6 months ago</option>
            <option value={12}>12 months ago</option>
          </select>
        </label>
        <RemovePasses
          key={months}
          count={() => countOldPasses(months)}
          remove={() => removeOldPasses(months)}
          noneText="There are no passes that old."
        />
      </div>
    </section>
  );
}
