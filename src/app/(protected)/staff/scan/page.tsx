import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { STAFF_ROLES } from "@/lib/roles";
import type { UserRole } from "@/lib/types";
import { PassSearch } from "../PassSearch";
import { StaffScanForm } from "./StaffScanForm";

const LISTS: { role: UserRole; href: string; label: string }[] = [
  { role: "deputy_warden", href: "/warden/dashboard", label: "Open my dashboard" },
  { role: "chief_warden", href: "/warden/dashboard", label: "Open my dashboard" },
  { role: "head_warden", href: "/warden/dashboard", label: "Open my dashboard" },
  { role: "tutor", href: "/staff/leaves", label: "Open leave requests" },
  { role: "academic_coordinator", href: "/staff/leaves", label: "Open leave requests" },
  { role: "hod", href: "/staff/leaves", label: "Open leave requests" },
  { role: "print_shop", href: "/print-shop/queue", label: "Open the print queue" },
  { role: "head_warden", href: "/admin/passes", label: "Open all passes" },
  { role: "admin", href: "/admin/passes", label: "Open all passes" },
  { role: "admin", href: "/staff/leaves", label: "Open leave requests" },
];

export default async function StaffScanPage() {
  const user = await requireRole(STAFF_ROLES.filter((role) => role !== "security"));
  const lists = LISTS.filter(
    (list, i) =>
      user.roles.includes(list.role) &&
      !LISTS.slice(0, i).some((l) => l.href === list.href && user.roles.includes(l.role))
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Scan QR</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Scan a student&apos;s pass to see its details and do the next step.
      </p>

      <div className="mt-6">
        <StaffScanForm />
      </div>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold text-text-primary">Or search</h2>
        <PassSearch />
      </section>

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold text-text-primary">Or choose from a list</h2>
        <div className="flex flex-wrap gap-3">
          {lists.map((list) => (
            <Link
              key={list.href}
              href={list.href}
              className="rounded-md border border-surface-border bg-surface-card px-4 py-2.5 text-sm font-semibold text-primary hover:bg-surface"
            >
              {list.label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
