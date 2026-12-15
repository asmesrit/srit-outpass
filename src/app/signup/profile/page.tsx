import { redirect } from "next/navigation";
import Image from "next/image";
import { getCurrentUser, getPendingOnboardingUser } from "@/lib/auth/session";
import { ROLE_HOME_ROUTES } from "@/lib/firebase/auth-helpers";
import { pickPrimaryRole } from "@/lib/roles";
import { Footer } from "@/components/Footer";
import { ProfileSetupForm } from "./ProfileSetupForm";

export default async function OnboardingProfilePage() {
  const pending = await getPendingOnboardingUser();

  if (!pending) {
    // Either not signed in at all, or they already finished onboarding at
    // some point — in that second case send them to their actual dashboard
    // instead of back to the signup entry.
    const existingUser = await getCurrentUser();
    if (existingUser) redirect(ROLE_HOME_ROUTES[pickPrimaryRole(existingUser.roles)] || "/login");
    redirect("/signup");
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
        <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-text-primary">Complete Your Profile</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Signed in as <span className="font-medium text-text-primary">{pending.email}</span>.
            Fill in your details to finish setting up your account.
          </p>
          <div className="mt-6">
            <ProfileSetupForm />
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
