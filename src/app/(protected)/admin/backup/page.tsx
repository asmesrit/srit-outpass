import { requireRole } from "@/lib/auth/session";
import { getBackupState, isBackupLate } from "@/lib/backup/state";
import { formatDateTime } from "@/lib/formatDate";
import { ArchiveSection } from "./ArchiveSection";
import { BackupKeyForm } from "./BackupKeyForm";

const card = "rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm";

export default async function AdminBackupPage() {
  await requireRole(["admin"]);
  const state = await getBackupState();
  const late = isBackupLate(state);

  const facts = [
    ["Last backup", state.lastSuccessAt ? formatDateTime(state.lastSuccessAt) : "None yet"],
    ["Files", state.file ?? "—"],
    ["Passes saved", state.passes?.toLocaleString("en-IN") ?? "—"],
    ["Signatures saved", state.signatures?.toLocaleString("en-IN") ?? "—"],
    ["Computer", state.computer ?? "—"],
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Daily Backup</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Every night at 11:59 PM the server PC saves all passes, students and staff twice: as an
        Excel file to read, and as a JSON file for putting the data back. It also saves every
        signature. If the PC was off, it saves them once it is back on.
      </p>

      {late && (
        <p role="alert" className="mt-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          <strong>Backup missed.</strong> Check that the server PC is on and connected to the
          internet.
        </p>
      )}
      {state.lastError && (
        <p role="alert" className="mt-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          The last try failed on {formatDateTime(state.lastErrorAt)}: {state.lastError}
        </p>
      )}
      {state.warning && (
        <p role="alert" className="mt-4 rounded-md bg-warning/10 px-4 py-3 text-sm text-text-primary">
          {state.warning}
        </p>
      )}

      <dl className={`mt-6 grid gap-4 sm:grid-cols-2 ${card}`}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-text-secondary">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-text-primary">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-text-primary">Set up the server PC</h2>
        <ol className={`mt-3 list-decimal space-y-4 pl-9 text-sm text-text-primary ${card}`}>
          <li>
            Create a backup key and copy it.
            <BackupKeyForm ending={state.keyEnding ?? null} createdAt={state.keyCreatedAt ?? null} />
          </li>
          <li>
            On the server PC,{" "}
            <a href="/api/backup/setup" download className="font-medium text-primary hover:underline">
              download the setup file
            </a>{" "}
            and double-click it.
          </li>
          <li>Paste the key when it asks. It then saves the first backup straight away.</li>
        </ol>
      </section>

      <ArchiveSection />
    </div>
  );
}
