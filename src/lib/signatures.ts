import "server-only";

import { createHash } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import type { ApprovalRecord, Outpass } from "@/lib/types";

// E-signatures are kept once each in `signatures/{id}`. Profiles and passes
// hold only a short address ("/api/signature/{id}") in their `signatureUrl`
// fields. An image is 25-100 KB and used to be copied into every pass up to
// four times, which would have filled the free plan's 1 GB within months.
//
// A stored signature is never changed: redrawing one makes a new document,
// so a pass keeps showing the signature it was actually signed with.
//
// Older profiles and passes still hold the image itself (a "data:" URL).
// Everything here accepts both forms; the admin's Settings page converts the
// old ones (see src/lib/admin/storage.ts).

const URL_PREFIX = "/api/signature/";

export interface StoredSignature {
  uid: string;
  dataUrl: string;
  bytes: number;
}

export function isEmbeddedSignature(url: string | null | undefined): url is `data:${string}` {
  return Boolean(url?.startsWith("data:"));
}

/** Where a signature belongs. The same person's same image always gives the same id. */
export function signatureRecord(uid: string, dataUrl: string) {
  const hash = createHash("sha256").update(dataUrl).digest("hex").slice(0, 20);
  const id = `${uid}_${hash}`;
  return {
    ref: adminDb.collection("signatures").doc(id),
    url: `${URL_PREFIX}${id}`,
    data: { uid, dataUrl, bytes: dataUrl.length } satisfies StoredSignature,
  };
}

/** One stored signature as a PNG file, or null if there is none with this id. */
export async function signaturePng(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!/^[\w-]+$/.test(id)) return null;
  const snap = await adminDb.collection("signatures").doc(id).get();
  const stored = snap.data() as StoredSignature | undefined;
  if (!stored) return null;
  return new Uint8Array(Buffer.from(stored.dataUrl.slice(stored.dataUrl.indexOf(",") + 1), "base64"));
}

/** Saves a newly drawn signature and points the user's profile at it. */
export async function saveUserSignature(uid: string, dataUrl: string): Promise<string> {
  const { ref, url, data } = signatureRecord(uid, dataUrl);
  const batch = adminDb.batch();
  batch.set(ref, data);
  batch.update(adminDb.collection("users").doc(uid), { signatureUrl: url });
  await batch.commit();
  return url;
}

/**
 * The address to record when this user signs something. Someone whose profile
 * still holds the old embedded image is moved to the new form here, so no new
 * pass ever gets an embedded copy. Throws if they have no signature yet.
 */
export async function signatureForSigning(user: {
  uid: string;
  signatureUrl: string | null;
}): Promise<string> {
  if (!user.signatureUrl) throw new Error("Please set up your signature first.");
  if (!isEmbeddedSignature(user.signatureUrl)) return user.signatureUrl;
  return saveUserSignature(user.uid, user.signatureUrl);
}

/**
 * The actual image behind a `signatureUrl`, for the PDF. Returns null unless
 * the signature belongs to `uid`, so one person's pass can never be printed
 * with somebody else's signature.
 */
async function signatureImage(
  url: string | null | undefined,
  uid: string
): Promise<string | null> {
  if (!url) return null;
  if (isEmbeddedSignature(url)) return url;
  if (!url.startsWith(URL_PREFIX)) return null;

  const snap = await adminDb.collection("signatures").doc(url.slice(URL_PREFIX.length)).get();
  const stored = snap.data() as StoredSignature | undefined;
  return stored?.uid === uid ? stored.dataUrl : null;
}

/** A copy of the pass with every signature address replaced by its image. */
export async function withSignatureImages(outpass: Outpass): Promise<Outpass> {
  const approvalWithImage = async (approval: ApprovalRecord | null | undefined) =>
    approval
      ? {
          ...approval,
          signatureUrl: (await signatureImage(approval.signatureUrl, approval.by)) ?? "",
        }
      : null;

  const [student, tutorApproval, deputyWardenApproval, chiefWardenApproval, ac, hod] =
    await Promise.all([
      signatureImage(outpass.studentSnapshot.signatureUrl, outpass.studentId),
      approvalWithImage(outpass.tutorApproval),
      approvalWithImage(outpass.deputyWardenApproval),
      approvalWithImage(outpass.chiefWardenApproval),
      approvalWithImage(outpass.acApproval),
      approvalWithImage(outpass.hodApproval),
    ]);

  return {
    ...outpass,
    studentSnapshot: { ...outpass.studentSnapshot, signatureUrl: student ?? "" },
    tutorApproval,
    deputyWardenApproval,
    chiefWardenApproval,
    ...(ac ? { acApproval: ac } : {}),
    ...(hod ? { hodApproval: hod } : {}),
  };
}
