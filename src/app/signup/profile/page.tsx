import { redirect } from "next/navigation";
import Image from "next/image";
import type { AccessCode } from "@/lib/accessCodes";
import { accessCodeRef, getChosenCode, placeProblem } from "@/lib/auth/accessCodeStore";
import { getCurrentUser, getPendingOnboardingUser } from "@/lib/auth/session";
import { ROLE_HOME_ROUTES } from "@/lib/firebase/auth-helpers";
import { pickPrimaryRole } from "@/lib/roles";
import { getStudentLists } from "@/lib/studentLists";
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

  const chosen = await getChosenCode();
  const code = chosen
    ? ((await accessCodeRef(chosen).get()).data() as AccessCode | undefined)
    : undefined;
  if (placeProblem(code, pending.uid)) redirect("/signup");

  const lists = await getStudentLists();
  // A code made for one block only offers that block.
  const hostels = lists.hostels.filter((h) => !code?.hostelId || h.id === code.hostelId);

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
        <div className="w-full max-w-2xl rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-text-primary">Complete Your Profile</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Signed in as <span className="font-medium text-text-primary">{pending.email}</span>.
            Fill in your details. Your deputy warden will check them before you can request
            outpasses.
          </p>
          <div className="mt-6">
            <ProfileSetupForm lists={{ ...lists, hostels }} collegeEmail={pending.email} />
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
