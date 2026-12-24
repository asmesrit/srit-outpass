import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { StaffInvite } from "@/lib/types";

// Faculty/staff provisioning via admin-created invites (see
// src/lib/admin/actions.ts createStaffInvite). An admin adds a staff
// member's email + intended role(s) ahead of time, with no password. The
// first time that email signs in with Google and has no `users/{uid}`
// profile yet, `provisionStaffFromInvite` looks up a matching invite and
// auto-creates their profile + custom claim from it, then consumes
// (deletes) the invite.

/** Makes the account of invited staff who have no profile yet. False if there is no invite. */
export async function provisionStaffFromInvite(decoded: DecodedIdToken): Promise<boolean> {
  const email = (decoded.email ?? "").toLowerCase();
  // Without a verified address, anyone could claim someone else's invite.
  if (!email || decoded.email_verified !== true) return false;

  const inviteRef = adminDb.collection("staffInvites").doc(email);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) return false;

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

  return true;
}
