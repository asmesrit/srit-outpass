import Image from "next/image";
import Link from "next/link";
import type { UserProfile, UserRole } from "@/lib/types";
import { ROLE_HOME_ROUTES, pickPrimaryRole } from "@/lib/roles";
import { UserMenu } from "@/components/UserMenu";
import { MobileNav } from "@/components/MobileNav";
import { NotificationBell } from "@/components/NotificationBell";

export interface NavItem {
  href: string;
  label: string;
}

const LEAVE_APPROVER_ITEMS: NavItem[] = [
  { href: "/staff/scan", label: "Scan QR" },
  { href: "/staff/leaves", label: "Leave Requests" },
];

const NAV_ITEMS_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { href: "/student", label: "Dashboard" },
    { href: "/student/new", label: "New Request" },
    { href: "/student/history", label: "History" },
  ],
  tutor: LEAVE_APPROVER_ITEMS,
  academic_coordinator: LEAVE_APPROVER_ITEMS,
  hod: LEAVE_APPROVER_ITEMS,
  deputy_warden: [
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/warden/dashboard", label: "Dashboard" },
    { href: "/warden/slots", label: "Allot Slots" },
    { href: "/staff/students", label: "Students" },
    { href: "/staff/substitute", label: "Substitute" },
  ],
  chief_warden: [
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/warden/dashboard", label: "Dashboard" },
    { href: "/warden/slots", label: "Allot Slots" },
    { href: "/staff/substitute", label: "Substitute" },
  ],
  // Call times are allotted on the dashboard, which keeps this menu on one line.
  head_warden: [
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/warden/dashboard", label: "Dashboard" },
    { href: "/staff/students", label: "Students" },
    { href: "/staff/substitute", label: "Substitute" },
    { href: "/admin/hostels", label: "Hostels" },
    { href: "/admin/insights", label: "Insights" },
    { href: "/admin/passes", label: "All Passes" },
  ],
  security: [
    { href: "/security/scan", label: "Scan QR" },
    { href: "/security/manual", label: "Manual Entry" },
  ],
  print_shop: [
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/print-shop/queue", label: "Print Queue" },
  ],
  admin: [
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/admin/users", label: "Users" },
    { href: "/staff/students", label: "Students" },
    { href: "/admin/academics", label: "Academics" },
    { href: "/admin/hostels", label: "Hostels" },
    { href: "/admin/settings", label: "Settings" },
    { href: "/admin/insights", label: "Insights" },
    { href: "/admin/passes", label: "All Passes" },
  ],
};

// A person can hold more than one role (e.g. a tutor who is also a
// deputy warden) — the nav shows the union of every role's items instead of
// picking just one, deduped by href in case two roles share a link (like
// deputy_warden/chief_warden both pointing at /warden/dashboard).
function navItemsForRoles(roles: UserRole[]): NavItem[] {
  const seen = new Set<string>();
  const items: NavItem[] = [];
  for (const role of roles) {
    for (const item of NAV_ITEMS_BY_ROLE[role] ?? []) {
      if (seen.has(item.href)) continue;
      seen.add(item.href);
      items.push(item);
    }
  }
  return items;
}

// How wide the screen must be to show the whole menu instead of the menu
// button. It depends on the number of items, which grows with a person's roles.
const MENU_SIZES = [
  { upTo: 3, nav: "md:flex", user: "md:block", button: "md:hidden" },
  { upTo: 5, nav: "lg:flex", user: "lg:block", button: "lg:hidden" },
  { upTo: 8, nav: "xl:flex", user: "xl:block", button: "xl:hidden" },
];
const ALWAYS_BUTTON = { nav: "", user: "", button: "" };

export function AppHeader({ user, unreadCount }: { user: UserProfile; unreadCount: number }) {
  // Requesting and history open up once a new student is approved.
  const navItems = navItemsForRoles(user.roles).filter(
    (item) => !user.approval || item.href === "/student"
  );
  const size = MENU_SIZES.find((s) => navItems.length <= s.upTo) ?? ALWAYS_BUTTON;
  const homeHref = ROLE_HOME_ROUTES[pickPrimaryRole(user.roles)] ?? "/login";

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
              <span className="text-[11px] font-medium uppercase tracking-wide text-white/70">
                Hostel Gate Pass System
              </span>
            </span>
          </Link>
          <nav className={`hidden items-center gap-1 ${size.nav}`}>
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
          <NotificationBell unreadCount={unreadCount} />
          <div className={`hidden ${size.user}`}>
            <UserMenu user={user} />
          </div>
          <MobileNav navItems={navItems} user={user} className={size.button} />
        </div>
      </div>
    </header>
  );
}
