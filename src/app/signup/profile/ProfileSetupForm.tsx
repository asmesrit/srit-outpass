"use client";

import { useRouter } from "next/navigation";
import { StudentDetailsForm } from "@/components/StudentDetailsForm";
import { completeStudentOnboarding } from "@/lib/auth/studentOnboarding";
import type { StudentLists } from "@/lib/studentLists";

export function ProfileSetupForm({
  lists,
  collegeEmail,
}: {
  lists: StudentLists;
  collegeEmail: string;
}) {
  const router = useRouter();
  return (
    <StudentDetailsForm
      own
      profile={{}}
      lists={lists}
      collegeEmail={collegeEmail}
      submitLabel="Continue to Signature"
      onSubmit={completeStudentOnboarding}
      onSaved={() => router.push("/account/signature")}
    />
  );
}
