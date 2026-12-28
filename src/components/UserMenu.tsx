"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import type { UserProfile } from "@/lib/types";
import { formatRoles } from "@/lib/roles";
import { openWithFullLoad } from "@/lib/fullPageLoad";
import { PORTAL_URL } from "@/lib/portal";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function UserMenu({ user }: { user: UserProfile }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      await signOut(auth).catch(() => {
        // Already signed out client-side, or no client session — the
        // server cookie clear above is what actually matters for access.
      });
    } finally {
      // A full load, so no remembered page is left for the next person.
      openWithFullLoad("/login");
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1 pr-3 text-sm transition-colors hover:bg-white/15"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
          {initialsFor(user.name)}
        </span>
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="font-medium text-white">{user.name}</span>
          <span className="text-xs text-white/70">{formatRoles(user.roles)}</span>
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-lg border border-surface-border bg-surface-card shadow-lg"
        >
          <div className="border-b border-surface-border px-4 py-3">
            <p className="truncate text-sm font-medium text-text-primary">{user.name}</p>
            <p className="truncate text-xs text-text-secondary">{user.email}</p>
          </div>
          <Link
            href="/account/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-sm text-text-primary hover:bg-surface"
          >
            My Profile
          </Link>
          <Link
            href="/account/signature"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-sm text-text-primary hover:bg-surface"
          >
            My Signature
          </Link>
          <a
            href={PORTAL_URL}
            role="menuitem"
            className="block px-4 py-2.5 text-sm text-text-primary hover:bg-surface"
          >
            All Apps
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
            className="block w-full border-t border-surface-border px-4 py-2.5 text-left text-sm font-medium text-danger hover:bg-danger/5 disabled:opacity-50"
          >
            {loggingOut ? "Logging out..." : "Log Out"}
          </button>
        </div>
      )}
    </div>
  );
}
