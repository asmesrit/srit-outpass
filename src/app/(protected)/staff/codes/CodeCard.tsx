import type { CodeState } from "@/lib/accessCodes";
import { stopAccessCode } from "@/lib/admin/accessCodeActions";
import type { ListedCode } from "@/lib/auth/accessCodeStore";
import { formatDateTime } from "@/lib/formatDate";
import { RemoveButton } from "../../admin/RemoveButton";
import { CopyButton } from "./CopyButton";

const BADGES: Record<CodeState, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-success/10 text-success" },
  full: { label: "Full", className: "bg-accent/10 text-accent-dark" },
  expired: { label: "Expired", className: "bg-surface text-text-secondary" },
  stopped: { label: "Stopped", className: "bg-danger/10 text-danger" },
};

export function CodeCard({
  item,
  shownCode,
  block,
  showCreator,
}: {
  item: ListedCode;
  shownCode: string;
  block: string;
  showCreator: boolean;
}) {
  const badge = BADGES[item.state];
  const working = item.state === "open" || item.state === "full";
  const joined = item.students
    .filter((s) => s.finishedAt)
    .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!));

  return (
    <li className="rounded-lg border border-surface-border bg-surface-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={`font-mono tracking-widest ${
            working ? "text-2xl font-semibold text-text-primary" : "text-base text-text-secondary"
          }`}
        >
          {shownCode}
        </span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
        {working && (
          <div className="ml-auto flex items-center gap-2">
            <CopyButton text={shownCode} />
            <RemoveButton
              action={stopAccessCode.bind(null, item.code)}
              label="Stop"
              describe={`Stop code ${shownCode}`}
              confirmText="Stop this code? Students who haven't finished signing up will need a new one."
            />
          </div>
        )}
      </div>

      <p className="mt-2 text-sm text-text-primary">
        {block} · {joined.length}
        {item.maxStudents === null ? "" : ` of ${item.maxStudents}`} joined
        {item.filling > 0 && ` · ${item.filling} filling in the form`}
      </p>
      <p className="mt-1 text-xs text-text-secondary">
        {item.stoppedAt
          ? `Stopped ${formatDateTime(item.stoppedAt)}`
          : `${working ? "Works until" : "Expired"} ${formatDateTime(item.expiresAt)}`}
        {showCreator && ` · Created by ${item.createdByName}`}
      </p>

      {joined.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-primary">Who joined</summary>
          <ul className="mt-2 max-h-72 divide-y divide-surface-border overflow-y-auto">
            {joined.map((s) => (
              <li key={s.uid} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span className="text-text-primary">
                  {s.name} <span className="text-text-secondary">({s.registerNumber})</span>
                </span>
                <span className="text-xs text-text-secondary">{formatDateTime(s.finishedAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
