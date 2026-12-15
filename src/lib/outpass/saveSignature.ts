"use server";

import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";

// Firebase Storage now requires the Blaze (pay-as-you-go) plan even to use
// its free-tier quota — this project stays on the free Spark plan instead,
// so a signature is stored as a base64 PNG data URL directly on the
// Firestore document rather than as a Storage file. A signature canvas PNG
// (mostly flat white background, which compresses very well) is typically
// a few KB to a few tens of KB, nowhere near Firestore's 1MB per-document
// limit (and it gets embedded up to 4 times per outpass, via the
// per-approval signatureUrl snapshots — still comfortably under the
// limit), so this guard is a generous sanity cap, not a tight budget.
const MAX_DATA_URL_LENGTH = 400_000; // ~290KB of actual image bytes

const saveSignatureSchema = z.object({
  uid: z.string().min(1),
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
 * Server Action. Input: `{ uid, dataUrl }` where `dataUrl` is a base64 PNG
 * data URL (as produced by `SignatureCanvas.toDataURL()` in
 * `src/components/SignaturePad.tsx`). Stores it directly on
 * `users/{uid}.signatureUrl` — the field name is kept for compatibility with
 * every other agent's code that reads it, even though it now holds a data
 * URL rather than a Storage URL. Both `<img src="...">` and
 * `@react-pdf/renderer`'s `<Image src="...">` render a data URL exactly like
 * a normal remote URL, so nothing downstream needs to change.
 */
export async function saveSignature(
  input: SaveSignatureInput
): Promise<SaveSignatureResult> {
  const parsed = saveSignatureSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid signature data submitted.",
    };
  }

  const { uid, dataUrl } = parsed.data;

  try {
    await adminDb.collection("users").doc(uid).update({ signatureUrl: dataUrl });
    return { ok: true, url: dataUrl };
  } catch {
    return { ok: false, error: "Failed to save signature." };
  }
}
