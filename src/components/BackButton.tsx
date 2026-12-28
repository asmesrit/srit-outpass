"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

// The pages opened since the app was loaded, so Back never leaves the app.
const trail: string[] = [];

/** Goes to the previous page, which is shown again as it was. Hidden on the first page. */
export function BackButton({ homeHref }: { homeHref: string }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (trail.at(-1) === pathname) return;
    if (trail.at(-2) === pathname) trail.pop();
    else trail.push(pathname);
  }, [pathname]);

  if (pathname === homeHref) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
      <button
        type="button"
        onClick={() => (trail.length > 1 ? router.back() : router.push(homeHref))}
        className="inline-flex items-center gap-1.5 rounded-md border border-surface-border bg-surface-card px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-surface"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M10 3.5L5 8l5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back
      </button>
    </div>
  );
}
