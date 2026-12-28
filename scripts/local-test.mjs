// Runs the app on this PC with made-up data. Start it with `npm run local`,
// which first starts Firebase's emulators (a local copy of Auth and Firestore)
// and then this script. See LOCAL_TESTING.md.
//
// Nothing here can touch the live Firebase project: the emulator addresses are
// checked first, and the live key in .env.local is blanked out for this run.

import { spawn } from "node:child_process";
import { crc32, deflateSync } from "node:zlib";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const PROJECT_ID = "demo-srit-outpass";
const PASSWORD = "Outpass-Local-26";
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

/** A small wavy line as a PNG, standing in for a drawn signature. */
function sampleSignature(seed) {
  const width = 240;
  const height = 80;
  const rows = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  for (let x = 20; x < width - 20; x += 0.2) {
    const y = height / 2 + Math.sin(x / (6 + seed)) * 18 + Math.cos(x / (17 - seed)) * 8;
    for (let d = 0; d < 3; d++) rows[(Math.round(y) + d) * (width + 1) + 1 + Math.round(x)] = 20;
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit greyscale
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

let people = 0;
async function addPerson(uid, email, roles, name, extra = {}) {
  people++;
  await auth.createUser({ uid, email, password: PASSWORD, displayName: name });
  await auth.setCustomUserClaims(uid, { roles });
  await db
    .collection("users")
    .doc(uid)
    .set({
      uid,
      email,
      roles,
      name,
      phone: `90000000${String(people).padStart(2, "0")}`,
      active: true,
      signatureUrl: sampleSignature(people % 6),
      fcmTokens: [],
      createdAt: new Date().toISOString(),
      ...extra,
    });
}

const addStudent = (registerNumber, name, place) =>
  addPerson(
    `student-${registerNumber}`,
    `${registerNumber.toLowerCase()}@outpass.test`,
    ["student"],
    name,
    { registerNumber, parentPhone: "9000000099", ...place }
  );

// Ten students for each deputy warden, five on each of two floors. Their
// classes are ones the test tutor looks after.
const STUDENT_GROUPS = [
  { first: 101, hostelId: "boys-a", floors: ["Ground", "1"], className: "CSE A", year: "2" },
  { first: 201, hostelId: "boys-a", floors: ["2", "3"], className: "CSE A", year: "2" },
  { first: 301, hostelId: "girls-a", floors: ["Ground", "1"], className: "ECE A", year: "1" },
];

async function addStudentGroups() {
  for (const { first, hostelId, floors, className, year } of STUDENT_GROUPS) {
    await Promise.all(
      Array.from({ length: 10 }, (_, i) => {
        const floor = floors[i < 5 ? 0 : 1];
        const room = String((i % 5) + 1).padStart(2, "0");
        return addStudent(`TEST${first + i}`, `Test Student ${first + i}`, {
          className,
          year,
          hostelId,
          floor,
          roomNo: floor === "Ground" ? `G-${room}` : `${floor}${room}`,
        });
      })
    );
  }
}

async function addSampleData() {
  const add = (collection, id, data) => db.collection(collection).doc(id).set(data);

  await Promise.all([
    add("hostels", "boys-a", {
      name: "Boys Block A",
      type: "boys",
      floors: ["Ground", "1", "2", "3"],
    }),
    add("hostels", "girls-a", { name: "Girls Block A", type: "girls", floors: ["Ground", "1"] }),
    add("departments", "cse", { name: "CSE", classes: ["CSE A", "CSE B"] }),
    add("departments", "ece", { name: "ECE", classes: ["ECE A"] }),
    add("config", "appSettings", {
      currentPhase: 1,
      slotDurationMinutes: 15,
      whatsappVerificationEnabled: false,
    }),
  ]);

  await addPerson("admin", "admin@outpass.test", ["admin"], "Test Admin");
  await addPerson("chief", "chiefwarden@outpass.test", ["chief_warden"], "Test Chief Warden");
  await addPerson("deputy1", "deputy1@outpass.test", ["deputy_warden"], "Test Deputy One");
  await addPerson("deputy2", "deputy2@outpass.test", ["deputy_warden"], "Test Deputy Two");
  await addPerson("deputy3", "deputy3@outpass.test", ["deputy_warden"], "Test Deputy Three");
  await addPerson("tutor", "tutor@outpass.test", ["tutor"], "Test Tutor");
  await addPerson("security", "security@outpass.test", ["security"], "Test Security");
  await addPerson("printshop", "printshop@outpass.test", ["print_shop"], "Test Print Shop");
  await addStudent("TEST001", "Test Student One", {
    className: "CSE A",
    year: "2",
    hostelId: "boys-a",
    floor: "Ground",
    roomNo: "G-12",
  });
  await addStudent("TEST002", "Test Student Two", {
    className: "CSE A",
    year: "2",
    hostelId: "boys-a",
    floor: "2",
    roomNo: "204",
  });
  await addStudent("TEST003", "Test Student Three", {
    className: "ECE A",
    year: "1",
    hostelId: "girls-a",
    floor: "1",
    roomNo: "108",
    signatureUrl: null,
  });
  await addStudentGroups();

  const warden = (id, wardenUid, hostelId, level, floors) =>
    add("wardenAssignments", id, {
      wardenUid,
      hostelId,
      level,
      year: "all",
      ...(floors ? { floors } : {}),
    });
  await Promise.all([
    warden("w1", "chief", "boys-a", "chief_warden"),
    warden("w2", "chief", "girls-a", "chief_warden"),
    warden("w3", "deputy1", "boys-a", "deputy_warden", ["Ground", "1"]),
    warden("w4", "deputy2", "boys-a", "deputy_warden", ["2", "3"]),
    warden("w5", "deputy3", "girls-a", "deputy_warden"),
    add("tutorAssignments", "t1", { tutorUid: "tutor", className: "CSE A", year: "2" }),
    add("tutorAssignments", "t2", { tutorUid: "tutor", className: "ECE A", year: "1" }),
  ]);
}

await addSampleData();
console.log(`
------------------------------------------------------------
  Test data is ready. Password for every account: ${PASSWORD}

  Admin                   admin@outpass.test
  Chief Warden            chiefwarden@outpass.test
  Deputy Warden (G, 1)    deputy1@outpass.test
  Deputy Warden (2, 3)    deputy2@outpass.test
  Deputy Warden (Girls)   deputy3@outpass.test
  Tutor                   tutor@outpass.test
  Security                security@outpass.test
  Print Shop              printshop@outpass.test
  Students                TEST001, TEST002, TEST003
    of Deputy Warden 1    TEST101 to TEST110
    of Deputy Warden 2    TEST201 to TEST210
    of Deputy Warden 3    TEST301 to TEST310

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
