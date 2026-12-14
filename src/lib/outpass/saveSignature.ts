"use server";

import { z } from "zod";
import { adminDb, adminStorage } from "@/lib/firebase/admin";

const saveSignatureSchema = z.object({
  uid: z.string().min(1),
  dataUrl: z.string().startsWith("data:image/png;base64,"),
});

export type SaveSignatureInput = z.infer<typeof saveSignatureSchema>;

export type SaveSignatureResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Server Action. Input: `{ uid, dataUrl }` where `dataUrl` is a base64 PNG
 * data URL (as produced by `SignatureCanvas.getTrimmedCanvas().toDataURL()`
 * in `src/components/SignaturePad.tsx`). Decodes it, uploads to Firebase
 * Storage at `signatures/{uid}.png`, makes it publicly readable, and
 * updates `users/{uid}.signatureUrl` in Firestore. Returns the public URL.
 */
export async function saveSignature(
  input: SaveSignatureInput
): Promise<SaveSignatureResult> {
  const parsed = saveSignatureSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid signature data submitted." };
  }

  const { uid, dataUrl } = parsed.data;

  try {
    const base64Data = dataUrl.slice("data:image/png;base64,".length);
    const buffer = Buffer.from(base64Data, "base64");

    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    const bucket = bucketName
      ? adminStorage.bucket(bucketName)
      : adminStorage.bucket();

    const filePath = `signatures/${uid}.png`;
    const file = bucket.file(filePath);

    await file.save(buffer, {
      contentType: "image/png",
      public: true,
      metadata: {
        cacheControl: "public, max-age=31536000",
      },
    });
    await file.makePublic();

    const url = `https://storage.googleapis.com/${bucket.name}/${filePath}`;

    await adminDb.collection("users").doc(uid).update({ signatureUrl: url });

    return { ok: true, url };
  } catch {
    return { ok: false, error: "Failed to save signature." };
  }
}
