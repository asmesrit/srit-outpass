"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { openWithFullLoad } from "@/lib/fullPageLoad";
import { PORTAL_URL } from "@/lib/portal";
import type { UserProfile } from "@/lib/types";
import type { NavItem } from "@/components/AppHeader";

export function MobileNav({
  navItems,
  user,
  className,
}: {
  navItems: NavItem[];
  user: UserProfile;
  /** Hides the button on screens wide enough for the whole menu. */
  className: string;
}) {
  const [open, setOpen] = useState(false);

  // Keep the body from scrolling behind the open mobile menu.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  async function handleLogout() {
    await fetch("/api/auth/session", { method: "DELETE" });
    await signOut(auth).catch(() => {});
    // A full load, so no remembered page is left for the next person.
    openWithFullLoad("/login");
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-30 flex">
          <div
            className="flex-1 bg-text-primary/40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="flex w-72 flex-col bg-surface-card p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-text-primary">{user.name}</p>
                <p className="text-xs text-text-secondary">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex h-8 w-8 items-center justify-center rounded-md text-text-secondary hover:bg-surface"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3 3l10 10M13 3L3 13"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-md px-3 py-2.5 text-sm font-medium text-text-primary hover:bg-surface"
                >
                  {item.label}
                </Link>
              ))}
              <div className="my-2 border-t border-surface-border" />
              <Link
                href="/account/profile"
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-text-primary hover:bg-surface"
              >
                My Profile
              </Link>
              <Link
                href="/account/signature"
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-text-primary hover:bg-surface"
              >
                My Signature
              </Link>
              <a
                href={PORTAL_URL}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-text-primary hover:bg-surface"
              >
                All Apps
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-md px-3 py-2.5 text-left text-sm font-medium text-danger hover:bg-danger/5"
              >
                Log Out
              </button>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
