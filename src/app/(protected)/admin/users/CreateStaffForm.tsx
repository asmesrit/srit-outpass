"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createStaffAccount } from "@/lib/admin/actions";
import type { StaffRole } from "@/lib/admin/actions";
import { ROLE_LABELS } from "@/lib/roles";
import type { AcademicYear, Department } from "@/lib/types";
import { ClassOptions } from "@/components/ClassOptions";

const ROLE_OPTIONS: StaffRole[] = [
  "tutor",
  "deputy_warden",
  "chief_warden",
  "security",
  "print_shop",
];

const YEAR_OPTIONS: AcademicYear[] = ["1", "2", "3", "4"];

export function CreateStaffForm({ departments }: { departments: Department[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [tutorClassName, setTutorClassName] = useState("");
  const [tutorYear, setTutorYear] = useState<AcademicYear>("1");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function toggleRole(role: StaffRole) {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (roles.length === 0) {
      setError("Select at least one role");
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await createStaffAccount({
        email,
        password,
        name,
        phone,
        roles,
        tutorClasses:
          roles.includes("tutor") && tutorClassName.trim()
            ? [{ className: tutorClassName.trim(), year: tutorYear }]
            : undefined,
      });
      if (result.ok) {
        setSuccess(`Account created for ${name}.`);
        setEmail("");
        setPassword("");
        setName("");
        setPhone("");
        setRoles([]);
        setTutorClassName("");
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("Failed to create account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 gap-4 rounded-lg border border-surface-border bg-surface-card p-4 shadow-sm sm:grid-cols-2"
    >
      <div>
        <label className="block text-sm font-medium text-text-primary">Name</label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Phone</label>
        <input
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">Email</label>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-text-primary">
          Temporary Password
        </label>
        <input
          required
          type="password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="sm:col-span-2">
        <span className="block text-sm font-medium text-text-primary">Role(s)</span>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {ROLE_OPTIONS.map((role) => (
            <label key={role} className="flex items-center gap-1.5 text-sm text-text-primary">
              <input
                type="checkbox"
                checked={roles.includes(role)}
                onChange={() => toggleRole(role)}
              />
              {ROLE_LABELS[role]}
            </label>
          ))}
        </div>
      </div>

      {roles.includes("tutor") && (
        <div className="sm:col-span-2 grid grid-cols-1 gap-4 rounded-md border border-surface-border bg-surface p-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-text-primary">
              Tutor for Class <span className="text-text-secondary">(optional)</span>
            </label>
            <select
              aria-label="Tutor for class"
              value={tutorClassName}
              onChange={(e) => setTutorClassName(e.target.value)}
              className="mt-1 w-full rounded-md border border-surface-border bg-surface-card px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Not now</option>
              <ClassOptions departments={departments} />
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-text-primary">Year</label>
            <select
              value={tutorYear}
              onChange={(e) => setTutorYear(e.target.value as AcademicYear)}
              className="mt-1 w-full rounded-md border border-surface-border bg-surface-card px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
          </div>
          <p className="sm:col-span-2 text-xs text-text-secondary">
            Classes are added on the Academics page, where this can also be changed later.
          </p>
        </div>
      )}

      {error && (
        <p className="sm:col-span-2 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {success && (
        <p className="sm:col-span-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success">
          {success}
        </p>
      )}

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Creating…" : "Create Staff Account"}
        </button>
      </div>
    </form>
  );
}
