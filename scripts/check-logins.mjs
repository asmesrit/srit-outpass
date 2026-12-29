// Tries every test account on the app that is running on this PC, and checks
// that the guides list them all. Start the app first, then run
// `npm run check:logins` in a second window. It changes nothing.
// `npm run testers:check` does the same on the live site.

import { readFileSync } from "node:fs";
import { DEPARTMENTS, FIRST_YEAR_HOD_UID, PASSWORD, STAFF, STUDENTS } from "./test-accounts.mjs";
import { testerPassword } from "./tester-password.mjs";

const LIVE = process.argv.includes("--live");
const APP = LIVE
  ? "https://outpass.asmesrit.com"
  : `http://localhost:${process.env.PORT ?? "3000"}`;
const AUTH = LIVE
  ? "https://identitytoolkit.googleapis.com"
  : `http://127.0.0.1:${process.env.AUTH_PORT ?? "9099"}/identitytoolkit.googleapis.com`;
const API_KEY = LIVE ? process.env.NEXT_PUBLIC_FIREBASE_API_KEY : "local";
const password = LIVE ? testerPassword() : PASSWORD;

// The first page of each role, and the page with its work.
const PAGES = {
  admin: ["/staff/scan", "/admin/users"],
  head_warden: ["/staff/scan", "/warden/dashboard"],
  chief_warden: ["/staff/scan", "/warden/dashboard"],
  deputy_warden: ["/staff/scan", "/warden/dashboard"],
  tutor: ["/staff/scan", "/staff/leaves"],
  academic_coordinator: ["/staff/scan", "/staff/leaves"],
  hod: ["/staff/scan", "/staff/leaves"],
  security: ["/security/scan", "/security/manual"],
  print_shop: ["/staff/scan", "/print-shop/queue"],
  student: ["/student"],
};

const post = (url, body) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Signs in as the login page does. Returns what went wrong, or null. */
async function problemWith({ email, roles, signatureUrl }) {
  const signIn = await post(
    `${AUTH}/v1/accounts:signInWithPassword?key=${API_KEY}`,
    { email, password, returnSecureToken: true }
  );
  const { idToken, error } = await signIn.json();
  if (!idToken) return `can't sign in (${error?.message})`;

  const session = await post(`${APP}/api/auth/session`, { idToken });
  const got = await session.json();
  if (!session.ok) return got.error;
  if (String(got.roles) !== String(roles)) return `has the role ${got.roles}, not ${roles}`;

  const cookie = session.headers.get("set-cookie").split(";")[0];
  // Someone without a signature is sent to draw one first.
  const pages = signatureUrl === null ? ["/account/signature"] : PAGES[roles[0]];
  for (const page of pages) {
    const res = await fetch(APP + page, { headers: { cookie }, redirect: "manual" });
    if (res.status !== 200) return `${page} answered ${res.status}`;
  }
  return null;
}

let failed = 0;
const report = (what, problem) => {
  if (problem) failed++;
  console.log(`${problem ? "FAIL" : "OK  "} ${what}${problem ? `: ${problem}` : ""}`);
};

try {
  await fetch(`${APP}/login`);
  await fetch(AUTH);
} catch {
  console.error(
    LIVE
      ? `Can't reach ${APP}. Check the internet connection.`
      : `The app isn't running at ${APP}. Double-click START-LOCAL-TEST.cmd first.`
  );
  process.exit(1);
}

for (const person of STAFF) {
  report(`${person.label.padEnd(22)} ${person.email}`, await problemWith(person));
}
for (const person of STUDENTS) {
  const label = `Student (${person.className}, ${person.year})`.padEnd(22);
  report(`${label} ${person.registerNumber}`, await problemWith({ ...person, roles: ["student"] }));
}

const uids = new Set(STAFF.map((s) => s.uid));
for (const d of DEPARTMENTS) {
  const missing = [...d.acUids, d.hodUid, FIRST_YEAR_HOD_UID].filter((uid) => !uids.has(uid));
  report(`${d.name} has its ACs and HODs`, missing.length > 0 && `missing ${missing}`);
}

const guide = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
for (const [file, logins] of [
  ["HOW_TO_RUN.md", [...STAFF.map((s) => s.email), ...STUDENTS.map((s) => s.registerNumber)]],
  ["LOCAL_TESTING.md", STAFF.map((s) => s.email)],
]) {
  const text = guide(file);
  const missing = [...logins, PASSWORD].filter((login) => !text.includes(`\`${login}\``));
  // Also the other way round: logins in the guide that no longer exist.
  const known = new Set([...STAFF, ...STUDENTS].map((p) => p.email));
  const old = [...new Set(text.match(/[a-z0-9.]+@outpass\.test/g) ?? [])].filter((e) => !known.has(e));
  report(`${file} lists every login`, missing.length > 0 && `missing ${missing.join(", ")}`);
  report(`${file} has no old logins`, old.length > 0 && old.join(", "));
}

console.log(failed ? `\n${failed} failed.` : "\nEvery test login works.");
process.exitCode = failed ? 1 : 0;
