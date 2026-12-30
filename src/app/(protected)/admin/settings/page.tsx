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

const UPKEEP = [
  {
    href: "/staff/export",
    title: "Export Passes",
    text: "Download the passes between any two dates as a CSV file for Excel.",
  },
  {
    href: "/admin/check",
    title: "App Check",
    text: "Shows anything that needs to be put right, such as a floor without a warden.",
  },
  {
    href: "/admin/backup",
    title: "Daily Backup",
    text: "The Excel and JSON files saved on the server PC every night, and removing old passes.",
  },
  {
    href: "/admin/year",
    title: "New Academic Year",
    text: "Once a year: move students up, turn off final year logins and clear last year's passes.",
  },
];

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
        <h2 className="text-lg font-semibold text-text-primary">Looking After the App</h2>
        <ul className="mt-3 divide-y divide-surface-border rounded-lg border border-surface-border bg-surface-card shadow-sm">
          {UPKEEP.map(({ href, title, text }) => (
            <li key={href} className="px-5 py-4">
              <Link href={href} className="font-semibold text-primary hover:underline">
                {title}
              </Link>
              <p className="mt-0.5 text-sm text-text-secondary">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <StorageSection
        summary={storage}
        usageUrl={`https://console.firebase.google.com/project/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/usage`}
      />
    </div>
  );
}
