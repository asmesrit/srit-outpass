"use client";

import { useRouter } from "next/navigation";
import { StudentDetailsForm } from "@/components/StudentDetailsForm";
import { resubmitStudentDetails } from "@/lib/auth/studentOnboarding";
import type { StudentLists } from "@/lib/studentLists";
import type { UserProfile } from "@/lib/types";

export function ResubmitForm({ profile, lists }: { profile: UserProfile; lists: StudentLists }) {
  const router = useRouter();
  return (
    <StudentDetailsForm
      own
      profile={profile}
      lists={lists}
      collegeEmail={profile.email}
      submitLabel="Send Again"
      onSubmit={resubmitStudentDetails}
      onSaved={() => router.refresh()}
    />
  );
}
