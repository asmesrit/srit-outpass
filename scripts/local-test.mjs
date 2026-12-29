// Runs the app on this PC with made-up data. Start it with `npm run local`,
// which first starts Firebase's emulators (a local copy of Auth and Firestore)
// and then this script. See LOCAL_TESTING.md.
//
// Nothing here can touch the live Firebase project: the emulator addresses are
// checked first, and the live key in .env.local is blanked out for this run.

import { spawn } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { addSampleData } from "./sample-data.mjs";
import { PASSWORD, STAFF } from "./test-accounts.mjs";

const PROJECT_ID = "demo-srit-outpass";
const PORT = process.env.PORT ?? "3000";

const isLocal = (host) => /^(127\.0\.0\.1|localhost):\d+$/.test(host ?? "");
if (
  !isLocal(process.env.FIREBASE_AUTH_EMULATOR_HOST) ||
  !isLocal(process.env.FIRESTORE_EMULATOR_HOST)
) {
  console.error('Start this with "npm run local". It only runs against the local emulators.');
  process.exit(1);
}

const app = initializeApp({ projectId: PROJECT_ID });
const auth = getAuth(app);
const db = getFirestore(app, "default");

await db.collection("config").doc("appSettings").set({
  currentPhase: 1,
  slotDurationMinutes: 15,
  whatsappVerificationEnabled: false,
});
await addSampleData({ auth, db, password: PASSWORD });
console.log(`
------------------------------------------------------------
  Test data is ready. Password for every account: ${PASSWORD}

${STAFF.map((s) => `  ${s.label.padEnd(24)}${s.email}`).join("\n")}
  Students                TEST001, TEST002, TEST003
    CSE, year 2           TEST101 to TEST110
    IT, year 3            TEST201 to TEST210
    MECH, year 2          TEST301 to TEST305
    MECH, year 1          TEST306 to TEST310

  Open http://localhost:${PORT} when it says "Ready".
  Press Ctrl+C here to stop. The next start begins fresh.
------------------------------------------------------------
`);

// Real environment variables win over .env.local, so these replace the live
// settings for this run only.
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "--hostname", "localhost", "--port", PORT],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FIREBASE_ADMIN_SA_KEY: "",
      QR_SIGNING_SECRET: "local-testing-only",
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_AUTH_EMULATOR_URL: `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`,
      NEXT_PUBLIC_FIREBASE_API_KEY: "local-testing",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: `${PROJECT_ID}.firebaseapp.com`,
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJECT_ID,
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "",
      NEXT_PUBLIC_FIREBASE_APP_ID: "local-testing",
    },
  }
);
server.on("exit", (code) => process.exit(code ?? 0));
