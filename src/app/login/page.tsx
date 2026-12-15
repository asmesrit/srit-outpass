"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ROLE_HOME_ROUTES,
  establishSession,
  signInWithGoogle,
  signInWithIdentifier,
} from "@/lib/firebase/auth-helpers";
import { provisionStaffFromInvite } from "@/lib/auth/staffOnboarding";
import { pickPrimaryRole } from "@/lib/roles";
import { auth } from "@/lib/firebase/client";
import { Footer } from "@/components/Footer";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"google" | "password" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setError(null);
    setLoading("google");
    try {
      await signInWithGoogle();

      // If this email was pre-approved by the admin as faculty/staff (no
      // users/{uid} profile yet), auto-provision their profile from that
      // invite before reading the session role — a no-op for everyone else
      // (returning users, or a first-time student with no invite).
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        await provisionStaffFromInvite(idToken);
      }

      const roles = await establishSession();
      // A null roles means this Google account has never finished
      // onboarding (no users/{uid} profile yet) — send them to sign-up to
      // complete it instead of erroring, since clicking "Sign in" instead
      // of "Sign up" is an easy mistake for a first-time student to make.
      router.push((roles && ROLE_HOME_ROUTES[pickPrimaryRole(roles)]) || "/signup");
    } catch {
      setError("Google sign-in failed. Please try again.");
      setLoading(null);
    }
  }

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading("password");
    try {
      await signInWithIdentifier(identifier, password);
      const roles = await establishSession();
      router.push((roles && ROLE_HOME_ROUTES[pickPrimaryRole(roles)]) || "/signup");
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Invalid login or password."
      );
      setLoading(null);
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
        <h1 className="text-2xl font-semibold text-text-primary">
          Sign in to Outpass
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          SRIT Hostel Outpass Management System
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading !== null}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-md border border-surface-border bg-white px-4 py-2.5 text-sm font-medium text-text-primary hover:bg-surface disabled:opacity-50"
        >
          {loading === "google" ? "Signing in..." : "Sign in with Google"}
        </button>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-surface-border" />
          <span className="text-xs font-medium uppercase text-text-secondary">
            or
          </span>
          <div className="h-px flex-1 bg-surface-border" />
        </div>

        <form onSubmit={handlePasswordSignIn} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="identifier"
              className="mb-1 block text-sm font-medium text-text-primary"
            >
              Register Number / Email / Mobile / Username
            </label>
            <input
              id="identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
              placeholder="e.g. 21CS001, you@sritcbe.ac.in, or 98765xxxxx"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-text-primary"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            disabled={loading !== null}
            className="mt-2 w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-dark disabled:opacity-50"
          >
            {loading === "password" ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-text-secondary">
          New student?{" "}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </div>
      </div>
      <Footer />
    </div>
  );
}
