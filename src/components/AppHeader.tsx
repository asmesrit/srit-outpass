import Image from "next/image";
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
    <header className="sticky top-0 z-10 bg-primary shadow-[0_1px_0_0_rgba(255,255,255,0.08)]">
      <div className="h-1 w-full bg-linear-to-r from-accent via-accent-light to-accent" />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href={homeHref} className="flex items-center gap-2.5 shrink-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white p-1">
              <Image
                src="/logos/srit.png"
                alt="SRIT"
                width={36}
                height={36}
                className="h-full w-full object-contain"
                priority
              />
            </span>
            <span className="hidden flex-col leading-none sm:flex">
              <span className="font-semibold text-white">SRIT Outpass</span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-primary-light">
                Hostel Gate Pass System
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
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
