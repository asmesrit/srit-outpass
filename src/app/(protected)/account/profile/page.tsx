import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { personalEmailRef } from "@/lib/auth/studentRecords";
import { adminDb } from "@/lib/firebase/admin";
import { InstallAppSection } from "@/components/InstallAppSection";
import { formatRoles } from "@/lib/roles";
import { ParentPhoneForm } from "./ParentPhoneForm";
import { ProfileForm } from "./ProfileForm";
import { UsernameForm } from "./UsernameForm";
import { PersonalEmailForm } from "./PersonalEmailForm";
import { SetPasswordForm } from "./SetPasswordForm";

export default async function ProfilePage() {
  const user = await requireRole([
    "student",
    "tutor",
    "deputy_warden",
    "chief_warden",
    "security",
    "print_shop",
    "admin",
  ]);

  let hostelName: string | null = null;
  if (user.hostelId) {
    const hostelSnap = await adminDb.collection("hostels").doc(user.hostelId).get();
    hostelName = (hostelSnap.data()?.name as string | undefined) ?? null;
  }

  const isStudent = user.roles.includes("student");
  const emailReservation =
    isStudent && user.personalEmail
      ? (await personalEmailRef(user.personalEmail).get()).data()
      : undefined;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">My Profile</h1>
      <p className="mt-1 text-sm text-text-secondary">
        View your account details and update the fields you&apos;re allowed to change.
      </p>

      {isStudent && (
        <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Institutional Details
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            These are managed by your institution — contact the admin office to correct them.
          </p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <InfoRow label="Register Number" value={user.registerNumber} />
            <InfoRow label="Class" value={user.className} />
            <InfoRow label="Year" value={user.year} />
            <InfoRow label="Hostel" value={hostelName} />
            <InfoRow label="Floor" value={user.floor} />
          </dl>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Account
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <InfoRow label="Role" value={formatRoles(user.roles)} />
          <InfoRow label="Login Email" value={user.email} />
        </dl>
        <p className="mt-3 text-xs text-text-secondary">
          Need to change your signature?{" "}
          <Link href="/account/signature" className="font-medium text-primary hover:underline">
            Redraw it here
          </Link>
          .
        </p>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Editable Details
        </h2>
        <div className="mt-4">
          {user.approval ? (
            <p className="text-sm text-text-secondary">
              You can change these once your account is approved.
            </p>
          ) : (
            <ProfileForm user={user} />
          )}
        </div>
      </section>

      {isStudent && !user.approval && (
        <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Parent&apos;s Phone
          </h2>
          <div className="mt-3">
            <ParentPhoneForm current={user.parentPhone} request={user.parentPhoneRequest} />
          </div>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Login Username
        </h2>
        <div className="mt-3">
          <UsernameForm currentUsername={user.username} />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Personal Email
        </h2>
        <div className="mt-3">
          <PersonalEmailForm
            key={user.personalEmail}
            currentEmail={user.personalEmail}
            confirmation={
              !isStudent ? null : emailReservation?.confirmed === true ? "confirmed" : "unconfirmed"
            }
          />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Password Sign-In
        </h2>
        <div className="mt-3">
          <SetPasswordForm />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
          Install App
        </h2>
        <p className="mt-1 text-xs text-text-secondary">
          Add SRIT Outpass to your home screen for quick, app-like access.
        </p>
        <div className="mt-3">
          <InstallAppSection />
        </div>
      </section>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="text-sm font-medium text-text-primary">{value || "—"}</dd>
    </div>
  );
}
