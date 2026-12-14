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
    <div className="flex min-h-screen flex-1 items-center justify-center bg-surface px-4 py-12 font-sans">
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-text-primary">
          Your Signature
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          This signature will be used on your outpass approvals and
          documents.
        </p>

        <div className="mt-6">
          <SignatureCapture uid={user.uid} role={user.role} initialSignatureUrl={user.signatureUrl} />
        </div>
      </div>
    </div>
  );
}
