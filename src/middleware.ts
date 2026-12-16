import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Two-layer auth design (see also `src/lib/auth/session.ts`):
//   1. THIS middleware runs on the Edge runtime, where Node.js-only APIs
//      (and therefore the Firebase Admin SDK) are not available. All it can
//      do is a fast, cheap check for whether a `session` cookie is PRESENT,
//      and bounce to /login if it's missing entirely. This is just a UX
//      shortcut to avoid rendering protected UI for an obviously-logged-out
//      visitor — it is NOT real authentication.
//   2. Every protected Server Component page/layout MUST separately call
//      `requireRole(...)` (or `getCurrentUser()`) from
//      `src/lib/auth/session.ts`, which runs in the page's Node.js runtime
//      and actually verifies the cookie cryptographically via
//      `adminAuth.verifySessionCookie()` plus checks the caller's role.
//      A present-but-forged/expired/wrong-role cookie WILL pass this
//      middleware and must be caught at the page level.

const PROTECTED_PREFIXES = [
  "/student",
  "/tutor",
  "/warden",
  "/security",
  "/admin",
  "/account",
  "/print-shop",
  "/staff",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get("session")?.value);

  if (!hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/student/:path*",
    "/tutor/:path*",
    "/warden/:path*",
    "/security/:path*",
    "/admin/:path*",
    "/account/:path*",
    "/print-shop/:path*",
    "/staff/:path*",
  ],
};
