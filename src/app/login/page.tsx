"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ROLE_HOME_ROUTES,
  establishSession,
  signInWithGoogle,
  signInWithRegisterNumber,
} from "@/lib/firebase/auth-helpers";

export default function LoginPage() {
  const router = useRouter();
  const [registerNumber, setRegisterNumber] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"google" | "register" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setError(null);
    setLoading("google");
    try {
      await signInWithGoogle();
      const role = await establishSession();
      router.push(ROLE_HOME_ROUTES[role]);
    } catch {
      setError("Google sign-in failed. Please try again.");
      setLoading(null);
    }
  }

  async function handleRegisterNumberSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading("register");
    try {
      await signInWithRegisterNumber(registerNumber, password);
      const role = await establishSession();
      router.push(ROLE_HOME_ROUTES[role]);
    } catch {
      setError("Invalid register number or password.");
      setLoading(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-surface px-4 py-12 font-sans">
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

        <form onSubmit={handleRegisterNumberSignIn} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="registerNumber"
              className="mb-1 block text-sm font-medium text-text-primary"
            >
              Register Number
            </label>
            <input
              id="registerNumber"
              type="text"
              required
              value={registerNumber}
              onChange={(e) => setRegisterNumber(e.target.value)}
              className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
              placeholder="e.g. 21CS001"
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
            {loading === "register" ? "Signing in..." : "Sign in"}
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
  );
}
