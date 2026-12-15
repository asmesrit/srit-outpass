"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { ROLE_HOME_ROUTES, establishSession, signInWithGoogle } from "@/lib/firebase/auth-helpers";
import { startStudentOnboarding } from "@/lib/auth/studentOnboarding";
import { pickPrimaryRole } from "@/lib/roles";
import { Footer } from "@/components/Footer";

const COLLEGE_EMAIL_DOMAIN = "sritcbe.ac.in";

export default function SignupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleContinue() {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle(COLLEGE_EMAIL_DOMAIN);

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error("Sign-in failed. Please try again.");

      const result = await startStudentOnboarding(idToken);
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
    } catch {
      setError("Google sign-in failed. Please try again.");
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
            Create your outpass account using your official college Google account
            (<span className="font-medium text-text-primary">@{COLLEGE_EMAIL_DOMAIN}</span>).
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleContinue}
            disabled={loading}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-md border border-surface-border bg-white px-4 py-2.5 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-50"
          >
            {loading ? "Signing in..." : `Continue with your ${COLLEGE_EMAIL_DOMAIN} account`}
          </button>

          <p className="mt-4 text-xs text-text-secondary">
            Don&apos;t have your college email yet? Check back once it&apos;s issued — this is
            required for every student account.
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
