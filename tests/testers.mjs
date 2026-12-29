// Checks that live-testers.mjs removes the test accounts and nothing else.
// Run it inside the test copy ("iso"), with the copy running. It uses its own project there.
import { spawnSync } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9299";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8288";
const app = initializeApp({ projectId: "demo-testers" });
const db = getFirestore(app, "default"), auth = getAuth(app);
const run = (...args) => { const r = spawnSync(process.execPath, ["scripts/live-testers.mjs", ...args], { encoding: "utf8" }); return r.stdout + r.stderr; };
let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : `  [${String(info).slice(0, 500)}]`}`); };
const set = (path, data) => db.doc(path).set(data);
const has = async (path) => (await db.doc(path).get()).exists;

await fetch("http://127.0.0.1:8288/emulator/v1/projects/demo-testers/databases/default/documents", { method: "DELETE" });
await fetch("http://127.0.0.1:9299/emulator/v1/projects/demo-testers/accounts", { method: "DELETE" });

// Real people, and ids close to the test ones on both sides.
const REAL = ["users/real1", "users/testReal", "users/tesz", "users/real1/notifications/n1", "hostels/block1", "departments/cse", "wardenAssignments/a1", "tutorAssignments/a1", "outpasses/p1", "signatures/real1_a", "accessCodes/AAA", "personalEmails/a@gmail.com", "usernames/real", "wardenLeaves/l1", "studentImports/r1", "staffInvites/x@y.z"];
await auth.createUser({ uid: "real1", email: "real@sritcbe.ac.in" });
for (const p of REAL) await set(p, { uid: "real1", studentId: "real1", wardenUid: "real1", tutorUid: "real1", substituteUid: "real1", createdBy: "real1", importedBy: "real1", hostelId: "block1", name: "Real" });

let out = run("add"); check("added", out.includes("Done."), out);
check("18 staff and 33 students", (await auth.listUsers()).users.length === 52);
out = run("add"); check("adding again puts them back", out.includes("Done.") && (await auth.listUsers()).users.length === 52, out);

// What testers leave behind.
const MADE = ["outpasses/x1", "users/test-deputy1/notifications/n1", "signatures/test-deputy1_ab", "wardenLeaves/x1", "accessCodes/XXX", "personalEmails/t@gmail.com", "usernames/tester", "studentImports/x1", "staffInvites/t@y.z", "wardenAssignments/x1", "tutorAssignments/x1"];
for (const p of MADE) await set(p, { uid: "test-student-TEST101", studentId: "test-student-TEST101", wardenUid: "test-deputy1", tutorUid: "test-tutor", substituteUid: "real1", createdBy: "test-admin", importedBy: "test-admin", hostelId: "block1" });

out = run("remove"); check("without --yes it only shows", out.includes("Nothing was removed") && (await has("users/test-admin")), out);
await db.doc("users/tesz").update({ hostelId: "test-boys-a", registerNumber: "R9" });
out = run("remove", "--yes"); check("stops for a real student in a test block", out.includes("R9") && (await has("users/test-admin")) && (await has("hostels/test-boys-a")), out.slice(-500));
await db.doc("users/tesz").update({ hostelId: "block1" });
out = run("remove", "--yes"); check("removed", out.includes("Removed 51 logins"), out);

for (const p of REAL) check(`kept ${p}`, await has(p));
for (const p of MADE) check(`removed ${p}`, !(await has(p)));
check("only the real sign-in is left", (await auth.listUsers()).users.map((u) => u.uid).join() === "real1");
const left = []; for (const c of await db.listCollections()) for (const d of await c.listDocuments()) if (d.id.startsWith("test-")) left.push(d.path);
check("nothing starting with test- is left", left.length === 0, left);
check("first-year HOD is cleared", !(await db.doc("config/academics").get()).data()?.firstYearHodUid);
await set("config/academics", { firstYearHodUid: "real1" });
out = run("add"); check("won't add once the real first-year HOD is set", out.includes("Nothing was added") && !(await has("users/test-admin")), out.slice(-400));
console.log(bad ? `${bad} failed` : "All passed"); process.exitCode = bad ? 1 : 0;
