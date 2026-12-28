import { getCurrentUser } from "@/lib/auth/session";
import { adminDb } from "@/lib/firebase/admin";
import { hasAnyRole } from "@/lib/roles";
import type { StoredSignature } from "@/lib/signatures";
import type { UserRole } from "@/lib/types";

const APPROVERS: UserRole[] = [
  "tutor",
  "academic_coordinator",
  "hod",
  "deputy_warden",
  "chief_warden",
  "head_warden",
  "admin",
];

/**
 * Serves one stored signature image (see src/lib/signatures.ts). Only its
 * owner, and the staff whose screens show the approval chain, may see it. An id
 * can't be guessed: it ends in a fingerprint of the image.
 *
 * The browser may keep a copy but must ask before each use ("no-cache" plus
 * an ETag), so a copy can't be opened by the next person to sign in on the
 * same computer. The image never changes, so the answer to a permitted
 * repeat request is just "still valid".
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const { id } = await params;
  // Ids are "{owner's uid}_{hash}".
  const allowed =
    id.slice(0, id.lastIndexOf("_")) === user.uid ||
    hasAnyRole(user.roles, APPROVERS);
  if (!allowed) return new Response("Not found", { status: 404 });

  const caching = { "Cache-Control": "private, no-cache", ETag: `"${id}"` };
  if (request.headers.get("if-none-match") === caching.ETag) {
    return new Response(null, { status: 304, headers: caching });
  }

  const snap = await adminDb.collection("signatures").doc(id).get();
  const signature = snap.data() as StoredSignature | undefined;
  if (!signature) return new Response("Not found", { status: 404 });

  const base64 = signature.dataUrl.slice(signature.dataUrl.indexOf(",") + 1);
  return new Response(new Uint8Array(Buffer.from(base64, "base64")), {
    headers: { ...caching, "Content-Type": "image/png", "X-Content-Type-Options": "nosniff" },
  });
}
