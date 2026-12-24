import "server-only";

import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { personalEmailRef } from "@/lib/auth/studentRecords";
import { isCollegeEmail } from "@/lib/collegeEmail";
import type { ImportedStudent } from "@/lib/studentImport";
import type { UserProfile } from "@/lib/types";

// Students the admin imported from an Excel list. They need no access code and
// no approval: their account is made the first time they sign in with Google
// using their college email.

export const studentImports = () => adminDb.collection("studentImports");

/** Makes the account of a student on the imported list. False if they aren't on it. */
export async function joinFromImport(token: {
  uid: string;
  email?: string;
  email_verified?: boolean;
}): Promise<boolean> {
  const email = (token.email ?? "").toLowerCase();
  // Without a verified address, anyone could take an imported student's place.
  if (token.email_verified !== true || !isCollegeEmail(email)) return false;

  const importRef = studentImports().doc(email);
  const userRef = adminDb.collection("users").doc(token.uid);
  const joined = await adminDb.runTransaction(async (tx) => {
    const [importSnap, userSnap] = await Promise.all([tx.get(importRef), tx.get(userRef)]);
    if (!importSnap.exists || userSnap.exists) return false;
    const { importedAt, importedBy, personalEmail, ...details } =
      importSnap.data() as ImportedStudent;
    // Someone may have taken the personal email since the import. That must not
    // keep this student out; they can add another one in My Profile.
    const emailRef = personalEmail ? personalEmailRef(personalEmail) : null;
    const keepEmail = emailRef !== null && !(await tx.get(emailRef)).exists;

    tx.set(userRef, {
      ...details,
      uid: token.uid,
      email,
      roles: ["student"],
      signatureUrl: null,
      fcmTokens: [],
      active: true,
      createdAt: new Date().toISOString(),
      approvedBy: importedBy,
      approvedAt: importedAt,
      ...(keepEmail ? { personalEmail } : {}),
    } satisfies UserProfile);
    if (keepEmail) tx.set(emailRef, { uid: token.uid });
    tx.delete(importRef);
    return true;
  });
  if (joined) {
    // Only the Firestore rules use this claim, so a failure must not stop them.
    await adminAuth
      .setCustomUserClaims(token.uid, { roles: ["student"] })
      .catch((err) => console.error("Could not set the student claim", err));
  }
  return joined;
}
