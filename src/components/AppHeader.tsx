import Link from "next/link";
import type { UserProfile, UserRole } from "@/lib/types";
import { UserMenu } from "@/components/UserMenu";
import { MobileNav } from "@/components/MobileNav";

export interface NavItem {
  href: string;
  label: string;
}

const NAV_ITEMS_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { href: "/student", label: "Dashboard" },
    { href: "/student/new", label: "New Request" },
    { href: "/student/history", label: "History" },
  ],
  tutor: [{ href: "/tutor/queue", label: "Approval Queue" }],
  deputy_warden: [
    { href: "/warden/dashboard", label: "Dashboard" },
    { href: "/warden/slots", label: "Allot Slots" },
  ],
  chief_warden: [
    { href: "/warden/dashboard", label: "Dashboard" },
    { href: "/warden/slots", label: "Allot Slots" },
  ],
  security: [{ href: "/security/manual", label: "Gate Desk" }],
  admin: [
    { href: "/admin/users", label: "Users" },
    { href: "/admin/hostels", label: "Hostels" },
    { href: "/admin/settings", label: "Settings" },
  ],
};

export function AppHeader({ user }: { user: UserProfile }) {
  const navItems = NAV_ITEMS_BY_ROLE[user.role];
  const homeHref = navItems[0]?.href ?? "/login";

  return (
    <header className="sticky top-0 z-10 border-b border-surface-border bg-surface-card/95 backdrop-blur supports-[backdrop-filter]:bg-surface-card/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href={homeHref} className="flex items-center gap-2 shrink-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
              S
            </span>
            <span className="hidden font-semibold text-text-primary sm:inline">
              SRIT Outpass
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-text-secondary hover:bg-surface hover:text-text-primary transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <UserMenu user={user} />
          </div>
          <MobileNav navItems={navItems} user={user} />
        </div>
      </div>
    </header>
  );
}
