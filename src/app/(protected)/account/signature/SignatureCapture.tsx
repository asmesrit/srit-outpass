"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SignaturePad } from "@/components/SignaturePad";
import { ROLE_HOME_ROUTES } from "@/lib/firebase/auth-helpers";
import { pickPrimaryRole } from "@/lib/roles";
import { saveSignature } from "@/lib/outpass/saveSignature";
import type { UserRole } from "@/lib/types";

interface SignatureCaptureProps {
  uid: string;
  roles: UserRole[];
  initialSignatureUrl: string | null;
}

/**
 * Client-side wrapper around `SignaturePad` for the
 * `/account/signature` page. Handles the save mutation (via the
 * `saveSignature` server action) and the post-save success state with a
 * "Continue" button that routes to the signed-in user's role home page.
 */
export function SignatureCapture({
  uid,
  roles,
  initialSignatureUrl,
}: SignatureCaptureProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);

  async function handleSave(dataUrl: string) {
    setError(null);
    setSaving(true);
    try {
      const result = await saveSignature({ uid, dataUrl });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSavedUrl(result.url);
    } catch {
      setError("Failed to save signature. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (savedUrl) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          Signature saved successfully.
        </div>
        <button
          type="button"
          onClick={() => router.push(ROLE_HOME_ROUTES[pickPrimaryRole(roles)] || "/login")}
          className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="rounded-md border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      )}
      <SignaturePad
        initialSignatureUrl={initialSignatureUrl}
        onSave={handleSave}
        saving={saving}
      />
    </div>
  );
}
