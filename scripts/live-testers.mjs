// Test accounts on the LIVE site, for people who test it before the launch.
//
//   npm run testers:add      adds them, or puts them back as they were
//   npm run testers:remove   shows what would be removed
//   npm run testers:remove -- --yes   removes it
//
// Everything it adds has an id that starts with "test-", and removing goes by
// that, so real people and their passes are left alone. The password is random.
// It is kept in TESTER_LOGINS.md, one folder above this project, because the
// GitHub repository is public. Never copy it into this folder.

import { randomInt } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldPath, FieldValue, getFirestore } from "firebase-admin/firestore";
import { addSampleData } from "./sample-data.mjs";
import { LOGINS_FILE, testerPassword } from "./tester-password.mjs";
import { STAFF } from "./test-accounts.mjs";

const PREFIX = "test-";
const AFTER = "test."; // the first text after every one that starts with "test-"

// On the emulators only when this script itself is being tested.
const app = initializeApp(
  process.env.FIRESTORE_EMULATOR_HOST
    ? { projectId: "demo-testers" }
    : { credential: cert(JSON.parse(process.env.FIREBASE_ADMIN_SA_KEY)) }
);
const auth = getAuth(app);
const db = getFirestore(app, "default");

const isTest = (id) => typeof id === "string" && id.startsWith(PREFIX);

function newPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `Srit-${Array.from({ length: 10 }, () => letters[randomInt(letters.length)]).join("")}`;
}

function writeLogins(password) {
  writeFileSync(
    LOGINS_FILE,
    `# Tester logins for the live site

Website: <https://outpass.asmesrit.com>

**Password for every account:** \`${password}\`

Give this only to your testers. Don't upload it to GitHub. The steps to test are in \`web/TESTER_GUIDE.md\`.

| Role | Login |
|---|---|
${STAFF.map((s) => `| ${s.label} | \`${s.email}\` |`).join("\n")}
| Students, CSE year 2 | \`TEST001\`, \`TEST002\`, \`TEST101\` to \`TEST110\` |
| Students, IT year 3 | \`TEST201\` to \`TEST210\` |
| Students, MECH year 2 | \`TEST301\` to \`TEST305\` |
| Students, MECH year 1 | \`TEST003\`, \`TEST306\` to \`TEST310\` |
`
  );
}

async function add() {
  const chosen = (await db.collection("config").doc("academics").get()).data()?.firstYearHodUid;
  if (chosen && !isTest(chosen)) {
    throw new Error("A real first-year HOD is already chosen, so the site is in use. Nothing was added.");
  }
  const password = existsSync(LOGINS_FILE) ? testerPassword() : newPassword();
  writeLogins(password);
  await addSampleData({ auth, db, password, prefix: PREFIX, phoneStart: "90000010" });
  console.log(`Done. The logins are in ${LOGINS_FILE}`);
}

const byId = (collection) =>
  db
    .collection(collection)
    .where(FieldPath.documentId(), ">=", db.collection(collection).doc(PREFIX))
    .where(FieldPath.documentId(), "<", db.collection(collection).doc(AFTER))
    .get();
const byField = (collection, field) =>
  db.collection(collection).where(field, ">=", PREFIX).where(field, "<", AFTER).get();

async function remove(really) {
  // A real student in a test block would lose their wardens.
  const living = (await byField("users", "hostelId")).docs.filter((d) => !isTest(d.id));
  if (living.length > 0) {
    throw new Error(
      `${living.length} real student(s) are in a test block. Move them on the Users page first:\n` +
        living.map((d) => `  ${d.data().registerNumber ?? d.id}`).join("\n")
    );
  }

  const found = await Promise.all([
    byId("users"),
    byId("hostels"),
    byId("departments"),
    byId("wardenAssignments"),
    byId("tutorAssignments"),
    byId("signatures"),
    byField("outpasses", "studentId"),
    byField("wardenAssignments", "wardenUid"),
    byField("wardenAssignments", "hostelId"),
    byField("tutorAssignments", "tutorUid"),
    byField("wardenLeaves", "wardenUid"),
    byField("wardenLeaves", "substituteUid"),
    byField("accessCodes", "createdBy"),
    byField("staffInvites", "createdBy"),
    byField("studentImports", "importedBy"),
    byField("personalEmails", "uid"),
    byField("usernames", "uid"),
  ]);
  const refs = new Map(found.flatMap((snap) => snap.docs).map((d) => [d.ref.path, d.ref]));
  const counts = {};
  for (const ref of refs.values()) counts[ref.parent.id] = (counts[ref.parent.id] ?? 0) + 1;
  console.log(refs.size === 0 ? "Nothing to remove." : "Test records:", counts);

  // Real departments that a tester gave a test AC or HOD.
  for (const d of (await db.collection("departments").get()).docs) {
    if (!isTest(d.id) && [d.data().hodUid, ...(d.data().acUids ?? [])].some(isTest)) {
      console.log(`Choose a real AC and HOD for ${d.data().name} on the Academics page.`);
    }
  }

  if (!really) {
    if (refs.size > 0) console.log("Nothing was removed. To remove it: npm run testers:remove -- --yes");
    return;
  }

  // Sign-ins first, so that nobody can add something while it is being removed.
  const logins = [];
  for (let page; ; ) {
    const list = await auth.listUsers(1000, page);
    logins.push(...list.users.map((u) => u.uid).filter(isTest));
    if (!(page = list.pageToken)) break;
  }
  for (let i = 0; i < logins.length; i += 1000) await auth.deleteUsers(logins.slice(i, i + 1000));

  const academics = db.collection("config").doc("academics");
  if (isTest((await academics.get()).data()?.firstYearHodUid)) {
    await academics.update({ firstYearHodUid: FieldValue.delete() });
  }
  // recursiveDelete also removes each person's notifications.
  for (const ref of refs.values()) await db.recursiveDelete(ref);
  console.log(`Removed ${logins.length} logins and ${refs.size} records.`);
}

const [action, flag] = process.argv.slice(2);
if (action === "add") await add();
else if (action === "remove") await remove(flag === "--yes");
else console.error("Use: npm run testers:add, or npm run testers:remove");
