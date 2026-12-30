import { requireRole } from "@/lib/auth/session";
import { dayKey } from "@/lib/formatDate";
import { coversAllBlocks } from "@/lib/roles";
import { ExportForm } from "./ExportForm";

/** Passes between two dates as a CSV file, for the admin and the wardens. */
export default async function ExportPage() {
  const user = await requireRole(["admin", "head_warden", "chief_warden", "deputy_warden"]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Export Passes</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Download the outpasses and leaves of{" "}
        {coversAllBlocks(user) ? "every block" : "the students you look after"} as a CSV file, which
        opens in Excel.
      </p>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
        <ExportForm today={dayKey(new Date().toISOString())} />
      </section>

      <ul className="mt-6 list-disc space-y-1 pl-5 text-sm text-text-secondary">
        <li>Passes are chosen by the day the student leaves. Both dates are included.</li>
        <li>Rejected and cancelled requests are included. The Status column shows them.</li>
        <li>Passes the admin has removed from the app are only in the nightly backup files.</li>
        <li>The file has phone numbers and addresses. Keep it private.</li>
      </ul>
    </div>
  );
}
