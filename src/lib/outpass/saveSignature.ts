"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { saveUserSignature } from "@/lib/signatures";

// Firebase Storage requires the paid Blaze plan, so signatures are kept as
// base64 PNGs in Firestore, one document each (see src/lib/signatures.ts).
// SignaturePad already shrinks them to a few tens of KB; this is only a
// generous limit on what the server will accept.
const MAX_DATA_URL_LENGTH = 400_000; // ~290KB of actual image bytes

const saveSignatureSchema = z.object({
  dataUrl: z
    .string()
    .startsWith("data:image/png;base64,")
    .max(MAX_DATA_URL_LENGTH, "Signature image is too large."),
});

export type SaveSignatureInput = z.infer<typeof saveSignatureSchema>;

export type SaveSignatureResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Server Action. Always saves to the signed-in user's own profile — the uid
 * comes from the verified session, never from the caller, so nobody can
 * replace someone else's signature. Input: `{ dataUrl }`, a base64 PNG
 * data URL (as produced by `SignatureCanvas.toDataURL()` in
 * `src/components/SignaturePad.tsx`).
 */
export async function saveSignature(
  input: SaveSignatureInput
): Promise<SaveSignatureResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Your session expired. Please sign in again." };
  }

  const parsed = saveSignatureSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid signature data submitted.",
    };
  }

  const { dataUrl } = parsed.data;

  try {
    return { ok: true, url: await saveUserSignature(user.uid, dataUrl) };
  } catch {
    return { ok: false, error: "Failed to save signature." };
  }
}
