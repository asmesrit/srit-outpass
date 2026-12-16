"use server";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { StaffInvite } from "@/lib/types";

// Faculty/staff provisioning via admin-created invites (see
// src/lib/admin/actions.ts createStaffInvite). An admin adds a staff
// member's email + intended role(s) ahead of time, with no password. The
// first time that email signs in with Google and has no `users/{uid}`
// profile yet, `provisionStaffFromInvite` looks up a matching invite and
// auto-creates their profile + custom claim from it, then consumes
// (deletes) the invite. If there's no matching invite, this is a no-op —
// the caller falls through to the normal student-signup path.

export type ProvisionStaffResult =
  | { ok: true; provisioned: boolean }
  | { ok: false; error: string };

export async function provisionStaffFromInvite(
  idToken: string
): Promise<ProvisionStaffResult> {
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    return { ok: false, error: "Your sign-in session expired. Please try again." };
  }

  const existing = await adminDb.collection("users").doc(decoded.uid).get();
  if (existing.exists) {
    // Already has a profile (staff or student) — nothing to provision.
    return { ok: true, provisioned: false };
  }

  const email = (decoded.email ?? "").toLowerCase();
  if (!email) {
    return { ok: false, error: "No email on this Google account." };
  }

  const inviteRef = adminDb.collection("staffInvites").doc(email);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) {
    return { ok: false, error: "No invite found for this email." };
  }

  const invite = inviteSnap.data() as StaffInvite;
  const now = new Date().toISOString();

  await adminAuth.setCustomUserClaims(decoded.uid, { roles: invite.roles });
  await adminDb
    .collection("users")
    .doc(decoded.uid)
    .set({
      uid: decoded.uid,
      roles: invite.roles,
      name: invite.name ?? decoded.name ?? email,
      email,
      phone: invite.phone ?? "",
      signatureUrl: null,
      fcmTokens: [],
      active: true,
      hostelIds: invite.hostelIds ?? [],
      createdAt: now,
    });

  if (invite.roles.includes("tutor") && invite.tutorClasses?.length) {
    await Promise.all(
      invite.tutorClasses.map((c) =>
        adminDb.collection("tutorAssignments").add({
          tutorUid: decoded.uid,
          className: c.className,
          year: c.year,
        })
      )
    );
  }

  await inviteRef.delete();

  return { ok: true, provisioned: true };
}
