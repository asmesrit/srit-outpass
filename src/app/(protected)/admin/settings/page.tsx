import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getStorageSummary } from "@/lib/admin/storage";
import { getCodeLimits } from "@/lib/auth/accessCodeStore";
import { adminDb } from "@/lib/firebase/admin";
import type { AppSettings } from "@/lib/types";
import { CodeLimitsForm } from "./CodeLimitsForm";
import { SettingsForm } from "./SettingsForm";
import { StorageSection } from "./StorageSection";

const DEFAULT_SETTINGS: AppSettings = {
  currentPhase: 1,
  slotDurationMinutes: 15,
  whatsappVerificationEnabled: false,
};

export default async function AdminSettingsPage() {
  await requireRole(["admin"]);

  const [snap, storage, codeLimits] = await Promise.all([
    adminDb.collection("config").doc("appSettings").get(),
    getStorageSummary(),
    getCodeLimits(),
  ]);
  const settings: AppSettings = snap.exists
    ? ({ ...DEFAULT_SETTINGS, ...snap.data() } as AppSettings)
    : DEFAULT_SETTINGS;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-text-primary">App Settings</h1>
      <p className="mt-1 text-sm text-text-secondary">
        Global configuration for the outpass system. Phase 2 and 3 options are shown for
        future planning only — no functionality beyond Phase 1 exists yet.
      </p>

      <div className="mt-6">
        <SettingsForm initial={settings} />
      </div>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-text-primary">Access Codes</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Limits for the codes that let new students sign up. A change applies to codes created
          afterwards.
        </p>
        <div className="mt-4">
          <CodeLimitsForm initial={codeLimits} />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-text-primary">Daily Backup</h2>
        <p className="mt-1 text-sm text-text-secondary">
          The Excel file saved on the server PC every night, and removing old passes.
        </p>
        <Link
          href="/admin/backup"
          className="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          Open Backup
        </Link>
      </section>

      <StorageSection
        summary={storage}
        usageUrl={`https://console.firebase.google.com/project/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/usage`}
      />
    </div>
  );
}
