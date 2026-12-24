import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { UserRole } from "@/lib/types";

// Session cookie lifetime: 5 days, in milliseconds (as required by
// `adminAuth.createSessionCookie`).
const SESSION_EXPIRES_IN_MS = 60 * 60 * 24 * 5 * 1000;

const SESSION_COOKIE_NAME = "session";

/**
 * POST /api/auth/session
 * Body: { idToken: string }
 *
 * Verifies the Firebase ID token for the just-signed-in client, mints a
 * long-lived session cookie, and sets it as an httpOnly cookie regardless of
 * whether a `users/{uid}` Firestore profile exists yet — a brand-new student
 * who just signed in with Google for the first time has a valid Firebase
 * Auth identity but no profile until they complete onboarding
 * (see src/lib/auth/studentOnboarding.ts), and the onboarding/profile-setup
 * pages need a working session cookie to know who they are. Returns `roles:
 * null` in that case instead of erroring — the client is expected to send
 * such a user to /signup to complete onboarding rather than treating this
 * as a login failure.
 */
export async function POST(request: NextRequest) {
  let idToken: string | undefined;
  try {
    const body = (await request.json()) as { idToken?: string };
    idToken = body.idToken;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!idToken) {
    return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);

    const userSnapshot = await adminDb
      .collection("users")
      .doc(decoded.uid)
      .get();

    if (userSnapshot.data()?.active === false) {
      return NextResponse.json(
        { error: "Your account is inactive. Please contact the admin." },
        { status: 403 }
      );
    }

    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_IN_MS,
    });

    const roles = (userSnapshot.data()?.roles as UserRole[] | undefined) ?? null;

    const response = NextResponse.json({ roles });
    response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_EXPIRES_IN_MS / 1000,
      path: "/",
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Invalid or expired ID token." },
      { status: 401 }
    );
  }
}

/**
 * DELETE /api/auth/session
 *
 * Clears the session cookie (logout).
 */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
