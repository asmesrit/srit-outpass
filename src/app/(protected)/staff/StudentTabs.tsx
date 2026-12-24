import Link from "next/link";

const TABS = [
  { href: "/staff/students", label: "Approvals" },
  { href: "/staff/codes", label: "Access Codes" },
  { href: "/staff/import", label: "Import from Excel", adminOnly: true },
];

/** The pages under "Students" in the menu. */
export function StudentTabs({ current, isAdmin }: { current: string; isAdmin: boolean }) {
  return (
    <nav aria-label="Students" className="mb-6 flex flex-wrap gap-2">
      {TABS.filter((tab) => isAdmin || !tab.adminOnly).map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
            tab.href === current
              ? "border-primary bg-primary text-white"
              : "border-surface-border bg-surface-card text-text-secondary hover:bg-surface"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
