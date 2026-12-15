// One-time production migration: converts every `users/{uid}` doc from the
// old singular `role: string` field to the new `roles: string[]` array
// (multi-role support — e.g. a faculty member who is both tutor and
// deputy_warden). Purely additive: the old `role` field is left in place,
// nothing is deleted. Also refreshes each user's custom claim to
// `{ roles: [role] }` (defense-in-depth for Firestore rules; the app's
// actual authorization reads the Firestore doc directly, not the claim).
//
// Idempotent — skips any doc that already has a `roles` array, so it's safe
// to re-run.
//
// MUST run against production before deploying code that reads `.roles`,
// or every existing real account loses access until migrated.
//
// Run from the `web/` directory:
//   node --env-file=.env.local scripts/migrate-roles.mjs

import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function initAdmin() {
  if (getApps().length) return getApps()[0];
  const key = process.env.FIREBASE_ADMIN_SA_KEY;
  if (!key) {
    console.error(
      "FIREBASE_ADMIN_SA_KEY is not set (or still the placeholder).\n" +
        "Fill in web/.env.local with your real Firebase service account key first."
    );
    process.exit(1);
  }
  return initializeApp({ credential: cert(JSON.parse(key)) });
}

async function main() {
  const app = initAdmin();
  const auth = getAuth(app);
  const db = getFirestore(app, "default");

  const snap = await db.collection("users").get();
  console.log(`Found ${snap.size} user document(s).\n`);

  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const doc of snap.docs) {
    const data = doc.data();
    if (Array.isArray(data.roles) && data.roles.length > 0) {
      skipped += 1;
      continue;
    }
    if (!data.role) {
      console.warn(`Skipping ${doc.id} — no "role" or "roles" field found.`);
      skipped += 1;
      continue;
    }

    const roles = [data.role];
    try {
      // Claims first, Firestore write last: the idempotency check above
      // only looks at the Firestore `roles` field, so if this fails
      // partway through, the Firestore write must be the one that didn't
      // happen yet — otherwise a claims failure after a successful
      // Firestore write would get silently skipped (mistaken for "already
      // migrated") on every future re-run, never retried.
      await auth.setCustomUserClaims(doc.id, { roles });
      await doc.ref.update({ roles });
      console.log(`Migrated ${doc.id} (${data.email ?? data.name ?? "?"}) -> roles: ${JSON.stringify(roles)}`);
      migrated += 1;
    } catch (err) {
      console.error(`Failed to migrate ${doc.id}:`, err);
      failed += 1;
    }
  }

  console.log(`\nDone. Migrated: ${migrated}, already migrated: ${skipped}, failed: ${failed}.`);
  if (failed > 0) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
