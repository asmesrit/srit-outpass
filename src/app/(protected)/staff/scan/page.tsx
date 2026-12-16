import { requireRole } from "@/lib/auth/session";
import { StaffScanForm } from "./StaffScanForm";

export default async function StaffScanPage() {
  await requireRole(["tutor", "deputy_warden", "chief_warden", "admin"]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">Scan QR</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Scan a student&apos;s pass QR to jump straight to whatever action is next for
        it — allotting a slot, the parent-verification call, or your approval — as an
        alternative to browsing your dashboard or queue.
      </p>

      <div className="mt-6">
        <StaffScanForm />
      </div>
    </div>
  );
}
