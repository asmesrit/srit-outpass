import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SignatureCapture } from "./SignatureCapture";

/**
 * Server Component. Requires a valid session (any role may need to capture
 * a signature — students, tutors, and wardens all sign approvals/outpasses).
 * Redirects to /login if not signed in.
 */
export default async function AccountSignaturePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <div className="rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-text-primary">
          Your Signature
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          This signature will be used on your outpass approvals and
          documents.
        </p>

        <div className="mt-6">
          <SignatureCapture uid={user.uid} roles={user.roles} initialSignatureUrl={user.signatureUrl} />
        </div>
      </div>
    </div>
  );
}
