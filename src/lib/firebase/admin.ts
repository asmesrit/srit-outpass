import "server-only";

import { type App, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// Server-only Firebase Admin SDK bootstrap. Importing this from a client
// component will fail the build (enforced by the `server-only` package) —
// use `src/lib/firebase/client.ts` on the client instead.
//
// FIREBASE_ADMIN_SA_KEY must be the full service account JSON, minified to a
// single line, e.g. FIREBASE_ADMIN_SA_KEY='{"type":"service_account",...}'.
// Both the JSON.parse and the cert() call are guarded so that `npm run
// build` doesn't crash in environments (CI, initial scaffolding) where the
// env var isn't set yet — firebase-admin's cert() throws synchronously if
// handed an incomplete object. Without a real key, the admin app
// initializes with no credentials and simply can't authenticate until one
// is provided at runtime.
//
// `npm run local` (see LOCAL_TESTING.md) sets the emulator addresses, which
// firebase-admin follows by itself; the emulators need a project id, not a key.
const serviceAccount = process.env.FIREBASE_ADMIN_SA_KEY
  ? JSON.parse(process.env.FIREBASE_ADMIN_SA_KEY)
  : null;
const usesEmulators = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);

const app: App =
  getApps().length > 0
    ? getApps()[0]!
    : initializeApp(
        usesEmulators
          ? { projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID }
          : serviceAccount
            ? { credential: cert(serviceAccount) }
            : {}
      );

export const adminAuth = getAuth(app);
// This project's Firestore database was provisioned with the database ID
// "default" (Google's current naming for newly created projects), not the
// legacy "(default)" that getFirestore(app) assumes when no ID is given —
// omitting this second argument causes every read/write to fail with
// NOT_FOUND. Must match src/lib/firebase/client.ts.
export const adminDb = getFirestore(app, "default");
// No adminStorage export: Firebase Storage now requires the Blaze plan even
// for its free-tier quota, which this project avoids (see saveSignature.ts —
// e-signatures are stored as base64 data URLs directly in Firestore instead).
