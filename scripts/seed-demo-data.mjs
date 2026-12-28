// One-time seed script for manual testing. Creates one demo account per role
// (plus one multi-role tutor+deputy_warden account and a print_shop
// account), a demo hostel, and the warden-year assignment matrix described
// by the college ("1st year -> Wardens A & B, 2nd year -> Wardens B & C").
//
// Requires a REAL Firebase project with Auth + Firestore enabled, and a real
// FIREBASE_ADMIN_SA_KEY in web/.env.local (the placeholder value shipped by
// default will not work — this script will refuse to run against it).
//
// Run from the `web/` directory:
//   node --env-file=.env.local scripts/seed-demo-data.mjs
// or:
//   npm run seed:demo

import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const DEMO_PASSWORD = "Demo@1234";

function initAdmin() {
  if (getApps().length) return getApps()[0];
  const key = process.env.FIREBASE_ADMIN_SA_KEY;
  if (!key) {
    console.error(
      "FIREBASE_ADMIN_SA_KEY is not set (or still the placeholder).\n" +
        "Fill in web/.env.local with your real Firebase service account key first — " +
        "see .env.local.example for where to get it."
    );
    process.exit(1);
  }
  return initializeApp({ credential: cert(JSON.parse(key)) });
}

async function ensureUser(auth, email, displayName) {
  try {
    return await auth.getUserByEmail(email);
  } catch {
    return auth.createUser({ email, password: DEMO_PASSWORD, displayName });
  }
}

async function setClaimAndProfile(auth, db, uid, roles, profile) {
  await auth.setCustomUserClaims(uid, { roles });
  const ref = db.collection("users").doc(uid);
  const existing = await ref.get();
  // Firestore's `merge: true` still REPLACES any field explicitly present
  // in the payload (only omitted fields are left alone) — so hardcoding
  // signatureUrl/fcmTokens/createdAt on every call would wipe out a
  // signature someone actually drew, their registered push tokens, and
  // their real creation date every time this script is re-run (e.g. to add
  // a new tutorAssignments doc). Only set those "first-time" defaults when
  // the doc doesn't exist yet.
  await ref.set(
    {
      uid,
      roles,
      active: true,
      ...(existing.exists
        ? {}
        : { signatureUrl: null, fcmTokens: [], createdAt: new Date().toISOString() }),
      ...profile,
    },
    { merge: true }
  );
}

async function assign(db, hostelId, wardenUid, year, level) {
  const id = `${hostelId}_${year}_${level}_${wardenUid}`;
  await db.collection("wardenAssignments").doc(id).set({ hostelId, year, wardenUid, level }, { merge: true });
}

async function assignTutor(db, tutorUid, className, year) {
  const id = `${className}_${year}_${tutorUid}`.replace(/\s+/g, "-");
  await db.collection("tutorAssignments").doc(id).set({ tutorUid, className, year }, { merge: true });
}

