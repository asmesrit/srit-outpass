"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import {
  ROLE_HOME_ROUTES,
  establishSession,
  signInErrorMessage,
  signInWithGoogle,
} from "@/lib/firebase/auth-helpers";
import { checkAccessCode, startStudentOnboarding } from "@/lib/auth/studentOnboarding";
import { COLLEGE_EMAIL_DOMAIN } from "@/lib/collegeEmail";
import { pickPrimaryRole } from "@/lib/roles";
import { Footer } from "@/components/Footer";

export default function SignupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  // Signing in is a separate step because browsers block a sign-in window that
  // doesn't open straight from a click.
  const [codeAccepted, setCodeAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await checkAccessCode(code);
      if (result.ok) setCodeAccepted(true);
      else setError(result.error);
    } catch {
      setError("Could not check the code. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleContinue() {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle(COLLEGE_EMAIL_DOMAIN);

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error("Sign-in failed. Please try again.");

      const result = await startStudentOnboarding(idToken, code);
      if (!result.ok) {
        await signOut(auth);
        setError(result.error);
        setLoading(false);
        return;
      }

      const roles = await establishSession();

      if (result.status === "existing") {
        router.push((roles && ROLE_HOME_ROUTES[pickPrimaryRole(roles)]) || "/login");
      } else {
        router.push("/signup/profile");
      }
    } catch (err) {
      setError(signInErrorMessage(err, "Google sign-in failed. Please try again."));
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface font-sans">
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <Image
          src="/logos/srit.png"
          alt="SRIT"
          width={64}
          height={86}
          className="mb-6 h-16 w-auto"
          priority
        />
        <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-text-primary">Student Sign Up</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {codeAccepted ? (
              <>
                Code accepted. Now sign in with your official college Google account (
                <span className="font-medium text-text-primary">@{COLLEGE_EMAIL_DOMAIN}</span>).
              </>
            ) : (
              "Enter the access code you were given by your deputy warden or the admin."
            )}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger"
            >
              {error}
            </div>
          )}

          {codeAccepted ? (
            <>
              <button
                type="button"
                onClick={handleContinue}
                disabled={loading}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-md border border-surface-border bg-white px-4 py-2.5 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-50"
              >
                {loading ? "Signing in..." : `Continue with your ${COLLEGE_EMAIL_DOMAIN} account`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCodeAccepted(false);
                  setError(null);
                }}
                disabled={loading}
                className="mt-3 w-full text-center text-sm font-medium text-primary hover:underline disabled:opacity-50"
              >
                Use a different code
              </button>
            </>
          ) : (
            <form onSubmit={handleCode} className="mt-6 flex flex-col gap-4">
              <div>
                <label
                  htmlFor="access-code"
                  className="mb-1 block text-sm font-medium text-text-primary"
                >
                  Access Code
                </label>
                <input
                  id="access-code"
                  required
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7M-4QX"
                  className="w-full rounded-md border border-surface-border px-3 py-2 text-center font-mono text-lg tracking-widest text-text-primary outline-none placeholder:text-sm placeholder:tracking-normal focus:border-primary"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50"
              >
                {loading ? "Checking..." : "Continue"}
              </button>
            </form>
          )}

          <p className="mt-4 text-xs text-text-secondary">
            Don&apos;t have a code or your college email yet? Ask your deputy warden. Every student
            account needs both.
          </p>

          <p className="mt-6 text-center text-sm text-text-secondary">
            Already onboarded?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
      <Footer />
    </div>
  );
}
