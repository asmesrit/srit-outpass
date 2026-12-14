import { requireRole } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import type { AppSettings } from "@/lib/types";
import { SettingsForm } from "./SettingsForm";

const DEFAULT_SETTINGS: AppSettings = {
  currentPhase: 1,
  slotDurationMinutes: 15,
  whatsappVerificationEnabled: false,
};

export default async function AdminSettingsPage() {
  await requireRole(["admin"]);

  const snap = await adminDb.collection("config").doc("appSettings").get();
  const settings: AppSettings = snap.exists
    ? ({ ...DEFAULT_SETTINGS, ...snap.data() } as AppSettings)
    : DEFAULT_SETTINGS;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">App Settings</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Global configuration for the outpass system. Phase 2 and 3 options are shown for
        future planning only — no functionality beyond Phase 1 exists yet.
      </p>

      <div className="mt-6">
        <SettingsForm initial={settings} />
      </div>
    </main>
  );
}
