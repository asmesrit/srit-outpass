import { type FirebaseApp, deleteApp, getApps, initializeApp } from "firebase/app";
import {
  type Auth,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
} from "firebase/auth";
import { type Firestore, getFirestore } from "firebase/firestore";
import { type FirebaseStorage, getStorage } from "firebase/storage";

// Client-side Firebase SDK bootstrap. Safe to import from client components.
// Do NOT import this from server-only code paths — use
// `src/lib/firebase/admin.ts` there instead.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const app: FirebaseApp =
  getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
// Set only by `npm run local` (see LOCAL_TESTING.md).
const authEmulatorUrl = process.env.NEXT_PUBLIC_AUTH_EMULATOR_URL;
if (authEmulatorUrl && !auth.emulatorConfig) {
  connectAuthEmulator(auth, authEmulatorUrl, { disableWarnings: true });
}

/** Runs `work` with a separate sign-in that leaves the current user signed in. */
export async function withSeparateAuth<T>(work: (auth: Auth) => Promise<T>): Promise<T> {
  const separateApp = initializeApp(firebaseConfig, `separate-${Date.now()}`);
  try {
    const separateAuth = initializeAuth(separateApp, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    if (authEmulatorUrl) {
      connectAuthEmulator(separateAuth, authEmulatorUrl, { disableWarnings: true });
    }
    return await work(separateAuth);
  } finally {
    await deleteApp(separateApp);
  }
}

// This project's Firestore database was provisioned with the database ID
// "default" (Google's current naming for newly created projects), not the
// legacy "(default)" that getFirestore(app) assumes when no ID is given —
// omitting this second argument causes every read/write to fail with
// NOT_FOUND. Must match src/lib/firebase/admin.ts.
export const db: Firestore = getFirestore(app, "default");
export const storage: FirebaseStorage = getStorage(app);

/**
 * Lazily loads `firebase/messaging` and returns a Messaging instance, or
 * null if the current environment doesn't support FCM (e.g. SSR, unsupported
 * browsers). `firebase/messaging` must never be imported at module
 * top-level because it breaks server-side rendering.
 */
export async function getMessagingIfSupported() {
  if (typeof window === "undefined") return null;

  const { isSupported, getMessaging } = await import("firebase/messaging");

  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  return getMessaging(app);
}