async function main() {
  const app = initAdmin();
  const auth = getAuth(app);
  // This project's Firestore database was provisioned with the database ID
  // "default" (Google's current naming for newly created projects), not the
  // legacy "(default)" that getFirestore() assumes when no ID is given —
  // must match src/lib/firebase/admin.ts and client.ts.
  const db = getFirestore(app, "default");

  console.log("Seeding demo data...\n");

  const hostelRef = db.collection("hostels").doc("hostel-block-1");
  await hostelRef.set({ name: "Hostel Block 1", type: "boys" }, { merge: true });
  const hostelId = hostelRef.id;

  const admin = await ensureUser(auth, "admin@outpass.asmesrit.com", "Demo Admin");
  await setClaimAndProfile(auth, db, admin.uid, ["admin"], {
    name: "Demo Admin",
    email: admin.email,
    phone: "9000000001",
  });

  const tutor = await ensureUser(auth, "tutor.t1@outpass.asmesrit.com", "Tutor T1");
  await setClaimAndProfile(auth, db, tutor.uid, ["tutor"], {
    name: "Tutor T1",
    email: tutor.email,
    phone: "9000000002",
  });

  const security = await ensureUser(auth, "security.s1@outpass.asmesrit.com", "Security S1");
  await setClaimAndProfile(auth, db, security.uid, ["security"], {
    name: "Security S1",
    email: security.email,
    phone: "9000000003",
    hostelIds: [hostelId],
  });

  const wardenA = await ensureUser(auth, "warden.a@outpass.asmesrit.com", "Warden A");
  await setClaimAndProfile(auth, db, wardenA.uid, ["deputy_warden"], {
    name: "Warden A",
    email: wardenA.email,
    phone: "9000000004",
    hostelIds: [hostelId],
  });

  const wardenB = await ensureUser(auth, "warden.b@outpass.asmesrit.com", "Warden B");
  await setClaimAndProfile(auth, db, wardenB.uid, ["deputy_warden"], {
    name: "Warden B",
    email: wardenB.email,
    phone: "9000000005",
    hostelIds: [hostelId],
  });

  const wardenC = await ensureUser(auth, "warden.c@outpass.asmesrit.com", "Warden C");
  await setClaimAndProfile(auth, db, wardenC.uid, ["deputy_warden"], {
    name: "Warden C",
    email: wardenC.email,
    phone: "9000000006",
    hostelIds: [hostelId],
  });

  // The Associate Warden: this role's id is still "chief_warden" (see UserRole in types.ts).
  const chiefWarden = await ensureUser(auth, "chiefwarden@outpass.asmesrit.com", "Associate Warden");
  await setClaimAndProfile(auth, db, chiefWarden.uid, ["chief_warden"], {
    name: "Associate Warden",
    email: chiefWarden.email,
    phone: "9000000007",
    hostelIds: [hostelId],
  });

  // A faculty member holding two roles at once — tutor of one class AND a
  // deputy warden — the real-world case multi-role support exists for.
  const tutorWarden = await ensureUser(
    auth,
    "tutorwarden.d@outpass.asmesrit.com",
    "Tutor-Warden D"
  );
  await setClaimAndProfile(auth, db, tutorWarden.uid, ["tutor", "deputy_warden"], {
    name: "Tutor-Warden D",
    email: tutorWarden.email,
    phone: "9000000010",
    hostelIds: [hostelId],
  });

  const printShop = await ensureUser(auth, "printshop@outpass.asmesrit.com", "Print Shop");
  await setClaimAndProfile(auth, db, printShop.uid, ["print_shop"], {
    name: "Print Shop",
    email: printShop.email,
    phone: "9000000011",
  });

  // 1st year -> Wardens A & B ; 2nd year -> Wardens B & C ; the Associate Warden covers every year.
  await assign(db, hostelId, wardenA.uid, "1", "deputy_warden");
  await assign(db, hostelId, wardenB.uid, "1", "deputy_warden");
  await assign(db, hostelId, wardenB.uid, "2", "deputy_warden");
  await assign(db, hostelId, wardenC.uid, "2", "deputy_warden");
  await assign(db, hostelId, chiefWarden.uid, "all", "chief_warden");
  // Tutor-Warden D covers 3rd year as deputy warden (their class is separate
  // from the demo student's, so their tutor role never overlaps with their
  // own warden approval of the same request).
  await assign(db, hostelId, tutorWarden.uid, "3", "deputy_warden");

  // Tutor-class routing (see src/lib/tutor/routing.ts) — which class each
  // tutor is assigned to, replacing the old (never actually set)
  // `student.tutorId` field as the source of truth.
  await assignTutor(db, tutor.uid, "III CSE A", "1");
  await assignTutor(db, tutorWarden.uid, "III IT A", "3");

  const studentRegisterNumber = "727723CS001";
  const studentEmail = `${studentRegisterNumber.toLowerCase()}@outpass.asmesrit.com`;
  const student = await ensureUser(auth, studentEmail, "Demo Student");
  await setClaimAndProfile(auth, db, student.uid, ["student"], {
    name: "Demo Student",
    email: studentEmail,
    phone: "9000000008",
    registerNumber: studentRegisterNumber,
    className: "III CSE A",
    year: "1",
    hostelId,
    roomNo: "G-12",
    floor: "Ground",
    parentPhone: "9000000099", // fake number — Phase 1 verification is a manual tap, nothing is actually dialed
  });

  // ensureUser only sets the password on first creation; force it every run so the
  // credentials below are always correct even on re-seed.
  const allUsers = [
    admin,
    tutor,
    security,
    wardenA,
    wardenB,
    wardenC,
    chiefWarden,
    tutorWarden,
    printShop,
    student,
  ];
  await Promise.all(allUsers.map((u) => auth.updateUser(u.uid, { password: DEMO_PASSWORD })));

  await db
    .collection("config")
    .doc("appSettings")
    .set({ currentPhase: 1, slotDurationMinutes: 15, whatsappVerificationEnabled: false }, { merge: true });

  console.log("Seed complete. Demo credentials (password is the same for all):\n");
  console.table([
    { role: "admin", loginVia: "Google or email+password", email: admin.email, password: DEMO_PASSWORD },
    { role: "tutor (of the demo student's class)", loginVia: "email+password", email: tutor.email, password: DEMO_PASSWORD },
    { role: "deputy_warden (1st year)", loginVia: "email+password", email: wardenA.email, password: DEMO_PASSWORD },
    { role: "deputy_warden (1st & 2nd year)", loginVia: "email+password", email: wardenB.email, password: DEMO_PASSWORD },
    { role: "deputy_warden (2nd year)", loginVia: "email+password", email: wardenC.email, password: DEMO_PASSWORD },
    { role: "chief_warden (all years)", loginVia: "email+password", email: chiefWarden.email, password: DEMO_PASSWORD },
    { role: "tutor + deputy_warden (3rd year)", loginVia: "email+password", email: tutorWarden.email, password: DEMO_PASSWORD },
    { role: "print_shop", loginVia: "email+password", email: printShop.email, password: DEMO_PASSWORD },
    { role: "security", loginVia: "email+password", email: security.email, password: DEMO_PASSWORD },
    {
      role: "student",
      loginVia: "Register Number + Password",
      email: `Register No: ${studentRegisterNumber}`,
      password: DEMO_PASSWORD,
    },
  ]);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
