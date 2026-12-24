import Link from "next/link";
import { RefreshButton } from "@/components/RefreshButton";
import { getStudentLists } from "@/lib/studentLists";
import type { UserProfile } from "@/lib/types";
import { ResubmitForm } from "./ResubmitForm";

/** Shown instead of the dashboard until the student's details are approved. */
export async function ApprovalNotice({ user }: { user: UserProfile }) {
  if (user.approval?.status === "rejected") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-semibold text-text-primary">Please correct your details</h1>
        <div className="mt-4 rounded-lg border border-danger/25 bg-danger/10 p-4 text-sm text-danger">
          <p className="font-semibold">Your details were not approved:</p>
          <p className="mt-1 whitespace-pre-line break-words">{user.approval.reason}</p>
        </div>
        <p className="mt-4 text-sm text-text-secondary">
          Correct the form and send it again. You don&apos;t need a new access code.
        </p>
        <section className="mt-4 rounded-lg border border-surface-border bg-surface-card p-6 shadow-sm">
          <ResubmitForm profile={user} lists={await getStudentLists()} />
        </section>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="rounded-lg border border-surface-border bg-surface-card p-6 text-center shadow-sm">
        <h1 className="text-2xl font-semibold text-text-primary">Waiting for approval</h1>
        <p className="mt-2 text-sm text-text-secondary">
          Your details were sent to your deputy warden. You can request outpasses as soon as they
          are approved.
        </p>
        <div className="mt-4">
          <RefreshButton />
        </div>
        {!user.signatureUrl && (
          <p className="mt-4 text-sm text-text-secondary">
            Meanwhile, please{" "}
            <Link href="/account/signature" className="font-medium text-primary hover:underline">
              add your signature
            </Link>
            .
          </p>
        )}
        <p className="mt-4 text-sm text-text-secondary">
          To sign in with your personal Google account too, confirm that email once in{" "}
          <Link href="/account/profile" className="font-medium text-primary hover:underline">
            My Profile
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
