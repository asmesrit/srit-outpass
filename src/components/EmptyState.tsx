import type { ReactNode } from "react";

/** A branded empty-state block — used in place of a bare "No items" line
 * wherever a list/queue/history can legitimately be empty. */
export function EmptyState({
  title,
  description,
  action,
  icon = "inbox",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: "inbox" | "check" | "clock";
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-surface-border bg-surface-card px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <EmptyStateIcon icon={icon} />
      </span>
      <div>
        <p className="font-medium text-text-primary">{title}</p>
        {description && (
          <p className="mt-1 max-w-sm text-sm text-text-secondary">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

function EmptyStateIcon({ icon }: { icon: "inbox" | "check" | "clock" }) {
  if (icon === "check") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 12.5l4.5 4.5L19 7"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (icon === "clock") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
        <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 13V7a1 1 0 011-1h14a1 1 0 011 1v6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 13h4.5l1.2 2.4a1 1 0 00.9.6h2.8a1 1 0 00.9-.6L15.5 13H20v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
