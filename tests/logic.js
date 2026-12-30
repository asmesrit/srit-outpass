// Runs the real outpass server code against an in-memory Firestore stand-in.
const Module = require("module"), fs = require("fs"), path = require("path"), assert = require("assert");
const WEB = path.resolve(process.argv[2] || path.join(__dirname, "..")), SRC = path.join(WEB, "src");
const wreq = Module.createRequire(path.join(WEB, "package.json"));
const ts = wreq("typescript");

// ---- in-memory Firestore
let strict = false, store = {}, auto = 0, reads = 0;
const DELETE = Symbol("delete"), ARR = Symbol("arr");
const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
function apply(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split("."); let o = target;
    while (parts.length > 1) o = o[parts.shift()] ??= {};
    if (v?.[ARR]) o[parts[0]] = v[ARR](o[parts[0]]); else if (v === DELETE) delete o[parts[0]]; else o[parts[0]] = v;
  }
}
const clone = (x) => structuredClone(x);
const snapOf = (ref) => ({ id: ref.id, ref, exists: ref.path in store, get: (f) => getPath(store[ref.path], f), data: () => (ref.path in store ? clone(store[ref.path]) : undefined) });
const docRef = (p) => ({
  path: p, id: p.split("/").pop(),
  get: async () => { reads++; if (p === "config/wardenLinks" && !strict) store[p] = { version: JSON.stringify(Object.entries(store).filter(([k]) => /^warden(Assignments|Leaves)\//.test(k))) }; return snapOf(docRef(p)); },
  set: async (d, m) => { store[p] = m?.merge ? { ...(store[p] ?? {}), ...clone(d) } : clone(d); },
  create: async (d) => { if (p in store) throw new Error("exists"); store[p] = clone(d); },
  update: async (d) => { if (!(p in store)) throw new Error("NOT_FOUND " + p); apply(store[p], d); },
  delete: async () => { delete store[p]; },
  collection: (n) => query(`${p}/${n}`),
});
const project = (d, fields) => { if (!fields) return d; const o = {}; for (const f of fields) { const v = getPath(d, f); if (v === undefined) continue; const ps = f.split("."); let c = o; while (ps.length > 1) c = c[ps.shift()] ??= {}; c[ps[0]] = v; } return o; };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function query(col, filters = [], order = null, lim = Infinity, x0 = {}) {
  const next = (f = filters, o = order, l = lim, x = x0) => query(col, f, o, l, x);
  const group = x0.group, inCol = (k) => group ? k.split("/").at(-2) === col : k.startsWith(col + "/") && !k.slice(col.length + 1).includes("/");
  const run = () => {
    let rows = Object.keys(store).filter(inCol).map(docRef).map(snapOf)
      .filter((s) => filters.every(([f, op, v]) => { const x = getPath(s.data(), f); return op === "==" ? x === v : op === "in" ? v.includes(x) : op === "array-contains" ? x?.includes(v) : op === "array-contains-any" ? v.some((y) => x?.includes(y)) : op === "not-in" ? x !== undefined && !v.includes(x) : op === ">=" ? x >= v : op === "<=" ? x <= v : op === "<" ? x < v : assert.fail(op); }));
    if (order) rows = rows.filter((s) => getPath(s.data(), order[0]) !== undefined);
    if (order) rows.sort((a, b) => String(getPath(a.data(), order[0])).localeCompare(String(getPath(b.data(), order[0]))) * (order[1] === "desc" ? -1 : 1));
    const val = (v) => (v && typeof v === "object" ? getPath(v.data(), order[0]) : v), dir = order?.[1] === "desc" ? -1 : 1, key = (s) => getPath(s.data(), order[0]);
    if (x0.startAt !== undefined) rows = rows.filter((s) => cmp(key(s), val(x0.startAt)) * dir >= 0);
    if (x0.startAfter !== undefined) rows = rows.filter((s) => cmp(key(s), val(x0.startAfter)) * dir > 0);
    if (x0.endAt !== undefined) rows = rows.filter((s) => cmp(key(s), val(x0.endAt)) * dir <= 0);
    return rows.slice(0, lim).map((s) => ({ ...s, data: () => project(s.data(), x0.fields) }));
  };
  return {
    doc: (id) => docRef(`${col}/${id ?? "auto" + ++auto}`),
    add: async (d) => { const r = docRef(`${col}/auto${++auto}`); await r.set(d); return r; },
    where: (f, op, v) => next([...filters, [f, op, v]]),
    orderBy: (f, d = "asc") => next(filters, [f, d]),
    limit: (n) => next(filters, order, n), select: (...f) => next(filters, order, lim, { ...x0, fields: f }),
    startAt: (v) => next(filters, order, lim, { ...x0, startAt: v }), startAfter: (v) => next(filters, order, lim, { ...x0, startAfter: v }), endAt: (v) => next(filters, order, lim, { ...x0, endAt: v }),
    get: async () => { const docs = run(); reads += Math.max(1, docs.length); return { docs, empty: !docs.length, size: docs.length, forEach: (f) => docs.forEach(f) }; },
    aggregate: (spec) => ({ get: async () => { reads++; const rows = run(), out = {}; for (const [k, s] of Object.entries(spec)) out[k] = s === "count" ? rows.length : rows.reduce((n, x) => n + (getPath(x.data(), s) ?? 0), 0); return { data: () => out }; } }),
    count: () => ({ get: async () => { reads++; return { data: () => ({ count: run().length }) }; } }),
  };
}
const adminDb = {
  collection: (n) => query(n), collectionGroup: (n) => query(n, [], null, Infinity, { group: true }),
  getAll: async (...refs) => Promise.all(refs.filter((r) => r.get).map((r) => r.get())),
  batch: () => { const ops = []; return { set: (r, d) => ops.push(() => r.set(d)), create: (r, d) => ops.push(() => r.create(d)), update: (r, d) => ops.push(() => r.update(d)), delete: (r) => ops.push(() => r.delete()), commit: async () => { for (const o of ops) await o(); } }; },
  runTransaction: async (fn) => fn({ get: (r) => r.get(), getAll: (...rs) => Promise.all(rs.map((r) => r.get())), update: (r, d) => apply(store[r.path], d), set: (r, d, m) => { store[r.path] = m?.merge ? { ...(store[r.path] ?? {}), ...clone(d) } : clone(d); }, delete: (r) => { delete store[r.path]; } }),
};
let session = null, jar = {}, verified = true; const authState = {}, claims = {}, deleted = [];
const adminAuth = {
  verifySessionCookie: async (c) => ({ uid: c, email: `${c}@sritcbe.ac.in`, email_verified: verified }),
  verifyIdToken: async (t) => { if (t === "bad") throw new Error("bad"); return { uid: t, name: "G " + t, email: `${t}@sritcbe.ac.in`, email_verified: verified, firebase: { sign_in_provider: "google.com" }, ...(t.startsWith("{") ? JSON.parse(t) : {}) }; }, deleteUser: async (u) => { deleted.push(u); }, createCustomToken: async (u) => "custom:" + u,
  createSessionCookie: async () => "cookie",
  updateUser: async (uid, d) => { authState[uid] = d; }, setCustomUserClaims: async (u, c) => { claims[u] = c; },
};
class Redirect extends Error {}
const mocks = {
  "server-only": {}, "@/lib/firebase/admin": { adminDb, adminAuth },
  "next/headers": { cookies: async () => ({ get: (k) => k === "session" ? (session ? { value: session } : undefined) : jar[k] && { value: jar[k] }, set: (k, v) => { jar[k] = v; } }) },
  "next/navigation": { redirect: (u) => { throw new Redirect(u); } },
  react: { cache: (f) => f }, "firebase-admin/firestore": { FieldPath: { documentId: () => "__name__" }, FieldValue: { delete: () => DELETE, arrayUnion: (...v) => ({ [ARR]: (x) => [...new Set([...(x ?? []), ...v])] }), arrayRemove: (...v) => ({ [ARR]: (x) => (x ?? []).filter((y) => !v.includes(y)) }) }, AggregateField: { count: () => "count", sum: (f) => f } },
};
const origLoad = Module._load, origResolve = Module._resolveFilename;
Module._load = function (r, ...a) { return r in mocks ? mocks[r] : origLoad.call(this, r, ...a); };
Module._resolveFilename = function (r, parent, ...a) {
  if (r.startsWith("@/")) return path.join(SRC, r.slice(2)) + ".ts";
  return origResolve.call(this, r, parent, ...a);
};
require.extensions[".ts"] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: "commonjs", target: "es2022", esModuleInterop: true } }).outputText, f);
const load = (p) => require(path.join(SRC, p));
const fresh = (p) => { delete require.cache[path.join(SRC, p)]; return load(p); };

// ---- fixtures
const HOUR = 3600e3, iso = (h) => new Date(Date.now() + h * HOUR).toISOString();
function reset() {
  store = {
    "hostels/h1": { name: "Boys Hostel A", type: "boys" }, "hostels/h2": { name: "Girls Hostel", type: "girls" },
    "users/stu": { uid: "stu", roles: ["student"], name: "Stu", active: true, signatureUrl: "s", hostelId: "h1", registerNumber: "1", className: "CSE-B", year: "1", roomNo: "1", floor: "1", parentPhone: "9" },
    "users/dep": { uid: "dep", roles: ["deputy_warden"], name: "Dep", active: true, signatureUrl: "old" },
    "users/chief": { uid: "chief", roles: ["chief_warden"], name: "Chief", active: true, signatureUrl: "c" },
    "users/adm": { uid: "adm", roles: ["admin"], name: "Adm", active: true, signatureUrl: "a" },
    "users/sec": { uid: "sec", roles: ["security"], name: "Sec", active: true },
    "wardenAssignments/1": { hostelId: "h1", year: "all", wardenUid: "dep", level: "deputy_warden" },
    "wardenAssignments/2": { hostelId: "h1", year: "1", wardenUid: "chief", level: "chief_warden" },
  };
}
const pass = (id, status, expectedH, extra = {}) => { store[`outpasses/${id}`] = { passCode: id, studentId: "stu", status, studentSnapshot: { name: "Stu", year: "1", className: "CSE-B", hostelName: "" }, enteringDateTimeExpected: iso(expectedH), enteringDateTimeActual: null, leavingDateTime: iso(expectedH - 1), createdAt: iso(0), updatedAt: "2026-01-01T00:00:00.000Z", verification: {}, ...extra }; };
const touch = (id, d) => Object.assign(store[`outpasses/${id}`], d, { updatedAt: new Date().toISOString() });
const cost = async (fn) => { reads = 0; const out = await fn(); return [out, reads]; };
const live = () => { for (const p of ["lib/outpass/livePasses.ts", "lib/warden/routing.ts", "lib/security/todayRoster.ts"]) delete require.cache[path.join(SRC, p)]; };
const status = (id) => store[`outpasses/${id}`].status;
const notes = (uid) => Object.entries(store).filter(([k]) => k.startsWith(`users/${uid}/notifications/`)).map(([, v]) => v);
const as = (u) => { session = u; };
const code = (id, x = {}) => { store["accessCodes/" + id] = { hostelId: null, maxStudents: null, createdBy: "adm", createdByName: "Adm", createdAt: iso(0), expiresAt: iso(1), stoppedAt: null, students: [], ...x }; };
const placed = (uid, id = "AAAAAA") => { if (!store["accessCodes/" + id]) code(id); store["accessCodes/" + id].students.push({ uid, name: uid, email: uid, startedAt: iso(0), finishedAt: null }); jar["access-code"] = id; as(uid); };

// ---- Later features
const person = (id, role, x = {}) => { store["users/" + id] = { uid: id, roles: [].concat(role), name: id.toUpperCase(), active: true, signatureUrl: "sig-" + id, ...x }; };
const academics = () => {
  person("tu", "tutor"); person("tu2", "tutor"); for (const a of ["ac1", "ac2", "ac3"]) person(a, "academic_coordinator"); for (const h of ["hodc", "hode", "hod1"]) person(h, "hod"); person("cw", "head_warden");
  store["departments/cse"] = { name: "CSE", classes: ["CSE-B"], acUids: ["ac1", "ac2"], hodUid: "hodc" }; store["departments/ece"] = { name: "ECE", classes: ["ECE-A"], acUids: ["ac3"], hodUid: "hode" };
  store["config/academics"] = { firstYearHodUid: "hod1" }; for (const [i, [c, y, t]] of [["CSE-B", "1", "tu"], ["CSE-B", "2", "tu"], ["ECE-A", "2", "tu2"]].entries()) store["tutorAssignments/" + i] = { tutorUid: t, className: c, year: y };
};
const day = (h) => new Date(Date.now() + h * HOUR + 5.5 * HOUR).toISOString().slice(0, 10);
const formOf = (x = {}) => ({ acUid: "ac1", fromDate: day(1), toDate: day(49), classDaysMissed: "1.5", lecturesMissed: "6", labsMissed: "1", subjects: " Maths,   DBMS ", parentName: "Raman", address: "12 Main St, Salem", earlierLeave: "", attendancePercent: "", emergencyName: "", emergencyPhone: "", transportToCity: "", transportToDestination: "", ...x });
const leaveReq = (x = {}, f = {}) => ({ reason: "Fever", isLeave: true, leaveForm: formOf(f), leavingDateTime: iso(1), enteringDateTimeExpected: iso(49), ...x });
const mods = () => { live(); return { S: load("lib/outpass/studentActions.ts"), L: fresh("lib/outpass/leaveActions.ts"), A: fresh("lib/outpass/wardenActions.ts"), P: fresh("lib/outpass/passAccess.ts"), X: load("lib/academics.ts") }; };
const no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
const send = async (M, x, f) => { as("stu"); return (await yes(M.S.createOutpass(leaveReq(x, f)))).id; };
const decide = (M, who, id, step, x = {}) => { as(who); return M.L.decideLeave({ outpassId: id, step, decision: "approved", parentCalled: step === "tutor", ...x }); };
// A college of students, with a backup saved now.
const college = (n = 0) => {
  academics(); const st = (id, year, x = {}) => { store["users/" + id] = { uid: id, roles: ["student"], name: id, registerNumber: id.toUpperCase(), className: "CSE-B", year, hostelId: "h1", floor: "1", active: true, createdAt: iso(-24 * 200), ...x }; };
  delete store["users/stu"]; st("y1", "1"); st("y2", "2"); st("y3", "3"); st("y4", "4"); st("held", "2"); st("off2", "2", { active: false }); st("old4", "4", { active: false }); st("new1", "1", { createdAt: iso(-24) });
  for (let i = 0; i < n; i++) st("m" + String(i).padStart(4, "0"), String((i % 4) + 1));
  const im = (e, year, days) => { store["studentImports/" + e] = { email: e, year, name: e, registerNumber: e, importedAt: iso(-24 * days), importedBy: "adm", personalEmail: "" }; }; im("i2@x", "2", 100); im("i4@x", "4", 100); im("i1@x", "1", 100); im("fresh@x", "1", 2);
  store["tutorAssignments/9"] = { tutorUid: "tu2", className: "CSE-B", year: "4" };
  backedUp();
};
const backedUp = (x = {}) => { store["backup/state"] = { keyCreatedAt: iso(-99), lastSuccessAt: iso(0), coveredTo: iso(0), passes: 9999, ...x }; };
const Y = () => { live(); for (const p of ["lib/year/actions.ts", "lib/year/state.ts", "lib/backup/oldPasses.ts"]) delete require.cache[path.join(SRC, p)]; return load("lib/year/actions.ts"); };
const yearsNow = () => Object.entries(store).filter(([k, v]) => /^users\/\w+$/.test(k) && v.roles.includes("student")).map(([k, v]) => k.slice(6) + v.year + (v.active ? "" : "-")).sort().join(" ");
const finish = async (A) => { for (let i = 0; i < 99; i++) if ((await yes(A.continueYearChange())).done) return i + 1; assert.fail("never done"); };
const newTests = {
  "Y1 new year: everyone moves once, tutors too; held, new and old students stay": async () => {
    college(); const A = Y(); as("adm"); pass("wait", "PENDING_SLOT", 5, { studentId: "y1", studentSnapshot: { year: "1", name: "y1" } }); pass("out4", "OUT", 5, { studentId: "y4", studentSnapshot: { year: "4", name: "y4", registerNumber: "Y4" } }); pass("fin", "CLOSED_COMPLETED", -50, { studentId: "y1", studentSnapshot: { year: "1" } });
    const { preview: p } = await yes(A.previewNewYear()); assert.deepEqual(p.counts, { 1: 2, 2: 3, 3: 1, 4: 1 }); assert.deepEqual([p.imported, p.newcomers.map((s) => s.uid).join(), p.outside.map((s) => s.uid).join(), p.waiting, p.finalYearTutors, p.hasBackup], [3, "new1", "y4", 1, 1, true]);
    await yes(A.startNewYear(["held", "new1"])); assert.equal(await finish(A), 1);
    assert.equal(yearsNow(), "held2 new11 off23- old44- y12 y23 y34 y44-");
    assert.equal(store["outpasses/wait"].studentSnapshot.year, "2"); assert.equal(store["outpasses/fin"].studentSnapshot.year, "1"); assert.equal(status("out4"), "OUT");
    assert.deepEqual(Object.keys(store).filter((k) => k.startsWith("studentImports/")).map((k) => k.slice(15) + store[k].year), ["i2@x3", "i1@x2", "fresh@x1"]);
    assert.deepEqual([0, 1, 2, 9].map((i) => store["tutorAssignments/" + i]?.year), ["2", "3", "3", undefined]);
    const before = JSON.stringify(yearsNow()); assert.equal((await yes(A.continueYearChange())).done, true); assert.equal(JSON.stringify(yearsNow()), before); await no(A.startNewYear([]), /already been started/);
  },
  "Y2 undo puts everything back, except what was changed by hand since": async () => {
    college(); const A = Y(); as("adm"); const pick = () => JSON.stringify(Object.entries(store).filter(([k]) => /^(users\/[a-z0-9]+$|tutorAssignments|studentImports)/.test(k)).sort()); const before = pick();
    await no(A.undoNewYear(), /nothing to undo/); await yes(A.startNewYear(["held"])); await no(A.undoNewYear(), /finished change/); await finish(A); assert.notEqual(pick(), before);
    await yes(A.undoNewYear()); await no(A.startNewYear([]), /under way/); await finish(A); assert.equal(pick(), before); await no(A.undoNewYear(), /finished change/);
    await yes(A.startNewYear([])); await finish(A); store["users/y1"].year = "4"; store["users/late"] = { ...store["users/y2"], uid: "late", year: "2" }; await yes(A.undoNewYear()); await finish(A); assert.equal(store["users/y1"].year, "4"); assert.equal(store["users/late"].year, "2"); assert.equal(store["users/y4"].active, true);
    await yes(A.startNewYear([])); await finish(A); store["config/academicYear"].run.startedAt = iso(-24 * 31); await no(A.undoNewYear(), /within 30 days/);
  },
  "Y3 800 students in small steps, stopped partway, with an admin's edits in between": async () => {
    college(800); let A = Y(); as("adm"); await yes(A.startNewYear(["held", "new1"])); await yes(A.continueYearChange()); await yes(A.continueYearChange()); await no(A.startNewYear([]), /under way/);
    store["users/m0799"].year = "2"; A = Y(); as("adm"); assert.ok((await finish(A)) >= 6); const n = {}; for (let i = 0; i < 800; i++) { const u = store["users/m" + String(i).padStart(4, "0")], k = u.year + (u.active ? "" : "-"); n[k] = (n[k] ?? 0) + 1; } assert.deepEqual(n, { "2": 201, "3": 200, "4": 200, "4-": 199 });
  },
  "Y4 only the admin, and only with a recent backup": async () => {
    college(); const A = Y(); for (const who of ["cw", "dep", "y1", "tu", null]) { as(who); for (const f of ["previewNewYear", "startNewYear", "undoNewYear", "continueYearChange", "findStudentsToHold", "setYearMonth", "countLastYearsPasses", "removeLastYearsPasses"]) await assert.rejects(async () => A[f]("x"), Redirect, who + f); }
    as("adm"); backedUp({ lastSuccessAt: iso(-49) }); assert.equal((await yes(A.previewNewYear())).preview.hasBackup, false); await no(A.startNewYear([]), /backup/); delete store["backup/state"]; await no(A.startNewYear([]), /backup/); assert.equal(yearsNow().includes("y11"), true); await no(A.setYearMonth(13), /Choose/); await yes(A.setYearMonth(7)); backedUp(); await yes(A.startNewYear([])); assert.equal(store["config/academicYear"].month, 7);
    await no(A.findStudentsToHold("y"), /at least 3/); 
  },
  "Y5 clear-out: only finished passes from before the year, only if backed up": async () => {
    college(); const A = Y(); as("adm"); await no(A.countLastYearsPasses(), /Start the new/); for (const [id, st, h] of [["a", "CLOSED_COMPLETED", -100], ["b", "CANCELLED", -100], ["c", "PENDING_SLOT", -100], ["d", "OUT", -100], ["late", "RETURNED", -100]]) { pass(id, st, h); store["outpasses/" + id].updatedAt = iso(h); }
    await yes(A.startNewYear([])); await finish(A); store["config/academicYear"].run.startedAt = iso(-10); pass("e", "CLOSED_COMPLETED", -5); store["outpasses/e"].updatedAt = iso(-5);
    backedUp({ passes: 3 }); await no(A.countLastYearsPasses(), /incomplete/); await no(A.removeLastYearsPasses(), /incomplete/); backedUp({ lastSuccessAt: iso(-60) }); await no(A.removeLastYearsPasses(), /last 2 days/); backedUp(); assert.equal((await yes(A.countLastYearsPasses())).count, 2); assert.deepEqual(await yes(A.removeLastYearsPasses()), { ok: true, removed: 2, done: true });
    assert.deepEqual(Object.keys(store).filter((k) => k.startsWith("outpasses/")).map((k) => k.slice(10)).sort(), ["c", "d", "e", "late"]); assert.ok(store["users/y1"]);
  },
  "Y6 when a change is due, and what the year is called": async () => {
    const D = load("lib/year/academicYear.ts"), due = (now, last = null, m = 6) => D.isYearChangeDue(m, last, now + "T12:00:00Z"); assert.equal(due("2026-12-28"), false); assert.equal(due("2027-05-31"), false); assert.equal(due("2027-06-01"), true); assert.equal(due("2027-09-30"), true); assert.equal(due("2027-10-01"), false);
    assert.equal(due("2027-06-20", "2027-06-10T00:00:00Z"), false); assert.equal(due("2027-06-20", "2027-04-10T00:00:00Z"), false); assert.equal(due("2028-06-01", "2027-06-10T00:00:00Z"), true); assert.equal(D.isYearChangeDue(6, null, "2027-05-31T18:30:00Z"), true); assert.equal(D.yearLabel("2027-06-01T00:00:00Z"), "2027-28"); assert.equal(D.yearLabel("2099-06-01T00:00:00Z"), "2099-00"); assert.equal(D.nextYear("4"), null);
  },
  "Y7 App Check and the weekly reminder": async () => {
    const P = async () => { for (const p of ["lib/appCheck/problems.ts", "lib/academics.ts"]) delete require.cache[path.join(SRC, p)]; return load("lib/appCheck/problems.ts").findProblems(); }; const at = (l, t) => l.find((p) => p.title.includes(t))?.places;
    college(); let l = await P(); assert.ok(l.some((p) => /only one admin/.test(p.title))); assert.deepEqual(at(l, "no warden"), ["Boys Hostel A: no associate warden, years 2, 3, 4"]); assert.deepEqual(at(l, "leave"), ["CSE-B: no tutor, year 3"]); person("ad2", "admin"); store["tutorAssignments/5"] = { tutorUid: "tu", className: "CSE-B", year: "3" }; store["wardenAssignments/2"].year = "all"; assert.deepEqual((await P()).map((p) => p.title), []);
    store["users/dep"].active = false; store["users/hod1"].active = false; store["users/y2"].hostelId = "gone"; l = await P(); assert.deepEqual(at(l, "no warden"), ["Boys Hostel A, Floor 1: no deputy warden, years 1, 2, 3, 4", "Students without a hostel block, year 2"]); assert.deepEqual(at(l, "leave"), ["First years: no HOD"]); store["users/ad2"].active = false; delete store["backup/state"]; assert.ok((await P()).some((p) => /backup/.test(p.title)));
    const R = async () => { delete require.cache[path.join(SRC, "lib/appCheck/reminders.ts")]; await load("lib/appCheck/reminders.ts").remindAdmins(); return notes("adm").filter((n) => /App Check/.test(n.title)).length; }; assert.equal(await R(), 1); assert.equal(await R(), 1); store["config/reminders"].dailyAt -= 25 * HOUR; assert.equal(await R(), 1); store["config/reminders"].dailyAt -= 25 * HOUR; store["config/reminders"].weeklyAt -= 169 * HOUR; assert.equal(await R(), 2); assert.equal(notes("ad2").length, 0);
  },
  "W1 search: only one's own students; not staff, not those waiting; leave moves them to the substitute": async () => {
    academics(); const M = mods(), F = fresh("lib/studentSearch.ts"); const st = (id, n, name, c, y, h, f, x = {}) => { store["users/" + id] = { uid: id, roles: ["student"], name, registerNumber: n, email: id + "@x", className: c, year: y, hostelId: h, floor: f, active: true, phone: "1", parentPhone: "2", ...x }; };
    for (const k of Object.keys(store)) if (/^(hostels|wardenAssignments|wardenLeaves)\//.test(k)) delete store[k];
    store["hostels/h1"] = { name: "Block One", floors: ["1", "2"] }; store["hostels/h2"] = { name: "Block Two", floors: ["1"] }; person("d1", "deputy_warden"); person("d2", "deputy_warden"); person("as1", "chief_warden"); person("adm", "admin");
    for (const [i, a] of [{ wardenUid: "d1", hostelId: "h1", level: "deputy_warden", year: "all", floors: ["1"] }, { wardenUid: "d2", hostelId: "h1", level: "deputy_warden", year: "all", floors: ["2"] }, { wardenUid: "as1", hostelId: "h1", level: "chief_warden", year: "all" }].entries()) store["wardenAssignments/" + i] = a;
    st("a", "71A", "S.Arun", "CSE-B", "1", "h1", "1"); st("b", "71B", "S.Arun", "CSE-B", "2", "h1", "2"); st("c", "71C", "S.Arun", "ECE-A", "2", "h2", "1"); st("w", "71W", "S.Arun", "CSE-B", "1", "h1", "1", { approval: { status: "waiting" } }); person("t9", "tutor", { name: "S.Arun" });
    const see = async (who, text = "s.arun") => { as(who); const r = await fresh("lib/studentSearch.ts").findStudents(text); return r.ok ? r.students.map((s) => s.uid).sort().join("") : r.error; };
    for (const [who, want] of [["tu", "ab"], ["tu2", "c"], ["ac1", "ab"], ["ac3", "c"], ["hodc", "b"], ["hod1", "a"], ["hode", "c"], ["d1", "a"], ["d2", "b"], ["as1", "ab"], ["cw", "abc"], ["adm", "abc"]]) assert.equal(await see(who), want, who);
    assert.equal(await see("d1", " 71a "), "a"); assert.match(await see("d1", "71B"), /None of your/); assert.match(await see("d1", "71"), /at least 3/); store["users/ac1"].roles = ["security", "tutor"]; assert.match(await see("ac1"), /None of your/);
    store["wardenLeaves/l"] = { wardenUid: "d1", substituteUid: "d2", startsAt: iso(-1), endsAt: iso(5), wardenName: "D1", substituteName: "D2" }; assert.match(await see("d1"), /None of your/); assert.equal(await see("d2"), "ab");
    for (const who of ["a", "security9"]) { store["users/security9"] = { uid: "security9", roles: ["security"], name: "G", active: true }; as(who); await assert.rejects(F.findStudents("s.arun"), Redirect); await assert.rejects(F.getRequestsOfStudent("a"), Redirect); }
  },
  "W2 search: requests of someone else's student refused; AC and HOD see only leave": async () => {
    academics(); mods(); Object.assign(store["users/stu"], { registerNumber: "71A", className: "CSE-B", year: "1" }); const snap = { name: "S", year: "1", className: "CSE-B", hostelId: store["users/stu"].hostelId, floor: store["users/stu"].floor }; pass("o1", "PENDING_SLOT", 5, { studentId: "stu", studentSnapshot: snap }); pass("l1", "PENDING_AC", 5, { studentId: "stu", isLeave: true, studentSnapshot: snap });
    const get = async (who) => { as(who); const r = await fresh("lib/studentSearch.ts").getRequestsOfStudent("stu"); return r.ok ? r.requests.map((x) => x.id).sort().join() : r.error; };
    assert.equal(await get("ac1"), "l1"); assert.equal(await get("hod1"), "l1"); assert.equal(await get("cw"), "l1,o1"); assert.equal(await get("tu"), "l1,o1"); for (const who of ["ac3", "hodc", "tu2"]) assert.match(await get(who), /isn't assigned/, who); as("cw"); await no(fresh("lib/studentSearch.ts").getRequestsOfStudent("ac1"), /isn't assigned/); await no(fresh("lib/studentSearch.ts").getRequestsOfStudent("nobody"), /isn't assigned/);
  },
  "V1 who gets the form: own department's ACs and HOD; first years share an HOD": async () => {
    academics(); const M = mods(); as("stu"); store["users/stu"].phone = "9000000001"; let r = (await yes(M.L.getMyLeaveRoute())).route; assert.deepEqual(r, { department: "CSE", coordinators: [{ uid: "ac1", name: "AC1" }, { uid: "ac2", name: "AC2" }], hod: "HOD1", tutors: ["TU"] });
    for (const y of ["2"]) { store["users/stu"].year = y; assert.equal((await M.L.getMyLeaveRoute()).route.hod, "HODC"); } Object.assign(store["users/stu"], { className: "ECE-A", year: "2" }); r = (await M.L.getMyLeaveRoute()).route; assert.deepEqual([r.hod, r.coordinators.map((c) => c.uid).join()], ["HODE", "ac3"]);
    store["users/ac3"].active = false; await no(M.L.getMyLeaveRoute(), /Academic Coordinator for ECE/); store["users/ac3"].active = true; store["users/hode"].roles = ["tutor"]; await no(M.L.getMyLeaveRoute(), /the HOD of ECE/); store["users/hode"].roles = ["hod"]; delete store["tutorAssignments/2"]; await no(M.L.getMyLeaveRoute(), /tutor for ECE-A, year 2/);
    Object.assign(store["users/stu"], { className: "CSE-B", year: "1" }); store["config/academics"].firstYearHodUid = null; await no(M.L.getMyLeaveRoute(), /first-year HOD/); store["users/stu"].className = "Nowhere"; await no(M.L.getMyLeaveRoute(), /isn't in any department/); await no(M.S.createOutpass(leaveReq()), /isn't in any department/); as("tu"); await assert.rejects(M.L.getMyLeaveRoute(), Redirect);
  },
  "V2 the form: required parts, dates within the absence, only the student's own AC": async () => {
    academics(); const M = mods(); as("stu"); const mk = (x, f) => M.S.createOutpass(leaveReq(x, f)); await no(mk({ leaveForm: null }), /Fill in the leave form/); await no(mk({ leaveForm: undefined }), /Fill in the leave form/);
    for (const [f, re] of [[{ acUid: "" }, /Academic Coordinator/], [{ acUid: "ac3" }, /Academic Coordinator/], [{ acUid: "hodc" }, /Academic Coordinator/], [{ fromDate: "" }, /first day/], [{ toDate: "2026-02-31" }, /last day/], [{ toDate: day(-60) }, /before the first day/], [{ fromDate: day(-30) }, /can't start before/], [{ toDate: day(100) }, /can't end after/], [{ classDaysMissed: "" }, /days of class/], [{ classDaysMissed: "1.3" }, /days of class/], [{ classDaysMissed: "9" }, /more than/], [{ lecturesMissed: "-1" }, /lectures/], [{ labsMissed: "x" }, /labs/], [{ subjects: "  " }, /subjects/], [{ parentName: "" }, /parent/], [{ address: "" }, /address/], [{ attendancePercent: "101" }, /percentage/], [{ emergencyPhone: "12" }, /phone/], [{ subjects: "x".repeat(301) }, /under 300/]]) await no(mk({}, f), re);
    assert.equal(Object.keys(store).filter((k) => k.startsWith("outpasses/")).length, 0); await no(M.S.createOutpass({ ...leaveReq(), reason: "x".repeat(501) }), /500/);
    const id = await send(M, {}, { attendancePercent: "82.5", emergencyPhone: "+91 98765 43210" }), o = store["outpasses/" + id]; assert.equal(o.status, "PENDING_TUTOR"); assert.deepEqual([o.leaveForm.department, o.leaveForm.acName, o.leaveForm.days, o.leaveForm.classDaysMissed, o.leaveForm.subjects, o.leaveForm.attendancePercent, o.leaveForm.emergencyPhone], ["CSE", "AC1", 3, 1.5, "Maths, DBMS", 82.5, "9876543210"]);
    assert.deepEqual(["tu", "tu2", "ac1", "dep", "chief", "cw"].map((u) => notes(u).length), [1, 0, 0, 0, 0, 0]); assert.equal(store["users/stu"].leaveDefaults.acUid, "ac1"); assert.equal(store["users/stu"].leaveDefaults.parentName, "Raman"); const o2 = (await yes(M.S.createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }))).id; assert.equal(store["outpasses/" + o2].status, "PENDING_SLOT"); assert.equal(store["outpasses/" + o2].leaveForm, undefined);
    // an ordinary outpass never keeps a form, whatever is sent with it
    const o3 = (await yes(M.S.createOutpass({ ...leaveReq(), isLeave: false }))).id; assert.equal(store["outpasses/" + o3].leaveForm, undefined); assert.equal(store["outpasses/" + o3].status, "PENDING_SLOT");
  },
  "V3 whole path: tutor, chosen AC, first-year HOD, then the wardens; nobody out of turn": async () => {
    academics(); const M = mods(), id = await send(M), o = () => store["outpasses/" + id], acts = async (u) => (await M.P.getPassAccess(store["users/" + u], { ...o(), id })).actions.join();
    for (const w of ["dep", "chief", "cw", "adm"]) { as(w); await no(M.A.allotSlots([id], iso(0.5)), /isn't waiting for a slot/); await no(M.A.markVerified(id, "approved"), /./); } as("dep"); await no(M.A.approveAsDeputyWarden(id), /./); as("chief"); await no(M.A.approveManyAsAssociateWarden([id]), /./);
    await no(decide(M, "tu", id, "tutor", { parentCalled: false }), /Call the parent/); await no(decide(M, "tu2", id, "tutor"), /not this student's Tutor/); await no(decide(M, "ac1", id, "ac"), /isn't waiting for this/); await no(decide(M, "ac1", id, "tutor"), /not this student's Tutor/); as("dep"); await assert.rejects(M.L.decideLeave({ outpassId: id, step: "tutor", decision: "approved", parentCalled: true }), Redirect); as("cw"); await assert.rejects(M.L.decideLeave({ outpassId: id, step: "tutor", decision: "approved", parentCalled: true }), Redirect); as("stu"); await assert.rejects(M.L.decideLeave({ outpassId: id, step: "tutor", decision: "approved", parentCalled: true }), Redirect);
    assert.deepEqual([await acts("tu"), await acts("ac1"), await acts("dep"), await acts("cw"), await acts("adm")], ["leave", "", "", "", "leave,override"]);
    await yes(decide(M, "tu", id, "tutor", { note: "Good student" })); assert.equal(o().status, "PENDING_AC"); assert.equal(o().tutorRemarks, "Good student"); assert.ok(o().tutorCalledParentAt); assert.equal(o().tutorApproval.name, "TU"); assert.equal(o().tutorApproval.inPlaceAs, undefined); assert.deepEqual(["ac1", "ac2", "ac3", "hod1", "dep"].map((u) => notes(u).length), [1, 0, 0, 0, 0]);
    await no(decide(M, "tu", id, "tutor"), /isn't waiting for this/); await no(decide(M, "ac2", id, "ac"), /not this student's Academic/); await no(decide(M, "ac3", id, "ac"), /not this student's Academic/); await yes(decide(M, "ac1", id, "ac")); assert.equal(o().status, "PENDING_HOD"); assert.equal(notes("hod1").length, 1);
    await no(decide(M, "hodc", id, "hod"), /not this student's HOD/); await no(decide(M, "hode", id, "hod"), /not this student's HOD/); await yes(decide(M, "hod1", id, "hod")); assert.equal(o().status, "PENDING_SLOT"); assert.equal(notes("dep").length, 1); assert.equal(notes("dep")[0].title, "New leave request"); assert.equal(notes("stu").length, 3);
    as("dep"); await yes(M.A.allotSlots([id], iso(0.5))); await yes(M.A.markVerified(id, "approved")); await yes(M.A.approveAsDeputyWarden(id, " Safe journey ")); assert.equal(o().deputyWardenRemarks, "Safe journey"); as("chief"); await yes(M.A.approveManyAsAssociateWarden([id])); assert.equal(o().status, "PASS_ISSUED"); assert.equal(o().chiefWardenApproval.name, "Chief");
  },
  "V4 second years go to their department's HOD; only own department's staff may look": async () => {
    academics(); const M = mods(); store["users/stu"].year = "2"; const id = await send(M, {}, { acUid: "ac2" }), o = () => ({ ...store["outpasses/" + id], id }), look = async (u) => { const a = await M.P.getPassAccess(store["users/" + u], o()); return [!!a.refusal, a.actions.join(), a.showParentPhone].join("|"); };
    assert.deepEqual([await look("ac1"), await look("ac3"), await look("hodc"), await look("hod1"), await look("sec")], ["false||true", "true||false", "false||true", "true||false", "false||false"]);
    await yes(decide(M, "tu", id, "tutor")); assert.equal(await look("ac2"), "false|leave|true"); assert.equal(await look("ac1"), "false||true"); await yes(decide(M, "ac2", id, "ac")); await no(decide(M, "hod1", id, "hod"), /not this student's HOD/); await yes(decide(M, "hodc", id, "hod")); assert.equal(o().status, "PENDING_SLOT");
    const q = (u) => M.X.getLeavesWaitingFor(u).then((x) => x.length); assert.equal(await q(null), 0); const id2 = await send(M); live(); const X = fresh("lib/academics.ts"); assert.deepEqual(await Promise.all(["tu", "tu2", "ac1", "hodc", null].map((u) => X.getLeavesWaitingFor(u).then((x) => x.length))), [1, 0, 0, 0, 1]); assert.ok(id2);
    const plain = (as("stu"), (await yes(M.S.createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }))).id); const a = await M.P.getPassAccess(store["users/hodc"], { ...store["outpasses/" + plain], id: plain }); assert.match(a.refusal, /Only leave requests/);
  },
  "V5 rejecting: a reason is needed, it stops there, and the student can send it again": async () => {
    academics(); for (const [step, who] of [["tutor", "tu"], ["ac", "ac1"], ["hod", "hod1"]]) { const M = mods(), id = await send(M); if (step !== "tutor") await yes(decide(M, "tu", id, "tutor")); if (step === "hod") await yes(decide(M, "ac1", id, "ac"));
      await no(decide(M, who, id, step, { decision: "rejected", parentCalled: false }), /reason/); await yes(decide(M, who, id, step, { decision: "rejected", parentCalled: false, note: "Exam that day" })); const o = store["outpasses/" + id]; assert.equal(o.status, "CLOSED_REJECTED"); assert.equal(o.rejectionReason, "Exam that day"); const last = notes("stu").at(-1); assert.match(last.title + last.body, /rejected your leave.*Exam that day/); for (const w of ["adm", who]) await no(decide(M, w, id, step), /isn't waiting/); as("dep"); await no(M.A.allotSlots([id], iso(1)), /isn't waiting/);
      const F = load("lib/outpass/leaveForm.ts"); assert.deepEqual(F.leaveFormSchema.parse(F.toLeaveFormInput(o.leaveForm)).subjects, o.leaveForm.subjects); await yes((as("stu"), M.S.createOutpass({ ...leaveReq(), leaveForm: F.toLeaveFormInput(o.leaveForm) }))); } assert.equal(notes("dep").length, 0);
  },
  "V6 stand-ins: admin in place is recorded; one press can't approve two steps; a replaced AC": async () => {
    academics(); const M = mods(); let id = await send(M); await no(decide(M, "adm", id, "tutor", { parentCalled: false }), /Call the parent/); await yes(decide(M, "adm", id, "tutor")); await yes(decide(M, "adm", id, "ac")); await no(decide(M, "adm", id, "ac"), /isn't waiting/); await yes(decide(M, "adm", id, "hod")); const o = store["outpasses/" + id]; assert.deepEqual([o.tutorApproval, o.acApproval, o.hodApproval].map((a) => a.inPlaceAs), ["admin", "admin", "admin"]); assert.equal(load("lib/roles.ts").signerOf(o.hodApproval), "Adm (Admin)");
    person("both", ["academic_coordinator", "hod"]); store["departments/cse"].acUids.push("both"); store["config/academics"].firstYearHodUid = "both"; id = await send(M, {}, { acUid: "both" }); await yes(decide(M, "tu", id, "tutor")); await yes(decide(M, "both", id, "ac")); await no(decide(M, "both", id, "ac"), /isn't waiting/); assert.equal(store["outpasses/" + id].status, "PENDING_HOD"); await yes(decide(M, "both", id, "hod"));
    id = await send(M, {}, { acUid: "ac1" }); await yes(decide(M, "tu", id, "tutor")); store["departments/cse"].acUids = ["ac2"]; await no(decide(M, "ac1", id, "ac"), /not this student's/); await yes(decide(M, "ac2", id, "ac"));
    store["users/hod1"].signatureUrl = null; store["config/academics"].firstYearHodUid = "hod1"; await no(decide(M, "hod1", id, "hod"), /signature/); assert.equal(store["outpasses/" + id].status, "PENDING_HOD"); store["config/academics"].firstYearHodUid = null; const n = notes("adm").length; id = (store["config/academics"].firstYearHodUid = "hod1", await send(M, {}, { acUid: "ac2" })); await yes(decide(M, "tu", id, "tutor")); store["config/academics"].firstYearHodUid = null; await yes(decide(M, "ac2", id, "ac")); assert.equal(notes("adm").length, n + 1, "nobody to decide: the admin is told");
  },
  "V7 leave sent before the form existed still finishes": async () => {
    academics(); const M = mods(); const sn = { name: "Stu", year: "1", className: "CSE-B", hostelId: "h1", floor: "1" }; pass("old", "PENDING_SLOT", 9, { isLeave: true, tutorApproval: null, studentSnapshot: sn }); assert.equal((await M.P.getPassAccess(store["users/dep"], { ...store["outpasses/old"], id: "old" })).actions.join(), "slot"); as("dep"); await yes(M.A.allotSlots(["old"], iso(1))); await yes(M.A.markVerified("old", "approved")); await no(M.A.approveAsDeputyWarden("old"), /tutor/); assert.equal((await M.P.getPassAccess(store["users/tu"], { ...store["outpasses/old"], id: "old" })).actions.join(), "leave");
    const n = notes("dep").length; await yes(decide(M, "tu", "old", "tutor")); assert.equal(status("old"), "PARENT_VERIFIED"); assert.equal(notes("dep").length, n + 1); as("dep"); await yes(M.A.approveAsDeputyWarden("old")); as("chief"); await yes(M.A.approveAsAssociateWarden("old")); assert.equal(status("old"), "PASS_ISSUED");
  },
  "V8 admin fast-track, cancelling and a moved student during the leave steps": async () => {
    academics(); const M = mods(); let id = await send(M); as("adm"); const O = load("lib/outpass/adminActions.ts"); const fn = Object.values(O).find((f) => typeof f === "function"); await yes(fn(id)); const o = store["outpasses/" + id]; assert.equal(o.status, "PASS_ISSUED"); assert.ok(o.acApproval && o.hodApproval && o.tutorApproval); assert.equal(o.hodApproval.inPlaceAs, "admin");
    id = await send(M); as("stu"); await yes(M.S.cancelOutpass(id, "")); assert.equal(status(id), "CANCELLED"); await no(decide(M, "tu", id, "tutor"), /isn't waiting/);
  },
  "W1 Chief Warden: every block, every warden step, recorded as in place; no admin powers": async () => {
    academics(); store["users/dep2"] = { uid: "dep2", roles: ["deputy_warden"], name: "D2", active: true }; const M = mods(); const sn = (h) => ({ name: "S", year: "3", className: "ECE-A", hostelId: h, floor: "1", parentPhone: "9" }); for (const h of ["h1", "h2"]) pass("p" + h, "PENDING_SLOT", 5, { studentSnapshot: sn(h) }); const R = load("lib/warden/routing.ts"); assert.equal((await R.getOutpassesForWarden(null, "PENDING_SLOT")).length, 2);
    as("cw"); await yes(M.A.allotSlots(["ph1", "ph2"], iso(1))); for (const p of ["ph1", "ph2"]) { await yes(M.A.markVerified(p, "approved")); await yes(M.A.approveAsDeputyWarden(p)); } await yes(M.A.approveAsAssociateWarden("ph1")); assert.equal(store["outpasses/ph1"].chiefWardenApproval.inPlaceAs, "head_warden"); await yes(M.A.approveManyAsAssociateWarden(["ph2"])); assert.deepEqual(["ph1", "ph2"].map(status), ["PASS_ISSUED", "PASS_ISSUED"]); const a = store["outpasses/ph2"]; assert.deepEqual([a.deputyWardenApproval.inPlaceAs, a.chiefWardenApproval.inPlaceAs, a.chiefWardenApproval.by], ["head_warden", "head_warden", "cw"]);
    pass("x", "PASS_ISSUED", 5, { studentSnapshot: sn("h2"), extensionRequest: { status: "pending", newEnteringDateTimeExpected: iso(9) } }); await yes(load("lib/outpass/extensionActions.ts").decideExtension("x", "approved"));
    const C = load("lib/admin/accessCodeActions.ts"); await yes(C.createAccessCode({ hostelId: null, minutes: 43200, maxStudents: null })); await assert.rejects(C.updateCodeLimits({}), Redirect);
    const T = load("lib/admin/setupActions.ts"); await yes(T.createWardenAssignment({ wardenUid: "dep2", hostelId: "h2", year: "all", level: "deputy_warden" })); const W2 = load("lib/warden/leaveActions.ts"); await yes(W2.createWardenLeave({ wardenUid: "dep", substituteUid: "dep2", startsAt: iso(2), endsAt: iso(9) }));
    store["users/stu"].parentPhone = "9000000002"; store["users/stu"].phone = "9000000001"; const P = fresh("lib/auth/parentPhone.ts"); as("stu"); await yes(P.requestParentPhoneChange("9876543210")); as("cw"); await yes(P.decideParentPhoneChange("stu", store["users/stu"].parentPhoneRequest.requestedAt, true)); assert.equal(store["users/stu"].parentPhone, "9876543210");
    const AA = load("lib/admin/actions.ts"), AC = load("lib/admin/academicActions.ts"), B = load("lib/admin/backupActions.ts"), I = load("lib/admin/importActions.ts"), O = load("lib/outpass/adminActions.ts"), ST = load("lib/admin/storage.ts"); assert.ok(await AA.getInsightsSummary()); for (const [n, f] of [...Object.entries(AA).filter(([k]) => k !== "getInsightsSummary"), ...Object.entries(AC), ...Object.entries(B), ...Object.entries(I), ...Object.entries(O), ...Object.entries(ST)].filter(([, f]) => typeof f === "function" && f.constructor.name === "AsyncFunction")) await assert.rejects(f("dep", "x", "y"), Redirect, n);
    const G = load("lib/outpass/securityActions.ts"); await assert.rejects(G.recordGateScan("ph1", "exit"), Redirect); assert.equal(store["users/dep"].active, true);
  },
  "W2 the Associate Warden stays in their own blocks": async () => {
    academics(); const M = mods(); pass("p", "DEPUTY_WARDEN_APPROVED", 5, { studentSnapshot: { name: "S", year: "1", hostelId: "h2", floor: "1" } }); as("chief"); await no(M.A.approveAsAssociateWarden("p"), /not assigned/); await no(M.A.approveManyAsAssociateWarden(["p"]), /not assigned/); await assert.rejects(M.A.approveAsDeputyWarden("p"), Redirect); await assert.rejects(load("lib/admin/setupActions.ts").createWardenAssignment({ wardenUid: "dep", hostelId: "h2", year: "all", level: "deputy_warden" }), Redirect); await assert.rejects(load("lib/admin/actions.ts").getInsightsSummary(), Redirect);
    for (const u of ["tu", "ac1", "hod1", "sec"]) { as(u); await assert.rejects(M.A.approveAsAssociateWarden("p"), Redirect); await assert.rejects(M.A.allotSlots(["p"], iso(1)), Redirect); }
  },
  "W3 choosing approvers: admin only, right roles, taken out cleanly": async () => {
    academics(); const A = load("lib/admin/academicActions.ts"); for (const u of ["cw", "chief", "hodc", "ac1", "stu", null]) { as(u); for (const f of [() => A.setDepartmentHod("cse", "hode"), () => A.setFirstYearHod("hode"), () => A.addCoordinator("cse", "ac3"), () => A.removeCoordinator("cse", "ac1")]) await assert.rejects(f(), Redirect); }
    as("adm"); await no(A.setDepartmentHod("cse", "ac1"), /doesn't have the HOD role/); await no(A.addCoordinator("cse", "hodc"), /Academic Coordinator role/); await no(A.addCoordinator("cse", ""), /Choose/); await no(A.addCoordinator("zz", "ac3"), /no longer exists/); store["users/hode"].active = false; await no(A.setFirstYearHod("hode"), /switched off/); store["users/hode"].active = true;
    await yes(A.addCoordinator("cse", "ac3")); await yes(A.addCoordinator("cse", "ac3")); assert.deepEqual(store["departments/cse"].acUids, ["ac1", "ac2", "ac3"]); await yes(A.removeCoordinator("cse", "ac1")); assert.deepEqual(store["departments/cse"].acUids, ["ac2", "ac3"]); await yes(A.setDepartmentHod("cse", "hode")); assert.equal(store["departments/cse"].hodUid, "hode"); await yes(A.setDepartmentHod("cse", "")); assert.ok(!store["departments/cse"].hodUid); await yes(A.setFirstYearHod("hodc")); assert.equal(store["config/academics"].firstYearHodUid, "hodc"); await yes(A.setFirstYearHod("")); assert.equal(store["config/academics"].firstYearHodUid, null);
    const T = load("lib/admin/setupActions.ts"); assert.ok(store["departments/cse"].acUids.length); assert.ok(T);
  },
};

const tests = {
  "1 signature: caller-supplied uid is ignored; signed-out refused": async () => {
    const { saveSignature } = load("lib/outpass/saveSignature.ts"); const dataUrl = "data:image/png;base64,AAAA";
    as("stu"); assert.equal((await saveSignature({ uid: "dep", dataUrl })).ok, true);
    assert.equal(store["users/dep"].signatureUrl, "old"); const url = store["users/stu"].signatureUrl; assert.match(url, /^\/api\/signature\/stu_/); assert.deepEqual(store[url.replace("/api/signature", "signatures")], { uid: "stu", dataUrl, bytes: dataUrl.length });
    as(null); assert.equal((await saveSignature({ dataUrl })).ok, false);
  },
  "2 inactive: blocked at session, login and Firebase; can't lock self out": async () => {
    const { setUserActive } = load("lib/admin/actions.ts"), { getCurrentUser, requireRole } = load("lib/auth/session.ts");
    as("adm"); assert.equal((await setUserActive("adm", false)).ok, false); assert.equal((await setUserActive("stu", false)).ok, true);
    assert.deepEqual(authState.stu, { disabled: true });
    as("stu"); assert.equal(await getCurrentUser(), null); await assert.rejects(requireRole(["student"]), Redirect);
    mocks["next/server"] = { after: () => {}, NextResponse: { json: (b, i) => ({ b, status: i?.status ?? 200, cookies: { set() {} } }) } };
    const { POST } = load("app/api/auth/session/route.ts"); const post = (t) => POST({ json: async () => ({ idToken: t }) });
    assert.equal((await post("stu")).status, 403); assert.equal((await post("dep")).status, 200); assert.equal((await post("nobody")).b.roles, null);
    as("adm"); await setUserActive("stu", true); as("stu"); assert.equal((await getCurrentUser()).uid, "stu");
    delete store["users/stu"].active; assert.equal((await getCurrentUser()).uid, "stu", "old profile with no flag still works");
  },
  "3 hostel: signup needs a real one; typed names healed or refused; admin can fix": async () => {
    const { completeStudentOnboarding } = load("lib/auth/studentOnboarding.ts"), { createOutpass } = load("lib/outpass/studentActions.ts");
    const getOutpassesForWarden = (...a) => { live(); return load("lib/warden/routing.ts").getOutpassesForWarden(...a); }, { setStudentPlace } = load("lib/admin/setupActions.ts"), setStudentHostel = (uid, hostelId) => setStudentPlace({ uid, hostelId, floor: "1", className: "CSE-B" });
    const form = { registerNumber: "R2", personalEmail: "new@gmail.com", name: "New", phone: "9876543210", className: "X", year: "1", roomNo: "1", floor: "1", parentPhone: "9876543211" };
    placed("new"); assert.equal((await completeStudentOnboarding({ ...form, hostelId: "Boys Hostel A" })).ok, false); assert.equal(claims.new, undefined);
    assert.equal((await completeStudentOnboarding({ ...form, hostelId: "h1" })).ok, true); assert.equal(store["users/new"].hostelId, "h1");
    const req = { reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) };
    as("stu"); store["users/stu"].hostelId = "  boys  HOSTEL a "; let r = await createOutpass(req); assert.equal(r.ok, true, r.error);
    assert.equal(store["users/stu"].hostelId, "h1"); assert.equal(store[`outpasses/${r.id}`].studentSnapshot.hostelName, "Boys Hostel A");
    assert.equal(notes("dep").filter((n) => n.title === "New outpass request").length, 1); assert.equal((await getOutpassesForWarden("dep", "PENDING_SLOT")).length, 1);
    store["users/stu"].hostelId = "BH-A/2"; r = await createOutpass(req); assert.equal(r.ok, false); assert.match(r.error, /admin/);
    pass("old", "PENDING_SLOT", 5); pass("done", "CANCELLED", 5); assert.equal((await getOutpassesForWarden("dep", "PENDING_SLOT")).length, 1);
    as("adm"); assert.equal((await setStudentHostel("stu", "nope")).ok, false); assert.equal((await setStudentHostel("dep", "h1")).ok, false);
    assert.equal((await setStudentHostel("stu", "h1")).ok, true); assert.equal((await getOutpassesForWarden("dep", "PENDING_SLOT")).length, 2);
    assert.equal(store["outpasses/old"].studentSnapshot.hostelName, "Boys Hostel A"); assert.equal(store["outpasses/done"].studentSnapshot.hostelName, "");
  },
  "4 overdue and completed: automatic, once, with old passes backfilled": async () => {
    pass("late", "OUT", -2); pass("grace", "OUT", -1); pass("fine", "OUT", 3); pass("unused", "PASS_ISSUED", -9);
    pass("oldOk", "RETURNED", -50, { enteringDateTimeActual: iso(-51) }); pass("oldLate", "RETURNED", -50, { enteringDateTimeActual: iso(-40) });
    await fresh("lib/outpass/lifecycle.ts").syncPassLifecycle();
    assert.deepEqual(["late", "grace", "fine", "unused", "oldOk", "oldLate"].map(status), ["OVERDUE", "OUT", "OUT", "PASS_ISSUED", "CLOSED_COMPLETED", "RETURNED"]);
    assert.equal(store["outpasses/oldOk"].updatedAt, "2026-01-01T00:00:00.000Z");
    const n = () => ["stu", "dep", "chief"].map((u) => notes(u).length); assert.deepEqual(n(), [1, 1, 1]);
    await fresh("lib/outpass/lifecycle.ts").syncPassLifecycle(); assert.deepEqual(n(), [1, 1, 1], "no repeat notifications");
  },
  "4 gate and late reason: on-time completes; late waits for reason; no cancel to dodge it": async () => {
    const { recordGateScan } = load("lib/outpass/securityActions.ts"), { submitLateReturnReason, cancelOutpass } = load("lib/outpass/studentActions.ts");
    pass("ok", "OUT", 1); pass("late", "OVERDUE", -5); as("sec");
    assert.equal((await recordGateScan("late", "exit")).ok, false);
    assert.equal((await recordGateScan("ok", "entry")).ok, true); assert.equal(status("ok"), "CLOSED_COMPLETED");
    as("stu"); assert.equal((await cancelOutpass("late", "x")).ok, false);
    as("sec"); assert.equal((await recordGateScan("late", "entry")).ok, true); assert.equal(status("late"), "RETURNED");
    as("stu"); assert.equal((await cancelOutpass("late", "x")).ok, false);
    assert.equal((await submitLateReturnReason("late", "bus")).ok, true); assert.equal(status("late"), "CLOSED_COMPLETED");
  },
  "Z1 once outside, a pass can't be cancelled, and the return is still recorded": async () => {
    const { recordGateScan } = load("lib/outpass/securityActions.ts"), { cancelOutpass } = load("lib/outpass/studentActions.ts");
    pass("o", "OUT", 5); pass("ready", "PASS_ISSUED", 5); as("stu"); const r = await cancelOutpass("o", "x"); assert.match(r.error, /already left/); assert.equal(status("o"), "OUT");
    assert.equal((await cancelOutpass("ready", "")).ok, false); assert.equal((await cancelOutpass("ready", "plans changed")).ok, true); assert.equal(status("ready"), "CANCELLED");
    as("sec"); assert.equal((await recordGateScan("o", "entry")).ok, true); assert.equal(status("o"), "CLOSED_COMPLETED");
  },
  "Z2 a step is refused if the pass has moved on since it was read": async () => {
    const { saveStep } = load("lib/outpass/saveStep.ts"); pass("p", "DEPUTY_WARDEN_APPROVED", 5); const before = { ...clone(store["outpasses/p"]), id: "p" };
    store["outpasses/p"].status = "CANCELLED"; await assert.rejects(saveStep(before, { status: "PASS_ISSUED" }), /changed this pass/); assert.equal(status("p"), "CANCELLED");
  },
  "Z3 more than 300 at once, in parts; a failed part is reported and the rest is kept": async () => {
    live(); const A = fresh("lib/outpass/wardenActions.ts"), ids = Array.from({ length: 700 }, (_, i) => "p" + i), put = (st) => ids.forEach((id, i) => pass(id, st, 5, { studentId: "s" + i, studentSnapshot: { name: "S", year: "1", hostelId: "h1", floor: "1" } }));
    put("PENDING_SLOT"); as("dep"); assert.deepEqual(await A.allotSlots(ids, iso(2)), { ok: true, allotted: 700, skipped: 0 });
    put("DEPUTY_WARDEN_APPROVED"); as("chief"); assert.deepEqual(await A.approveManyAsAssociateWarden(ids), { ok: true, approved: 700, skipped: 0 }); assert.equal(notes("s699").length, 2);
    put("DEPUTY_WARDEN_APPROVED"); const run = adminDb.runTransaction; let n = 0; adminDb.runTransaction = (f) => { if (++n === 2) throw new Error("lost"); return run(f); }; const e = console.error; console.error = () => {};
    const r = await A.approveManyAsAssociateWarden(ids); adminDb.runTransaction = run; console.error = e; assert.match(r.error, /Saved for 300 students/); assert.equal(ids.filter((id) => status(id) === "PASS_ISSUED").length, 300); assert.equal(notes("s0").length, 3); assert.equal(notes("s699").length, 2);
  },
  "Z4 New Year: numbers use the year in India, and last year's pass is found by its last digits": async () => {
    const F = load("lib/formatDate.ts"); assert.equal(F.thisYear(new Date("2026-12-31T18:29:59Z")), 2026); assert.equal(F.thisYear(new Date("2026-12-31T18:30:00Z")), 2027);
    pass("old", "OUT", 5, { passCode: `SRIT-${F.thisYear() - 1}-000777` }); as("sec"); const r = await load("lib/outpass/staffScan.ts").searchPasses("777"); assert.equal(r.ok, true, r.error); assert.equal(r.passes[0].id, "old");
  },
  "Z5 many first requests on a new server share one load of the list": async () => {
    live(); for (let i = 0; i < 200; i++) pass("p" + i, "PENDING_SLOT", 5); const L = fresh("lib/outpass/livePasses.ts");
    const [lists, n] = await cost(() => Promise.all(Array.from({ length: 300 }, () => L.getQueuedPasses(25000)))); assert.ok(lists.every((l) => l.length === 200)); assert.ok(n <= 210, n + " reads"); console.log("   300 people, 200 waiting:", n, "reads");
    const L2 = fresh("lib/outpass/livePasses.ts"), first = L2.getQueuedPasses(25000); pass("mine", "PENDING_SLOT", 5); store["outpasses/mine"].updatedAt = iso(0); assert.ok((await L2.getQueuedPasses()).some((o) => o.id === "mine"), "someone's own change is there"); await first;
  },
  "4 extension approved after overdue puts pass back to OUT": async () => {
    const { decideExtension } = load("lib/outpass/extensionActions.ts"); as("dep");
    pass("x", "OVERDUE", -3, { extensionRequest: { status: "pending", newEnteringDateTimeExpected: iso(4) } });
    assert.equal((await decideExtension("x", "approved")).ok, true); assert.equal(status("x"), "OUT");
    assert.doesNotMatch(notes("stu")[0].body, /T\d\d:/);
  },
  "5 notifications: unread count, newest first, mark one/all, own list only": async () => {
    const N = load("lib/notifications.ts"), A = load("app/(protected)/account/notifications/actions.ts");
    await N.notifyUsers(["stu", "dep"], { title: "A", body: "a", data: { url: "/student" } }); await new Promise((r) => setTimeout(r, 5));
    await N.notifyUser("stu", { title: "B", body: "b" }); assert.equal(await N.getUnreadCount("stu"), 2);
    const list = await N.getRecentNotifications("stu"); assert.deepEqual(list.map((x) => x.title), ["B", "A"]);
    as("dep"); assert.equal((await A.markRead(list[0].id)).ok, false); assert.equal(await N.getUnreadCount("stu"), 2);
    as("stu"); assert.equal((await A.markRead(list[0].id)).ok, true); assert.equal(await N.getUnreadCount("stu"), 1);
    await A.markAllRead(); assert.equal(await N.getUnreadCount("stu"), 0); assert.equal(await N.getUnreadCount("dep"), 1);
  },
  "P1 warden queue: right passes, changes seen, later refreshes nearly free": async () => {
    for (let i = 0; i < 60; i++) pass("q" + i, i % 2 ? "PENDING_SLOT" : "PARENT_VERIFIED", 5, i < 50 ? { studentSnapshot: { name: "S", year: "1", hostelId: i % 3 ? "h1" : "h2" } } : {});
    const W = load("lib/warden/routing.ts"); const q = (s, l) => W.getOutpassesForWarden("dep", s, l);
    const [first, r1] = await cost(() => q("PENDING_SLOT")); const want = () => Object.entries(store).filter(([k, v]) => k.startsWith("outpasses/") && v.status === "PENDING_SLOT" && (v.studentSnapshot.hostelId ?? "h1") === "h1").length;
    assert.equal(first.length, want()); const [, r2] = await cost(() => q("PENDING_SLOT")); assert.ok(r2 <= 4, "refresh cost " + r2); console.log("   first load", r1, "reads; refresh", r2);
    touch("q1", { status: "SLOT_ALLOTTED" }); pass("new", "PENDING_SLOT", 5, { studentSnapshot: { name: "N", year: "1", hostelId: "h1" }, updatedAt: new Date().toISOString() });
    const after = (await q("PENDING_SLOT")).map((o) => o.id); assert.ok(!after.includes("q1") && after.includes("new")); assert.equal(after.length, want());
    assert.equal((await W.getOutpassesForWarden("nobody", "PENDING_SLOT")).length, 0); assert.equal((await q("PARENT_VERIFIED", "chief_warden")).length, 0);
    assert.equal(after.length && (await q("PENDING_SLOT"))[0].studentSnapshot.signatureUrl, undefined);
  },
  "P1 gate page: roster, latest scans and refresh cost": async () => {
    const { start } = load("lib/formatDate.ts").getISTDayRange(); const at = (h) => new Date(Date.parse(start) + h * HOUR).toISOString();
    for (let i = 0; i < 100; i++) pass("t" + i, "PASS_ISSUED", 5, { leavingDateTime: at(1 + i / 10) });
    pass("yest", "PASS_ISSUED", 5, { leavingDateTime: at(-1) }); pass("pend", "PENDING_SLOT", 5, { leavingDateTime: at(2) }); pass("oldret", "CLOSED_COMPLETED", -99, { leavingDateTime: at(-90) });
    const R = load("lib/security/todayRoster.ts"), L = load("lib/outpass/livePasses.ts"); const page = async () => [await R.getTodaysOutpasses(), await L.getRecentGatePasses()];
    const [[roster, recent], r1] = await cost(page); assert.equal(roster.length, 100); assert.deepEqual(recent.map((o) => o.id), ["oldret"]);
    as("sec"); assert.equal((await load("lib/outpass/securityActions.ts").recordGateScan("t5", "exit")).ok, true);
    const [[roster2, recent2], r2] = await cost(page); assert.equal(roster2.find((o) => o.id === "t5").status, "OUT"); assert.equal(recent2[0].id, "t5"); assert.ok(r2 <= 4); console.log("   first load", r1, "reads; refresh", r2);
  },
  "P1 overdue check: few reads, once across servers, nothing missed": async () => {
    for (let i = 0; i < 300; i++) pass("o" + i, "OUT", 30);
    const run = () => fresh("lib/outpass/lifecycle.ts").syncPassLifecycle();
    const [, r1] = await cost(run); const [, r2] = await cost(run); assert.equal(r2, 1, "second server skips");
    store["config/passSync"].checkedAt -= 6 * 60e3; pass("due", "OUT", -1.51); const [, r3] = await cost(run); assert.equal(status("due"), "OVERDUE"); assert.equal(status("o1"), "OUT"); console.log("   daily full check", r1, "reads; usual check", r3);
    pass("odd", "OUT", -40); store["config/passSync"].checkedAt -= 6 * 60e3; await run(); assert.equal(status("odd"), "OUT"); store["config/passSync"].fullCheckAt -= 25 * HOUR; store["config/passSync"].checkedAt -= 6 * 60e3; await run(); assert.equal(status("odd"), "OVERDUE", "daily check catches it");
  },
  "P1 signatures: passes hold an address, old ones move without loss, PDF gets images": async () => {
    const png = (n) => "data:image/png;base64," + Buffer.from(n).toString("base64"); store["users/stu"].signatureUrl = png("stu"); store["users/dep"].signatureUrl = png("dep"); store["users/chief"].signatureUrl = png("chief"); store["users/adm"].signatureUrl = null;
    as("stu"); const r = await load("lib/outpass/studentActions.ts").createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }); assert.equal(r.ok, true, r.error);
    const made = () => store[`outpasses/${r.id}`]; assert.match(made().studentSnapshot.signatureUrl, /^\/api\//); assert.equal(made().studentSnapshot.hostelId, "h1"); assert.match(store["users/stu"].signatureUrl, /^\/api\//);
    const A = load("lib/outpass/wardenActions.ts"); touch(r.id, { status: "PARENT_VERIFIED" }); as("dep"); assert.equal((await A.approveAsDeputyWarden(r.id)).ok, true); as("chief"); assert.equal((await A.approveAsAssociateWarden(r.id)).ok, true); assert.equal(made().status, "PASS_ISSUED"); assert.match(made().deputyWardenApproval.signatureUrl, /signature\/dep_/);
    for (let i = 0; i < 45; i++) pass("old" + i, "CLOSED_COMPLETED", -9, { studentSnapshot: { name: "S", year: "1", signatureUrl: png("stu") }, tutorApproval: null, deputyWardenApproval: { by: "dep", decision: "approved", signatureUrl: png("dep") }, chiefWardenApproval: { by: "chief", decision: "approved", signatureUrl: png("older") } });
    store["users/t"] = { uid: "t", roles: ["tutor"], name: "T", signatureUrl: png("t") };
    const S = load("lib/admin/storage.ts"), { withSignatureImages } = load("lib/signatures.ts"); as("stu"); await assert.rejects(S.getStorageSummary(), Redirect); await assert.rejects(S.moveOldSignatures(), Redirect);
    as("adm"); const before = clone(store["outpasses/old7"]); assert.equal((await S.getStorageSummary()).oldSignatures, 46);
    let n = 0, x; do { x = await S.moveOldSignatures(); assert.equal(x.ok, true); n += x.moved; } while (!x.done); assert.equal(n, 46); assert.equal((await S.getStorageSummary()).oldSignatures, 0);
    assert.doesNotMatch(JSON.stringify(Object.entries(store).filter(([k]) => /^(outpasses|users)\//.test(k))), /data:image/); assert.equal(Object.keys(store).filter((k) => k.startsWith("signatures/")).length, 5);
    assert.deepEqual(await withSignatureImages(clone(store["outpasses/old7"])), before, "images and dates exactly as before"); assert.equal((await withSignatureImages(clone(made()))).chiefWardenApproval.signatureUrl, png("chief"));
    const forged = clone(made()); forged.deputyWardenApproval.signatureUrl = forged.chiefWardenApproval.signatureUrl; assert.equal((await withSignatureImages(forged)).deputyWardenApproval.signatureUrl, ""); forged.deputyWardenApproval.signatureUrl = "http://x/y.png"; assert.equal((await withSignatureImages(forged)).deputyWardenApproval.signatureUrl, "");
    const { GET } = load("app/api/signature/[id]/route.ts"); const id = store["users/dep"].signatureUrl.split("/").pop(); const get = (i, tag) => GET({ headers: new Headers(tag ? { "if-none-match": tag } : {}) }, { params: Promise.resolve({ id: i }) });
    as("dep"); let res = await get(id); assert.equal(res.status, 200); assert.equal(Buffer.from(await res.arrayBuffer()).toString(), "dep"); assert.equal((await get(id, res.headers.get("etag"))).status, 304); as("stu"); assert.equal((await get(id, res.headers.get("etag"))).status, 404); as("dep"); as("stu"); assert.equal((await get(id)).status, 404); as("sec"); assert.equal((await get(id)).status, 404); as(null); assert.equal((await get(id)).status, 401); as("adm"); assert.equal((await get(id)).status, 200); assert.equal((await get("nope")).status, 404);
  },
  "P1 users page: paging, search and hostel filter": async () => {
    for (let i = 0; i < 800; i++) store[`users/s${i}`] = { uid: `s${i}`, roles: ["student"], name: i === 9 ? "RAVI KUMAR" : i === 10 ? "Ravi Shankar" : "Stu " + i, email: `s${i}@x.in`, registerNumber: "71" + String(i).padStart(4, "0"), hostelId: i === 5 ? "typed" : "h1", active: true };
    const A = load("lib/admin/accounts.ts"); let after, seen = [], pages = 0; do { const p = await A.listStudents(after); seen.push(...p.users.map((u) => u.uid)); after = p.nextAfter; pages++; } while (after); assert.equal(new Set(seen).size, 801); assert.equal(seen.length, 801); assert.equal(pages, 33); assert.equal(await A.countStudents(), 801);
    assert.deepEqual((await A.listStaff()).map((u) => u.uid), ["adm", "chief", "dep", "sec"]); assert.deepEqual((await A.searchAccounts("ravi")).map((u) => u.uid).sort(), ["s10", "s9"]); assert.equal((await A.searchAccounts("710005"))[0].uid, "s5"); assert.equal((await A.searchAccounts("S77@X")).length, 1); assert.equal((await A.searchAccounts("  ")).length, 0);
    const hostels = await load("lib/hostels.ts").listHostels(); assert.deepEqual((await A.listStudentsWithoutHostel(hostels)).users.map((u) => u.uid), ["s5"]); assert.equal(await A.countStudentsWithoutHostel(hostels), 1); assert.equal(await A.countStudentsWithoutHostel([]), 0);
    const [, r] = await cost(() => A.listStudents()); console.log("   one page", r, "reads");
  },
  "P1 insights: same numbers, few reads; change marker": async () => {
    for (let i = 0; i < 500; i++) pass("c" + i, "CLOSED_COMPLETED", -9, { studentSnapshot: { hostelName: i % 2 ? "Boys Hostel A" : "Girls Hostel" }, updatedAt: i < 7 ? iso(0) : "2026-01-01T00:00:00.000Z" }); pass("p", "PENDING_SLOT", 5, { studentSnapshot: { hostelName: "BH" } }); pass("v", "OVERDUE", -3, { studentSnapshot: { hostelName: "Boys Hostel A" } });
    as("adm"); store["config/passSync"] = { checkedAt: Date.now(), fullCheckAt: Date.now() }; const [s, r] = await cost(() => load("lib/admin/actions.ts").getInsightsSummary()); console.log("   ", r, "reads for 502 passes");
    assert.deepEqual(s, { activeCount: 2, byStatus: { PENDING_SLOT: 1, OVERDUE: 1, CLOSED_COMPLETED: 500 }, overdueCount: 1, completedThisMonth: 7, byHostel: [{ hostelName: "Boys Hostel A", count: 251 }, { hostelName: "Girls Hostel", count: 250 }, { hostelName: "Other", count: 1 }] });
    mocks["next/server"] = { after: () => {} }; const { GET } = fresh("app/api/changes/route.ts"); const ask = async (q = "") => { const x = await GET({ nextUrl: new URL("http://a/api/changes" + q) }); return [x.status, (await x.json()).version]; };
    const v1 = (await ask("?pass=p"))[1]; touch("v", {}); assert.equal((await ask("?pass=p"))[1], v1); await new Promise((r) => setTimeout(r, 5)); touch("p", {}); const real = Date.now; Date.now = () => real() + 26e3; assert.notEqual((await ask("?pass=p"))[1], v1); Date.now = real; const [, r2] = await cost(async () => { await ask(); await ask(); await ask(); }); assert.ok(r2 <= 2, "shared " + r2); assert.equal((await ask("?pass=a/b"))[1], "");
  },
  "L1 page checks: each page reloads for its own changes only; cheap": async () => {
    mocks["next/server"] = { after: () => {} }; store["config/passSync"] = { checkedAt: Date.now(), fullCheckAt: Date.now() };
    store["users/dep2"] = { uid: "dep2", roles: ["deputy_warden"], name: "D2", active: true }; store["wardenAssignments/9"] = { hostelId: "h2", year: "all", wardenUid: "dep2", level: "deputy_warden" }; store["tutorAssignments/1"] = { tutorUid: "t1", className: "CSE-B", year: "1" }; store["tutorAssignments/2"] = { tutorUid: "t2", className: "X", year: "1" };
    const snap = (h) => ({ isLeave: true, tutorApproval: null, studentSnapshot: { name: "S", year: "1", className: "CSE-B", hostelId: h, floor: "1" } }); pass("a", "PENDING_SLOT", 99, snap("h1")); pass("b", "PENDING_SLOT", 99, snap("h2"));
    const real = Date.now, { GET } = fresh("app/api/changes/route.ts"); let skip = 0; Date.now = () => real() + skip; const ask = async (u, q) => { as(u); return (await (await GET({ nextUrl: new URL("http://a/api/changes?" + q) })).json()).version; };
    const all = async () => { skip += 26e3; return { dep: await ask("dep", "view=warden"), dep2: await ask("dep2", "view=warden"), t1: await ask("t1", "view=leaves"), t2: await ask("t2", "view=leaves"), gate: await ask("sec", "view=gate"), pa: await ask("stu", "pass=a") }; };
    const moved = (x, y) => Object.keys(x).filter((k) => x[k] !== y[k]).join(); const now = () => new Date(real() + skip).toISOString(); const step = async (id, d) => { const v = await all(); Object.assign(store["outpasses/" + id], d, { updatedAt: now() }); return moved(v, await all()); };
    try { let v = await all(); assert.equal(moved(v, await all()), ""); const [, idle] = await cost(all); assert.ok(idle <= 8, "idle " + idle);
      assert.equal(await step("a", { status: "SLOT_ALLOTTED" }), "dep,t1,pa");
      assert.equal(await step("a", { status: "PASS_ISSUED", leavingDateTime: now() }), "dep,t1,gate,pa");
      assert.equal(await step("a", { extensionRequest: { status: "pending" } }), "dep,gate,pa");
      assert.match(await step("b", { status: "OVERDUE" }), /^dep2,t1(,gate)?$/);
      const n1 = await ask("stu", "view=notifications"); await load("lib/notifications.ts").notifyUser("stu", { title: "x", body: "y" }); assert.notEqual(await ask("stu", "view=notifications"), n1); assert.equal(typeof (await ask("dep", "view=bogus")), "string"); console.log("   six open pages, nothing new:", idle, "reads"); } finally { Date.now = real; }
  },
  "L2 warden links: a change on one server counts at once on another": async () => {
    strict = true; const R = "lib/warden/routing.ts", place = { hostelId: "h1", year: "1", floor: "1" }; const other = fresh(R); assert.equal(await other.isWardenResponsibleFor("dep", place, "deputy_warden"), true); const [, r] = await cost(() => other.isWardenResponsibleFor("dep", place, "deputy_warden")); assert.equal(r, 1);
    as("adm"); const S = fresh("lib/admin/setupActions.ts"); assert.equal((await S.deleteWardenAssignment("1")).ok, true); assert.equal(await other.isWardenResponsibleFor("dep", place, "deputy_warden"), false, "removed warden is refused");
    const x = await S.createWardenAssignment({ wardenUid: "dep", hostelId: "h1", year: "all", level: "deputy_warden" }); assert.equal(x.ok, true, x.error); assert.equal(await other.isWardenResponsibleFor("dep", place, "deputy_warden"), true);
  },
  "N1 tutor: an ordinary outpass never involves them": async () => {
    academics(); const M = mods(); as("stu"); const o = (await yes(M.S.createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(9) }))).id; await no(decide(M, "tu", o, "tutor"), /isn't waiting/); as("dep"); await yes(M.A.allotSlots([o], iso(0.5))); await yes(M.A.markVerified(o, "approved")); await yes(M.A.approveAsDeputyWarden(o)); as("chief"); await yes(M.A.approveAsAssociateWarden(o)); assert.equal(status(o), "PASS_ISSUED"); assert.equal(notes("tu").length, 0); as("stu"); assert.match((await M.S.createOutpass({ reason: "x", leavingDateTime: iso(1), enteringDateTimeExpected: iso(2) })).error, /outpass or leave/);
  },
  "N2 times: nothing in the past; the gate holds the leaving time, not the return": async () => {
    live(); const { createOutpass } = load("lib/outpass/studentActions.ts"), A = fresh("lib/outpass/wardenActions.ts"), G = fresh("lib/outpass/securityActions.ts"), E = fresh("lib/outpass/extensionActions.ts"), D = load("lib/formatDate.ts");
    const req = (a, b) => (as("stu"), createOutpass({ reason: "h", isLeave: false, leavingDateTime: a, enteringDateTimeExpected: b }));
    assert.match((await req(iso(-24), iso(5))).error, /already gone/); assert.match((await req(iso(-0.1), iso(5))).error, /already gone/); assert.match((await req("nonsense", iso(5))).error, /invalid/); assert.match((await req(iso(3), iso(2))).error, /after/);
    let r = await req(D.fromInputValue(D.toInputValue()), iso(5)); assert.equal(r.ok, true, "this very minute is fine: " + r.error); const id = r.id;
    r = await req("2030-01-01T17:00+05:30", "2030-01-02T17:00+05:30"); assert.equal(store["outpasses/" + r.id].leavingDateTime, "2030-01-01T11:30:00.000Z");
    as("dep"); r = await A.allotSlots([id], iso(-1)); assert.match(r.error, /already gone/); assert.equal(status(id), "PENDING_SLOT"); assert.match((await A.allotSlots([id], "")).error, /choose/i); assert.equal((await A.allotSlots([id], iso(1))).ok, true);
    pass("SRIT-2026-000001", "PASS_ISSUED", 5, { leavingDateTime: iso(0.05) }); as("sec"); r = await G.recordGateScan("srit-2026-000001", "exit"); assert.equal(r.ok, false); assert.match(r.error, /Too early.*can leave from/); assert.equal(status("SRIT-2026-000001"), "PASS_ISSUED");
    store["outpasses/SRIT-2026-000001"].leavingDateTime = iso(-0.001); assert.equal((await G.recordGateScan("SRIT-2026-000001", "exit")).ok, true); assert.equal((await G.recordGateScan("SRIT-2026-000001", "entry")).ok, true, "back early is fine"); assert.equal(status("SRIT-2026-000001"), "CLOSED_COMPLETED");
    pass("x", "OUT", -2, { extensionRequest: { status: "pending", newEnteringDateTimeExpected: iso(-1), reason: "r" } }); as("dep"); assert.match((await E.decideExtension("x", "approved")).error, /only be declined/); assert.equal((await E.decideExtension("x", "declined")).ok, true);
    assert.equal(D.fromInputValue("2026-12-29T17:00"), "2026-12-29T11:30:00.000Z"); assert.equal(D.dayKey("2026-12-28T19:00:00.000Z"), "2026-12-29"); assert.equal(D.toInputValue(new Date("2026-12-28T19:00:00Z")), "2026-12-29T00:30");
  },
  "N4 one time for many: only the warden's own, waiting ones; everyone told": async () => {
    live(); const A = fresh("lib/outpass/wardenActions.ts"); const s = (h) => ({ name: "S", year: "1", hostelId: h, floor: "1" });
    for (let i = 0; i < 120; i++) pass("p" + i, "PENDING_SLOT", 5, { studentId: "s" + i, studentSnapshot: s("h1") }); pass("gone", "CANCELLED", 5, { studentSnapshot: s("h1") }); pass("other", "PENDING_SLOT", 5, { studentSnapshot: s("h2") });
    const ids = Object.keys(store).filter((k) => k.startsWith("outpasses/")).map((k) => k.slice(10)), at = iso(2); as("dep"); const [r, n] = await cost(() => A.allotSlots([...ids, ids[0], "missing"], at)); assert.deepEqual(r, { ok: true, allotted: 120, skipped: 3 }); console.log("   120 students:", n, "reads");
    assert.equal(status("gone"), "CANCELLED"); assert.equal(status("other"), "PENDING_SLOT"); assert.equal(store["outpasses/p7"].verificationSlotDateTime, at); assert.equal(notes("s7").length, 1); assert.ok(!store["outpasses/missing"]);
    assert.equal((await A.allotSlots(["other"], at)).ok, false); assert.equal((await A.allotSlots([], at)).ok, false); as("stu"); await assert.rejects(A.allotSlots(["other"], at), Redirect);
  },
  "N4b chief approves many: own, waiting ones only; signed; everyone told": async () => {
    live(); const A = fresh("lib/outpass/wardenActions.ts"); const s = (h) => ({ name: "S", year: "1", hostelId: h, floor: "1" });
    for (let i = 0; i < 120; i++) pass("p" + i, "DEPUTY_WARDEN_APPROVED", 5, { studentId: "s" + i, studentSnapshot: s("h1") }); pass("early", "PARENT_VERIFIED", 5, { studentSnapshot: s("h1") }); pass("other", "DEPUTY_WARDEN_APPROVED", 5, { studentSnapshot: s("h-none") });
    const ids = Object.keys(store).filter((k) => k.startsWith("outpasses/")).map((k) => k.slice(10));
    as("dep"); await assert.rejects(A.approveManyAsAssociateWarden(ids), Redirect); assert.equal(status("p1"), "DEPUTY_WARDEN_APPROVED");
    const sig = store["users/chief"].signatureUrl; store["users/chief"].signatureUrl = null; as("chief"); let r = await A.approveManyAsAssociateWarden(ids); assert.match(r.error, /signature/); assert.equal(status("p1"), "DEPUTY_WARDEN_APPROVED"); store["users/chief"].signatureUrl = sig;
    as("chief"); const [q, n] = await cost(() => A.approveManyAsAssociateWarden([...ids, ids[0], "missing"])); assert.deepEqual(q, { ok: true, approved: 120, skipped: 3 }); console.log("   120 approvals:", n, "reads");
    assert.equal(status("early"), "PARENT_VERIFIED"); assert.equal(status("other"), "DEPUTY_WARDEN_APPROVED"); assert.equal(status("p7"), "PASS_ISSUED"); const a = store["outpasses/p7"].chiefWardenApproval; assert.equal(a.by, "chief"); assert.equal(a.decision, "approved"); assert.ok(a.signatureUrl); assert.equal(notes("s7").length, 1);
    assert.match((await A.approveManyAsAssociateWarden(["p7"])).error, /any more/); assert.match((await A.approveManyAsAssociateWarden(["other"])).error, /not assigned/); assert.equal((await A.approveManyAsAssociateWarden([])).ok, false); assert.equal((await A.approveManyAsAssociateWarden(Array.from({ length: 301 }, (_, i) => "z" + i))).ok, false);
  },
  "N4c parent phone: student asks, only their chief or admin decides, old number used until then": async () => {
    live(); const P = fresh("lib/auth/parentPhone.ts"), L = fresh("lib/auth/parentPhoneRequests.ts"), U = fresh("lib/outpass/updateProfile.ts"); const u = store["users/stu"]; u.phone = "9000000001"; u.parentPhone = "9000000002";
    const snap = { name: "S", year: "1", hostelId: "h1", floor: "1", parentPhone: "9000000002" }; for (const [id, st] of [["new", "PENDING_SLOT"], ["slot", "SLOT_ALLOTTED"], ["called", "PARENT_VERIFIED"], ["done", "CLOSED_COMPLETED"]]) pass(id, st, 5, { studentSnapshot: { ...snap } });
    store["wardenAssignments/8"] = { hostelId: "h2", year: "all", wardenUid: "chief2", level: "chief_warden" }; store["users/chief2"] = { uid: "chief2", roles: ["chief_warden"], name: "C2", active: true };
    as("stu"); assert.equal((await U.updateOwnProfile({ name: "Stu", phone: "9000000001", roomNo: "1", parentPhone: "9999999999" })).ok, true); assert.equal(u.parentPhone, "9000000002");
    const no = async (p, re) => assert.match((await p).error ?? "accepted!", re);
    await no(P.requestParentPhoneChange("12"), /valid/); await no(P.requestParentPhoneChange("9000000001"), /different/); await no(P.requestParentPhoneChange("+91 90000 00002"), /already your/);
    assert.equal((await P.requestParentPhoneChange("+91 98765-43210")).ok, true); await no(P.requestParentPhoneChange("9876543210"), /already waiting/); const req = () => store["users/stu"].parentPhoneRequest; assert.equal(req().newPhone, "9876543210"); assert.equal(store["users/stu"].parentPhone, "9000000002"); assert.equal(notes("chief").length, 1); assert.equal(notes("dep").length, 0);
    assert.equal((await L.listPhoneChanges("chief")).length, 1); assert.equal((await L.listPhoneChanges("chief2")).length, 0); assert.equal((await L.listPhoneChanges(null)).length, 1);
    const at = req().requestedAt; for (const w of ["stu", "dep", "sec", null]) { as(w); await assert.rejects(P.decideParentPhoneChange("stu", at, true), Redirect); }
    as("chief2"); await no(P.decideParentPhoneChange("stu", at, true), /not the associate/); as("chief"); await no(P.decideParentPhoneChange("stu", "old", true), /changed since/);
    assert.equal((await P.decideParentPhoneChange("stu", at, false)).ok, true); assert.equal(req().status, "rejected"); assert.equal(store["users/stu"].parentPhone, "9000000002"); await no(P.decideParentPhoneChange("stu", at, true), /changed since/); assert.equal((await L.listPhoneChanges("chief")).length, 0);
    as("stu"); await new Promise((r) => setTimeout(r, 5)); assert.equal((await P.requestParentPhoneChange("9876543210")).ok, true); as("chief"); assert.equal((await P.decideParentPhoneChange("stu", req().requestedAt, true)).ok, true); assert.equal(store["users/stu"].parentPhone, "9876543210"); assert.equal(req(), undefined);
    const on = (id) => store["outpasses/" + id].studentSnapshot.parentPhone; assert.deepEqual(["new", "slot", "called", "done"].map(on), ["9876543210", "9876543210", "9000000002", "9000000002"]);
    delete store["wardenAssignments/2"]; as("stu"); assert.equal((await P.requestParentPhoneChange("9876543211")).ok, true); assert.equal(notes("adm").length, 1); as("adm"); assert.equal((await P.decideParentPhoneChange("stu", req().requestedAt, true)).ok, true); store["users/stu"].approval = { status: "waiting" }; as("stu"); await no(P.requestParentPhoneChange("9876543219"), /approved/);
  },
  "N5 substitute: only them during the leave, only the warden after": async () => {
    live(); const L = fresh("lib/warden/leaveActions.ts"), A = fresh("lib/outpass/wardenActions.ts"), R = load("lib/warden/routing.ts"), { getPassAccess } = fresh("lib/outpass/passAccess.ts");
    const dep = (u) => { store["users/" + u] = { uid: u, roles: ["deputy_warden"], name: u.toUpperCase(), active: true, signatureUrl: "s" }; }; dep("b"); dep("c"); store["wardenAssignments/8"] = { hostelId: "h2", year: "all", wardenUid: "b", level: "deputy_warden" };
    const sn = { name: "S", year: "1", hostelId: "h1", floor: "1" }; pass("p", "PENDING_SLOT", 5, { studentSnapshot: sn }); const q = async (u) => (await R.getOutpassesForWarden(u, "PENDING_SLOT")).length;
    const mk = (x = {}) => L.createWardenLeave({ wardenUid: "dep", substituteUid: "b", startsAt: iso(0), endsAt: iso(48), ...x }); as("dep");
    for (const [x, e] of [[{ substituteUid: "dep" }, /someone else/], [{ substituteUid: "chief" }, /same warden role/], [{ startsAt: iso(-3) }, /already gone/], [{ endsAt: iso(-1) }, /after the start/], [{ endsAt: "" }, /leave ends/], [{ wardenUid: "b", substituteUid: "c" }, /yourself/]]) { const r = await mk(x); assert.equal(r.ok, false); assert.match(r.error, e); }
    let r = await mk(); assert.equal(r.ok, true, r.error); assert.deepEqual([await q("dep"), await q("b")], [0, 1]); assert.equal(notes("b").length, 1); assert.deepEqual(await R.getDeputyBlocks("dep"), []); assert.deepEqual((await R.getDeputyBlocks("b")).sort(), ["h1", "h2"]);
    assert.match((await getPassAccess(store["users/dep"], { ...store["outpasses/p"], id: "p" })).refusal, /B is handling/); r = await A.allotSlots(["p"], iso(1)); assert.equal(r.ok, false); assert.match(r.error, /right now/);
    assert.match((await mk({ substituteUid: "c", startsAt: iso(5) })).error, /already a substitute/); as("b"); assert.match((await mk({ wardenUid: "b", substituteUid: "dep" })).error, /away during/); assert.equal((await A.allotSlots(["p"], iso(1))).ok, true);
    r = await mk({ wardenUid: "b", substituteUid: "c" }); assert.equal(r.ok, true, r.error); pass("p2", "PENDING_SLOT", 5, { studentSnapshot: sn }); touch("p2", {}); assert.deepEqual([await q("dep"), await q("b"), await q("c")], [0, 0, 1], "passed on when the substitute goes away too");
    const key = (w) => Object.keys(store).find((k) => k.startsWith("wardenLeaves/") && store[k].wardenUid === w && store[k].endsAt > iso(0)); as("c"); assert.equal((await L.endWardenLeave(key("dep").split("/")[1])).ok, false); as("b"); assert.equal((await L.endWardenLeave(key("b").split("/")[1])).ok, true); assert.deepEqual([await q("dep"), await q("b")], [0, 1]);
    const real = Date.now, RealDate = Date; try { const skip = 49 * HOUR; global.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [real() + skip])); } static now() { return real() + skip; } }; assert.deepEqual([await q("dep"), await q("b")], [1, 0], "returns by itself"); as("dep"); r = await A.allotSlots(["p2"], new Date(Date.now() + HOUR).toISOString()); assert.equal(r.ok, true, r.error); } finally { global.Date = RealDate; }
    as("adm"); r = await mk({ wardenUid: "chief", substituteUid: "b" }); assert.match(r.error, /same warden role/); store["users/ch2"] = { uid: "ch2", roles: ["chief_warden"], name: "Ch2", active: false }; assert.match((await mk({ wardenUid: "chief", substituteUid: "ch2" })).error, /isn't active/); store["users/ch2"].active = true; r = await mk({ wardenUid: "chief", substituteUid: "ch2", startsAt: iso(3), endsAt: iso(5) }); assert.equal(r.ok, true, r.error); assert.equal(notes("chief").length, 1); assert.deepEqual(await R.getWardenUidsFor({ hostelId: "h1", year: "1", floor: "1" }, "chief_warden"), ["chief"], "not before it starts");
    const k = key("chief"); assert.equal((await L.endWardenLeave(k.split("/")[1])).ok, true); assert.ok(!store[k]); as("stu"); await assert.rejects(mk(), Redirect);
  },
  "N6 scan and search: right people, right buttons, nothing leaked": async () => {
    live(); const C = fresh("lib/outpass/staffScan.ts"), { getPassAccess } = fresh("lib/outpass/passAccess.ts"); const u = (id, role) => { store["users/" + id] = { uid: id, roles: [role], name: id, active: true }; }; u("dep2", "deputy_warden"); u("pr", "print_shop"); u("tu", "tutor"); store["wardenAssignments/7"] = { hostelId: "h2", year: "all", wardenUid: "dep2", level: "deputy_warden" }; store["tutorAssignments/1"] = { tutorUid: "tu", className: "CSE-B", year: "1" };
    const y = new Date().getFullYear(), code = "SRIT-" + y + "-000482"; pass("d1", "PENDING_SLOT", 5, { passCode: code, studentSnapshot: { name: "Arun Kumar", registerNumber: "1", year: "1", className: "CSE-B", hostelId: "h1", floor: "1", parentPhone: "9" } }); const p = () => ({ ...store["outpasses/d1"], id: "d1" });
    as("dep"); let r = await C.locateOutpassForStaff(" " + code.toLowerCase() + " "); assert.equal(r.redirectUrl, "/staff/pass/d1"); assert.equal((await C.locateOutpassForStaff("a/b/c")).ok, false); as("dep2"); r = await C.locateOutpassForStaff(code); assert.equal(r.ok, false); assert.match(r.error, /isn't assigned/); as("stu"); await assert.rejects(C.locateOutpassForStaff(code), Redirect); await assert.rejects(C.searchPasses("482"), Redirect);
    as("dep"); for (const t of ["482", code, "1".padStart(2, "0") && "arun", "Kumar"]) { r = await C.searchPasses(t); assert.equal(r.ok, true, t + r.error); assert.equal(r.passes[0].id, "d1"); } store["users/stu"].registerNumber = "71402"; r = await C.searchPasses("71402"); assert.equal(r.passes[0].id, "d1"); assert.equal((await C.searchPasses("zzzz")).ok, false); as("dep2"); assert.match((await C.searchPasses("arun")).error, /isn't assigned/);
    const at = async (uid, st, x = {}) => { Object.assign(store["outpasses/d1"], { status: st }, x); const a = await getPassAccess(store["users/" + uid], p()); return [!!a.refusal, a.actions.join(), a.showParentPhone].join("|"); };
    assert.equal(await at("dep", "PENDING_SLOT"), "false|slot|true"); assert.equal(await at("chief", "SLOT_ALLOTTED"), "false|verify|true"); assert.equal(await at("chief", "PARENT_VERIFIED"), "false||true"); assert.equal(await at("dep", "PARENT_VERIFIED"), "false|deputy|true"); assert.equal(await at("dep", "DEPUTY_WARDEN_APPROVED"), "false||true"); assert.equal(await at("chief", "DEPUTY_WARDEN_APPROVED"), "false|associate|true");
    assert.equal(await at("sec", "PASS_ISSUED"), "false|exit|false"); assert.equal(await at("sec", "OVERDUE"), "false|entry|false"); assert.equal(await at("pr", "PASS_ISSUED"), "true||false"); assert.equal(await at("pr", "PASS_ISSUED", { printRequest: { status: "requested" } }), "false|printed|false"); assert.equal(await at("adm", "PENDING_SLOT"), "false|slot,override|true"); assert.equal(await at("tu", "PENDING_SLOT"), "false||true"); assert.equal(await at("dep", "CANCELLED"), "false||true");
  },
  "T1 floors: request reaches only that floor's deputy, others can't act": async () => {
    store["hostels/h1"].floors = ["Ground", "1", "2"]; for (const d of ["depA", "depB"]) store["users/" + d] = { uid: d, roles: ["deputy_warden"], name: d, active: true, signatureUrl: "data:image/png;base64,AA" };
    delete store["wardenAssignments/1"]; store["wardenAssignments/a"] = { hostelId: "h1", year: "all", wardenUid: "depA", level: "deputy_warden", floors: ["Ground", "1"] }; store["wardenAssignments/b"] = { hostelId: "h1", year: "all", wardenUid: "depB", level: "deputy_warden", floors: ["2"] };
    const S = load("lib/outpass/studentActions.ts"), A = load("lib/outpass/wardenActions.ts"), q = async (u, l) => { live(); return (await load("lib/warden/routing.ts").getOutpassesForWarden(u, "PENDING_SLOT", l)).length; };
    const req = () => S.createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) });
    as("stu"); const r = await req(); assert.equal(r.ok, true, r.error); assert.deepEqual(["depA", "depB", "chief"].map((u) => notes(u).length), [1, 0, 0]); assert.deepEqual([await q("depA"), await q("depB"), await q("chief"), await q("chief", "deputy_warden")], [1, 0, 1, 0]);
    as("depB"); let x = await A.allotSlots([r.id], iso(1)); assert.equal(x.ok, false); assert.match(x.error, /floor/); as("depA"); { const z = await A.allotSlots([r.id], iso(1)); assert.equal(z.ok, true, z.error); };
    touch(r.id, { status: "PARENT_VERIFIED" }); as("depB"); assert.equal((await A.approveAsDeputyWarden(r.id)).ok, false); as("depA"); x = await A.approveAsDeputyWarden(r.id); assert.equal(x.ok, true, x.error);
    // nobody covers the floor (unassigned, or typed by hand long ago): every deputy of the block
    store["users/stu"].floor = "First flr"; as("stu"); const r2 = await req(); assert.equal(r2.ok, true, r2.error); assert.deepEqual([await q("depA"), await q("depB")], [1, 1]); as("depB"); assert.equal((await A.allotSlots([r2.id], iso(1))).ok, true);
    // spelling differences still match; a year-limited floor deputy only gets that year
    const { wardensFor, yearsWithoutWarden } = load("lib/warden/coverage.ts"), list = [{ hostelId: "h1", level: "deputy_warden", year: "2", wardenUid: "y2", floors: ["Ground"] }, { hostelId: "h1", level: "deputy_warden", year: "all", wardenUid: "whole" }, { hostelId: "h2", level: "deputy_warden", year: "all", wardenUid: "other", floors: ["Ground"] }];
    assert.deepEqual(wardensFor(list, { hostelId: "h1", year: "2", floor: " ground " }, "deputy_warden"), ["y2", "whole"]); assert.deepEqual(wardensFor(list, { hostelId: "h1", year: "1", floor: "Ground" }, "deputy_warden"), ["whole"]); assert.deepEqual(wardensFor(list, { hostelId: "h1", year: "1", floor: undefined }, "chief_warden"), []);
    assert.deepEqual(yearsWithoutWarden(list.slice(0, 1)), ["1", "3", "4"]); assert.deepEqual(yearsWithoutWarden(list), []);
  },
  "T1 blocks, floors and warden links: admin only, no duplicates, no unsafe removal": async () => {
    const A = load("lib/admin/setupActions.ts"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
    for (const u of ["stu", "dep", "chief", null]) { as(u); await assert.rejects(A.createHostel({ name: "X", type: "boys" }), Redirect); await assert.rejects(A.addFloors("h1", "1"), Redirect); await assert.rejects(A.setStudentPlace({ uid: "stu", hostelId: "h2" }), Redirect); await assert.rejects(A.createWardenAssignment({}), Redirect); await assert.rejects(A.createDepartment({ name: "X", classes: "Y" }), Redirect); }
    as("adm"); await no(A.createHostel({ name: " boys  hostel a", type: "boys" }), /exists/); await no(A.createHostel({ name: "  ", type: "boys" }), /name/); const { id } = await yes(A.createHostel({ name: "Block C", type: "boys", floors: "Ground, 1,, 1 , GROUND,2" })); assert.deepEqual(store["hostels/" + id].floors, ["Ground", "1", "2"]);
    await yes(A.addFloors("h1", "Ground, 1, 2")); await yes(A.addFloors("h1", "2, 3")); assert.deepEqual(store["hostels/h1"].floors, ["Ground", "1", "2", "3"]); await no(A.addFloors("h1", " , "), /least one/); await no(A.addFloors("gone", "1"), /no longer/);
    const w = (x) => A.createWardenAssignment({ wardenUid: "dep", hostelId: id, year: "all", level: "deputy_warden", ...x });
    await no(w({ floors: ["9"] }), /no floor/); await no(w({ level: "chief_warden" }), /role/); await no(w({ wardenUid: "chief", level: "chief_warden", floors: ["1"] }), /whole block/); await yes(w({ floors: ["1"] })); await yes(w({ floors: ["2"] })); await no(w({ floors: ["1", "Ground"], year: "3" }), /already/); await no(w({}), /already/); await yes(w({ wardenUid: "chief", level: "chief_warden" }));
    await no(A.removeFloor("h1", "1"), /1 student is/); await no(A.removeFloor(id, "1"), /deputy/); await yes(A.removeFloor(id, "Ground")); assert.deepEqual(store["hostels/" + id].floors, ["1", "2"]);
    await no(A.deleteHostel("h1"), /1 student is/); await no(A.deleteHostel(id), /assignments/); for (const k of Object.keys(store).filter((k) => k.startsWith("wardenAssignments/") && store[k].hostelId === id)) await yes(A.deleteWardenAssignment(k.split("/")[1])); await yes(A.deleteHostel(id)); assert.equal(store["hostels/" + id], undefined);
  },
  "T1 departments, classes and tutors": async () => {
    const A = load("lib/admin/setupActions.ts"), S = load("lib/admin/actions.ts"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
    store["users/tut"] = { uid: "tut", roles: ["tutor"], name: "T", active: true }; as("adm");
    const { id } = await yes(A.createDepartment({ name: "CSE", classes: "CSE A, CSE-B" })); await no(A.createDepartment({ name: "cse", classes: "Z" }), /exists/); await no(A.createDepartment({ name: "IT", classes: "cse a" }), /already in CSE/); await no(A.createDepartment({ name: "IT", classes: "" }), /least one/); const it = (await yes(A.createDepartment({ name: "IT", classes: "IT A" }))).id; await no(A.addClasses(it, "CSE-B"), /already/); await yes(A.addClasses(it, "IT B"));
    await no(A.createTutorAssignment({ tutorUid: "tut", className: "CSE Z", year: "1" }), /list/); await yes(A.createTutorAssignment({ tutorUid: "tut", className: " cse a ", year: "1" })); assert.ok(Object.values(store).some((v) => v.tutorUid === "tut" && v.className === "CSE A")); await no(A.createTutorAssignment({ tutorUid: "tut", className: "CSE A", year: "1" }), /already/); await yes(A.createTutorAssignment({ tutorUid: "tut", className: "CSE A", year: "2" }));
    await no(A.removeClass(id, "CSE A"), /tutor/); await no(A.removeClass(id, "CSE-B"), /1 student is/); await no(A.deleteDepartment(id), /first/); await yes(A.removeClass(it, "IT B")); await yes(A.deleteDepartment(it)); assert.equal(store["departments/" + it], undefined);
    await no(S.createStaffInvite({ email: "n@x.in", roles: ["tutor"], tutorClasses: [{ className: "Nope", year: "1" }] }), /class list/); await yes(S.createStaffInvite({ email: "n@x.in", roles: ["tutor"], tutorClasses: [{ className: "cse-b", year: "1" }] })); assert.equal(store["staffInvites/n@x.in"].tutorClasses[0].className, "CSE-B");
  },
  "T1 student's place: moves waiting requests, fixes old profiles one part at a time": async () => {
    const A = load("lib/admin/setupActions.ts"); store["hostels/h1"].floors = ["Ground", "1"]; store["hostels/h2"].floors = ["1", "2"]; store["departments/d"] = { name: "CSE", classes: ["CSE A"] };
    pass("open", "PENDING_SLOT", 5); pass("shut", "CANCELLED", 5); as("adm"); const set = (x) => A.setStudentPlace({ uid: "stu", hostelId: "h1", floor: "1", className: "CSE-B", ...x });
    let r = await set({ floor: "9" }); assert.equal(r.ok, false); r = await set({ hostelId: "h2", floor: "" }); assert.equal(r.ok, false); r = await set({ className: "Nope" }); assert.equal(r.ok, false); assert.equal(store["users/stu"].floor, "1");
    r = await set({ floor: "ground" }); assert.equal(r.ok, true, r.error); assert.equal(store["users/stu"].floor, "Ground"); assert.equal(store["users/stu"].className, "CSE-B", "old typed class kept"); assert.equal(store["outpasses/open"].studentSnapshot.floor, "Ground"); assert.equal(store["outpasses/shut"].studentSnapshot.floor, undefined);
    r = await set({ hostelId: "h2", floor: "2", className: "CSE A" }); assert.equal(r.ok, true, r.error); const s = store["outpasses/open"].studentSnapshot; assert.deepEqual([s.hostelName, s.floor, s.className], ["Girls Hostel", "2", "CSE A"]); assert.equal((await A.setStudentPlace({ uid: "dep", hostelId: "h1" })).ok, false);
    as("stu"); const P = await load("lib/outpass/updateProfile.ts").updateOwnProfile({ name: "Stu", phone: "98765", roomNo: "7", floor: "1", hostelId: "h1", className: "X" }); assert.equal(P.ok, true); assert.deepEqual([store["users/stu"].roomNo, store["users/stu"].floor, store["users/stu"].hostelId, store["users/stu"].className], ["7", "2", "h2", "CSE A"], "student can't move themselves");
  },
  "T1 sign-up: floor and class must be on the lists, once there are lists": async () => {
    const { completeStudentOnboarding } = load("lib/auth/studentOnboarding.ts"); const form = (x) => completeStudentOnboarding({ registerNumber: "R" + session, personalEmail: session + "@gmail.com", name: "New", phone: "9876543210", className: "cse a", year: "1", hostelId: "h1", roomNo: "1", floor: "ground", parentPhone: "9876543211", ...x });
    placed("n0"); assert.equal((await form()).ok, true); assert.equal(store["users/n0"].floor, "ground");
    store["hostels/h1"].floors = ["Ground"]; store["departments/d"] = { name: "CSE", classes: ["CSE A"] }; placed("n1"); assert.match((await form({ floor: "7" })).error, /floor/); assert.match((await form({ className: "ME" })).error, /class/); assert.equal(store["users/n1"], undefined); assert.equal((await form()).ok, true); assert.deepEqual([store["users/n1"].floor, store["users/n1"].className], ["Ground", "CSE A"]);
  },
  "T2 creating codes: roles, own block, limits, format": async () => {
    const A = load("lib/admin/accessCodeActions.ts"), mk = (x) => A.createAccessCode({ hostelId: "h1", minutes: 30, maxStudents: 20, ...x }), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
    for (const u of ["stu", "chief", "sec", null]) { as(u); await assert.rejects(mk(), Redirect); await assert.rejects(A.stopAccessCode("AAAAAA"), Redirect); }
    for (const u of ["dep", "stu", null]) { as(u); await assert.rejects(A.updateCodeLimits({}), Redirect); }
    as("dep"); const { code: c } = await yes(mk()); assert.match(c, /^[2-9A-HJKMNP-Z]{6}$/); const d = store["accessCodes/" + c]; assert.equal(Math.round((Date.parse(d.expiresAt) - Date.parse(d.createdAt)) / 6e4), 30); assert.deepEqual([d.createdBy, d.hostelId, d.maxStudents], ["dep", "h1", 20]);
    await yes(mk({ minutes: 1440, maxStudents: 50 })); await no(mk({ minutes: 1441 }), /24 hours/); await no(mk({ maxStudents: 51 }), /50 students/); await no(mk({ maxStudents: null }), /50 students/); await no(mk({ hostelId: "h2" }), /own block/); await no(mk({ hostelId: null }), /own block/); for (const m of [0, -5, 1.5, NaN]) await no(mk({ minutes: m }), /how long/); await no(mk({ maxStudents: 0 }), /how many/);
    store["wardenAssignments/9"] = { hostelId: "h2", year: "all", wardenUid: "dep", level: "chief_warden" }; await no(mk({ hostelId: "h2" }), /own block/);
    as("adm"); const all = (await yes(mk({ hostelId: null, maxStudents: null, minutes: 43200 }))).code; await no(mk({ minutes: 43201 }), /30 days/); await no(mk({ hostelId: "zz" }), /no longer/);
    const L = { startMinutes: 30, startStudents: 20, deputyMaxHours: 2, deputyMaxStudents: 25, adminMaxDays: 5 }; await no(A.updateCodeLimits({ ...L, startMinutes: 121 }), /usual time/); await no(A.updateCodeLimits({ ...L, startStudents: 26 }), /usual number/); await no(A.updateCodeLimits({ ...L, deputyMaxHours: 121 }), /longer time/); await no(A.updateCodeLimits({ ...L, adminMaxDays: 0 }), /admins/); await yes(A.updateCodeLimits(L));
    await no(mk({ minutes: 5 * 1440 + 1 }), /5 days/); as("dep"); await no(mk({ minutes: 121 }), /2 hours/); await no(mk({ maxStudents: 26 }), /25/);
    await no(A.stopAccessCode(all), /only stop/); await yes(A.stopAccessCode(c)); assert.ok(store["accessCodes/" + c].stoppedAt); as("adm"); await yes(A.stopAccessCode(all)); await no(A.stopAccessCode("ZZZZZZ"), /only stop/);
    const S = load("lib/auth/accessCodeStore.ts"); const mine = await S.listAccessCodes({ uid: "dep", roles: ["deputy_warden"] }); assert.equal(mine.length, 2); assert.equal((await S.listAccessCodes({ uid: "adm", roles: ["admin"] })).length, 3);
  },
  "T2 signing up needs a working code, whatever is tampered with": async () => {
    const O = load("lib/auth/studentOnboarding.ts"), form = (x) => O.completeStudentOnboarding({ registerNumber: "R" + session, personalEmail: session + "@gmail.com", name: "New", phone: "9876543210", className: "A", year: "1", hostelId: "h1", roomNo: "1", floor: "1", parentPhone: "9876543211", ...x }), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); };
    code("K7M4QX", { hostelId: "h1", maxStudents: 1 }); code("DEADAA", { expiresAt: iso(-1) }); code("STPPED", { stoppedAt: iso(0) });
    await no(O.checkAccessCode("hello"), /isn't right/); await no(O.checkAccessCode("222222"), /isn't right/); await no(O.checkAccessCode("deadaa"), /expired/); await no(O.checkAccessCode("STPPED"), /stopped/); assert.equal((await O.checkAccessCode(" k7m-4qx ")).ok, true); const [, garbage] = await cost(() => O.checkAccessCode("a/b/../c")); assert.equal(garbage, 0);
    await no(O.startStudentOnboarding("n1", ""), /isn't right/); await no(O.startStudentOnboarding("n1"), /isn't right/); await no(O.startStudentOnboarding("n1", "DEADAA"), /expired/); as("n1"); await no(form(), /access code/); assert.equal(store["users/n1"], undefined);
    verified = false; await no(O.startStudentOnboarding("n1", "K7M4QX"), /college email/); verified = true;
    assert.deepEqual(await O.startStudentOnboarding("stu", ""), { ok: true, status: "existing" });
    assert.equal((await O.startStudentOnboarding("n1", "k7m-4qx")).status, "new"); await no(O.startStudentOnboarding("n2", "K7M4QX"), /limit/); jar["access-code"] = "K7M4QX"; as("n2"); await no(form(), /run out/); assert.equal(store["users/n2"], undefined);
    as("n1"); await no(form({ hostelId: "h2" }), /different/); assert.equal((await O.startStudentOnboarding("n1", "K7M4QX")).ok, true, "same student can come back"); assert.equal(store["accessCodes/K7M4QX"].students.length, 1);
    verified = false; await no(form(), /college email/); verified = true; assert.equal((await form()).ok, true); const s = store["accessCodes/K7M4QX"].students[0]; assert.ok(s.finishedAt); assert.deepEqual([s.name, s.registerNumber, claims.n1.roles[0], store["users/n1"].email], ["New", "RN1", "student", "n1@sritcbe.ac.in"]); await no(form(), /already/); await no(O.checkAccessCode("K7M4QX"), /limit/);
  },
  "T2 places: held 30 minutes past expiry, freed if unfinished, stop is final": async () => {
    const O = load("lib/auth/studentOnboarding.ts"), form = () => O.completeStudentOnboarding({ registerNumber: "R" + session, personalEmail: session + "@gmail.com", name: "New", phone: "9876543210", className: "A", year: "1", hostelId: "h1", roomNo: "1", floor: "1", parentPhone: "9876543211" }), C = "AAAAAA", me = (uid, min) => ({ uid, name: uid, email: uid, startedAt: iso(-min / 60), finishedAt: null });
    jar["access-code"] = C;
    code(C, { expiresAt: iso(-0.1), students: [me("a", 20)] }); as("a"); assert.equal((await O.checkAccessCode(C)).ok, true); assert.equal((await O.startStudentOnboarding("a", C)).ok, true); assert.equal(Math.round((Date.now() - Date.parse(store["accessCodes/" + C].students[0].startedAt)) / 6e4), 20, "can't extend an expired code"); assert.equal((await O.startStudentOnboarding("b", C)).ok, false); assert.equal((await form()).ok, true, "finishes after expiry");
    code(C, { expiresAt: iso(-0.1), students: [me("c", 31)] }); as("c"); assert.match((await form()).error, /run out/);
    code(C, { students: [me("c", 31)] }); assert.equal((await form()).ok, true, "slow, but the code is still open");
    code(C, { maxStudents: 1, students: [me("d", 31)] }); assert.equal((await O.startStudentOnboarding("e", C)).ok, true, "abandoned place is freed"); as("d"); assert.match((await form()).error, /run out/);
    code(C, { stoppedAt: iso(0), students: [me("f", 1)] }); as("f"); assert.match((await form()).error, /stopped/); assert.equal((await O.startStudentOnboarding("f", C)).ok, false); assert.equal(store["users/f"], undefined);
  },
  "T3 sign-up waits: details cleaned, wardens told, nothing usable before approval": async () => {
    const O = load("lib/auth/studentOnboarding.ts"), form = (x) => O.completeStudentOnboarding({ registerNumber: " 71 77cs9 ", personalEmail: " Kid@Gmail.com ", name: " New   Kid ", phone: "+91 98765-43210", parentPhone: "09876543211", className: "CSE-B", year: "1", hostelId: "h1", roomNo: "12", floor: "1", ...x }), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); };
    placed("n1"); await no(form({ personalEmail: "" }), /personal email/); await no(form({ personalEmail: "x@sritcbe.ac.in" }), /not the/); await no(form({ personalEmail: "nope" }), /valid personal/); await no(form({ parentPhone: "9876543210" }), /different/); await no(form({ phone: "12345" }), /valid phone/); await no(form({ year: "" }), /year/); await no(form({ registerNumber: "1" }), /register number/); await no(form({ name: "<b>".repeat(60) }), /long/);
    store["users/adm"].email = "boss@gmail.com"; await no(form({ personalEmail: "boss@gmail.com" }), /belongs/); store["personalEmails/taken@gmail.com"] = { uid: "stu" }; await no(form({ personalEmail: "taken@gmail.com" }), /belongs/); assert.equal(store["users/n1"], undefined); assert.equal(store["accessCodes/AAAAAA"].students[0].finishedAt, null);
    const r = await form({ roles: ["admin"], approval: null, active: true, approvedBy: "x" }); assert.equal(r.ok, true, r.error); const u = store["users/n1"]; assert.deepEqual([u.registerNumber, u.name, u.phone, u.parentPhone, u.personalEmail, u.approval.status, u.roles[0], u.approvedBy], ["7177CS9", "New Kid", "9876543210", "9876543211", "kid@gmail.com", "waiting", "student", undefined]); assert.deepEqual(store["personalEmails/kid@gmail.com"], { uid: "n1" });
    assert.equal(notes("dep").length, 1); assert.equal(notes("dep")[0].url, "/staff/students"); assert.equal(notes("adm").length, 0);
    const req = () => load("lib/outpass/studentActions.ts").createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }); u.signatureUrl = "data:image/png;base64,AA"; await no(req(), /approved before/); await no(load("lib/outpass/updateProfile.ts").updateOwnProfile({ name: "Z", phone: "9876543210", parentPhone: "111" }), /once your account/); assert.equal(u.parentPhone, "9876543211");
    placed("n2"); await no(form({ personalEmail: "b@gmail.com" }), /register number/); await no(form({ registerNumber: "9" }), /belongs/); delete store["wardenAssignments/1"]; assert.equal((await form({ registerNumber: "9", personalEmail: "b@gmail.com" })).ok, true); assert.equal(notes("adm").length, 1, "no deputy: admin is told");
    const { resolveLoginEmail } = load("lib/auth/resolveLoginEmail.ts"); for (const id of ["7177cs9", "kid@gmail.com", "9876543210"]) assert.equal((await resolveLoginEmail(id)).email, "n1@sritcbe.ac.in", id);
  },
  "T3 approve, reject, send again: right people only, never on stale details": async () => {
    const A = load("lib/admin/studentActions.ts"), O = load("lib/auth/studentOnboarding.ts"), S = load("lib/auth/studentApproval.ts"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); };
    const kid = (uid, x = {}) => (store["users/" + uid] = { uid, roles: ["student"], name: uid, email: uid + "@sritcbe.ac.in", active: true, signatureUrl: "data:image/png;base64,AA", hostelId: "h1", registerNumber: uid.toUpperCase(), className: "CSE-B", year: "1", roomNo: "1", floor: "1", phone: "9876543210", parentPhone: "9876543211", personalEmail: uid + "@gmail.com", approval: { status: "waiting", submittedAt: "T1" }, ...x });
    kid("a"); kid("b", { hostelId: "h2" }); kid("off", { active: false }); store["users/depG"] = { uid: "depG", roles: ["deputy_warden"], name: "G", active: true }; store["wardenAssignments/7"] = { hostelId: "h2", year: "all", wardenUid: "depG", level: "deputy_warden" }; store["users/new"] = { uid: "new", roles: ["deputy_warden"], name: "N", active: true };
    for (const u of ["a", "stu", "chief", "sec", null]) { as(u); await assert.rejects(A.approveStudent("a", "T1"), Redirect); await assert.rejects(A.rejectStudent("a", "T1", "x"), Redirect); await assert.rejects(A.correctStudent("a", {}), Redirect); }
    const ids = async (u) => (await S.listWaitingStudents(await S.getManagedBlockIds(store["users/" + u]))).students.map((s) => s.uid); assert.deepEqual([await ids("dep"), await ids("depG"), await ids("adm"), await ids("new")], [["a"], ["b"], ["a", "b"], []]);
    as("depG"); await no(A.approveStudent("a", "T1"), /own block/); await no(A.rejectStudent("a", "T1", "x"), /own block/); as("dep"); await no(A.approveStudent("a", "T0"), /changed/); await no(A.rejectStudent("a", "T1", "  "), /what to correct/); await no(A.approveStudent("stu", "T1"), /changed/); await no(A.approveStudent("ghost", "T1"), /no longer/); await no(A.approveStudent("", "T1"), /./);
    await yes(A.rejectStudent("a", "T1", "Parent number is wrong")); assert.deepEqual(store["users/a"].approval, { status: "rejected", submittedAt: "T1", reason: "Parent number is wrong" }); assert.equal(notes("a")[0].body, "Parent number is wrong"); await no(A.approveStudent("a", "T1"), /changed/); assert.deepEqual(await ids("dep"), []);
    const again = (x) => O.resubmitStudentDetails({ ...store["users/a"], parentPhone: "9000000001", personalEmail: "a2@gmail.com", ...x }); store["personalEmails/a@gmail.com"] = { uid: "a" }; as("a"); await no(again({ floor: "" }), /floor/); await yes(again()); const w = store["users/a"]; assert.deepEqual([w.parentPhone, w.approval.status, w.approval.reason, w.personalEmail, store["personalEmails/a@gmail.com"], store["personalEmails/a2@gmail.com"].uid], ["9000000001", "waiting", undefined, "a2@gmail.com", undefined, "a"]); await no(again(), /already been sent/); as("stu"); await no(O.resubmitStudentDetails({ ...store["users/a"], registerNumber: "1", personalEmail: "s@gmail.com" }), /already been sent/); as("dep"); await no(A.approveStudent("a", "T1"), /changed/);
    await yes(A.approveStudent("a", w.approval.submittedAt)); assert.deepEqual([w.approval, w.approvedBy], [undefined, "dep"]); as("a"); const r = await load("lib/outpass/studentActions.ts").createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }); assert.equal(r.ok, true, r.error); as("adm"); await yes(A.approveStudent("b", "T1"));
  },
  "T3 corrections: own block, moves only where allowed, open requests follow": async () => {
    const A = load("lib/admin/studentActions.ts"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); };
    store["hostels/h1"].floors = ["Ground", "1"]; store["departments/d"] = { name: "CSE", classes: ["CSE A"] }; pass("open", "PENDING_SLOT", 5); pass("shut", "CANCELLED", 5); const d = (x) => ({ registerNumber: "1", name: "Stu", phone: "9876543210", parentPhone: "9876543211", className: "CSE A", year: "2", hostelId: "h1", floor: "Ground", roomNo: "5", personalEmail: "", ...x });
    as("dep"); await yes(A.correctStudent("stu", d())); const s = store["outpasses/open"].studentSnapshot; assert.deepEqual([s.floor, s.year, s.className, s.parentPhone, s.hostelName, s.hostelId], ["Ground", "2", "CSE A", "9876543211", "Boys Hostel A", "h1"]); assert.equal(store["outpasses/shut"].studentSnapshot.year, "1"); assert.equal("personalEmail" in store["users/stu"], false); assert.equal(store["users/stu"].approval, undefined);
    await no(A.correctStudent("stu", d({ hostelId: "h2", floor: "1" })), /Only the admin/); await no(A.correctStudent("stu", d({ floor: "7" })), /floor/); await no(A.correctStudent("adm", d({ registerNumber: "5" })), /Only a student/); store["users/stu"].hostelId = "h2"; await no(A.correctStudent("stu", d()), /own block/);
    as("adm"); await yes(A.correctStudent("stu", d({ hostelId: "h1", personalEmail: "s@gmail.com" }))); assert.equal(store["personalEmails/s@gmail.com"].uid, "stu"); await yes(A.correctStudent("stu", d({ hostelId: "h1" }))); assert.equal(store["personalEmails/s@gmail.com"], undefined);
    store["users/stu"].approval = { status: "waiting", submittedAt: "T" }; store["users/depG"] = { uid: "depG", roles: ["deputy_warden"], name: "G", active: true }; store["wardenAssignments/7"] = { hostelId: "h2", year: "all", wardenUid: "depG", level: "deputy_warden" }; as("dep"); await yes(A.correctStudent("stu", d({ hostelId: "h2", floor: "1" }))); assert.equal(notes("depG").length, 1); await no(A.approveStudent("stu", "T"), /own block/); as("depG"); await yes(A.approveStudent("stu", "T"));
  },
  "T4 Excel import: headings, checks, save, sign in without code or approval": async () => {
    const I = load("lib/admin/importActions.ts"), F = load("lib/auth/firstSignIn.ts"), write = wreq("write-excel-file/node").default ?? wreq("write-excel-file/node"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
    store["hostels/h1"].floors = ["Ground", "1"]; store["departments/d"] = { name: "CSE", classes: ["CSE A"] };
    const HEAD = ["Name", "Reg. No", "Mail ID", "YEAR", "Class", "Block", "floor", "Room no.", "Mobile", "Parent Mobile", "Personal Mail", "Blood Group"], xl = async (rows, head = HEAD, above = []) => { const f = new FormData(); f.set("file", new File([await write([...above, head, ...rows].map((r) => r.map((value) => (value === null ? null : { value })))).toBuffer()], "a.xlsx")); return f; };
    const row = (n, x = {}) => { const r = ["Kid " + n, 71772300000 + n, "Kid" + n + "@SRITCBE.ac.in", 2, "cse a", " boys  hostel A", 1, 100 + n, 9000000000 + n, "+91 80000 0" + String(n).padStart(4, "0"), "kid" + n + "@gmail.com", "O+"]; for (const [i, v] of Object.entries(x)) r[i] = v; return r; };
    for (const u of ["dep", "chief", "stu", null]) { as(u); await assert.rejects(I.previewStudentImport(new FormData()), Redirect); await assert.rejects(I.saveStudentImport([]), Redirect); await assert.rejects(I.removeAllImportedStudents(), Redirect); await assert.rejects(I.removeImportedStudent("x"), Redirect); }
    as("adm"); await no(I.previewStudentImport(new FormData()), /Choose/); const bad = new FormData(); bad.set("file", new File(["hello"], "a.xlsx")); await no(I.previewStudentImport(bad), /Could not read/); await no(I.previewStudentImport(await xl([row(1)], ["a", "b"])), /headings/); await no(I.previewStudentImport(await xl([row(1)], HEAD.with(9, "x"))), /missing: Parent Phone/); await no(I.previewStudentImport(await xl([])), /no students/); await no(I.previewStudentImport(await xl([row(1)], HEAD.with(11, "Phone"))), /Two columns/);
    store["users/x"] = { uid: "x", roles: ["student"], email: "kid9@sritcbe.ac.in", registerNumber: "Z9", personalEmail: "used@gmail.com", active: true }; store["users/adm"].email = "boss@gmail.com";
    const r = await yes(I.previewStudentImport(await xl([row(1), row(2, { 3: "II Year", 6: "Floor 1", 10: null }), row(3, { 5: "Block Z" }), row(4, { 6: 7 }), row(5, { 4: "EEE" }), row(6, { 2: "kid6@gmail.com" }), row(7, { 1: 71772300001 }), [null, null], row(8, { 8: 123 }), row(9), row(10, { 1: "z9" }), row(11, { 10: "used@gmail.com" }), row(12, { 10: "boss@gmail.com" }), row(13, { 3: 5 }), row(14, { 9: 9000000014 }), row(15, { 0: null }), row(16, { 2: "kid1@sritcbe.ac.in" }), row(17, { 6: "GROUND" })], HEAD, [["Hostel list 2026"], []])));
    const got = Object.fromEntries(r.rows.map((x) => [x.row.name || "blank", x.status + ":" + (x.problem ?? "")])); assert.deepEqual(r.unused, ["Blood Group"]); assert.equal(r.rows[0].row.row, 4); assert.equal(got["Kid 1"], "new:"); assert.equal(got["Kid 2"], "new:"); assert.equal(got["Kid 17"], "new:"); assert.equal(got["Kid 9"], "joined:");
    for (const [k, re] of [["Kid 3", /no block called "Block Z"/], ["Kid 4", /has no floor "7"/], ["Kid 5", /no class called "EEE"/], ["Kid 6", /must end with/], ["Kid 7", /Same register number as row 4/], ["Kid 8", /valid phone/], ["Kid 10", /used by kid9/], ["Kid 11", /Personal email is already/], ["Kid 12", /Personal email is already/], ["Kid 13", /year/], ["Kid 14", /different/], ["blank", /name/], ["Kid 16", /Same college email/]]) assert.match(got[k], re, k); assert.equal(Object.keys(store).filter((k) => k.startsWith("studentImports/")).length, 0, "preview saves nothing");
    const rows = r.rows.map((x) => x.row); const s = await yes(I.saveStudentImport(rows)); assert.deepEqual([s.saved, s.notSaved], [3, 14]); const k2 = store["studentImports/kid2@sritcbe.ac.in"]; assert.deepEqual([k2.year, k2.floor, k2.className, k2.hostelId, k2.registerNumber, k2.parentPhone, k2.personalEmail], ["2", "1", "CSE A", "h1", "71772300002", "8000000002", ""]); assert.equal((await yes(I.previewStudentImport(await xl([row(1, { 7: "9A" })])))).rows[0].status, "update"); await no(I.saveStudentImport([{ row: 1, name: { $x: 1 } }]), /./);
    // the number can't be taken by someone with a code, and the floor can't be removed
    as("adm"); const SA = load("lib/admin/setupActions.ts"); await no(SA.removeFloor("h1", "Ground"), /1 student is/); placed("thief"); await no(load("lib/auth/studentOnboarding.ts").completeStudentOnboarding({ registerNumber: "71772300001", name: "T", phone: "9876543210", parentPhone: "9876543211", year: "1", className: "CSE A", hostelId: "h1", floor: "1", roomNo: "1", personalEmail: "t@gmail.com" }), /already added this/);
    // first sign-in
    verified = false; await F.prepareGoogleSignIn("kid1"); assert.equal(store["users/kid1"], undefined, "unverified address refused"); store["staffInvites/kid17@sritcbe.ac.in"] = { email: "kid17@sritcbe.ac.in", roles: ["admin"] }; await F.prepareGoogleSignIn("kid17"); assert.equal(store["users/kid17"], undefined, "unverified invite refused"); verified = true; delete store["staffInvites/kid17@sritcbe.ac.in"];
    store["personalEmails/kid17@gmail.com"] = { uid: "someone" }; for (const u of ["kid1", "kid2", "kid17"]) assert.equal((await F.prepareGoogleSignIn(u)).ok, true); const u1 = store["users/kid1"]; assert.deepEqual([u1.approval, u1.roles[0], u1.personalEmail, u1.active, u1.importedAt, u1.approvedBy, claims.kid1.roles[0]], [undefined, "student", "kid1@gmail.com", true, undefined, "adm", "student"]); assert.equal(store["personalEmails/kid1@gmail.com"].uid, "kid1"); assert.equal(store["users/kid17"].personalEmail, undefined); assert.equal(store["users/kid2"].personalEmail, undefined); assert.equal(Object.keys(store).filter((k) => k.startsWith("studentImports/")).length, 0);
    u1.signatureUrl = "data:image/png;base64,AA"; as("kid1"); const p = await load("lib/outpass/studentActions.ts").createOutpass({ reason: "Home", isLeave: false, leavingDateTime: iso(1), enteringDateTimeExpected: iso(5) }); assert.equal(p.ok, true, p.error);
    as("adm"); await yes(I.saveStudentImport((await yes(I.previewStudentImport(await xl([row(30)])))).rows.map((x) => x.row))); assert.deepEqual(await load("lib/auth/studentOnboarding.ts").startStudentOnboarding("kid30", ""), { ok: true, status: "existing" }, "no code needed on the sign-up page either"); await F.prepareGoogleSignIn("stranger"); assert.equal(store["users/stranger"], undefined);
    // the whole hostel at once
    const big = await xl(Array.from({ length: 800 }, (_, i) => row(100 + i))); let t0 = Date.now(); const [pv, c1] = await cost(() => I.previewStudentImport(big)); assert.equal(pv.rows.filter((x) => x.status === "new").length, 800); const [sv, c2] = await cost(() => I.saveStudentImport(pv.rows.map((x) => x.row))); assert.equal(sv.saved, 800); console.log("   800 students: preview", c1, "reads, import", c2, "reads,", Date.now() - t0, "ms;", Math.round(JSON.stringify(pv.rows.map((x) => x.row)).length / 1024), "KB sent back");
    await no(I.previewStudentImport(await xl(Array.from({ length: 1001 }, (_, i) => row(i)))), /1000 students at most/); await yes(I.removeImportedStudent("kid100@sritcbe.ac.in")); await yes(I.removeAllImportedStudents()); assert.equal(Object.keys(store).filter((k) => k.startsWith("studentImports/")).length, 0);
    const T = load("app/api/student-template/route.ts"); as("dep"); assert.equal((await T.GET()).status, 404); as("adm"); const res = await T.GET(), f = new FormData(); f.set("file", new File([await res.arrayBuffer()], "t.xlsx")); await no(I.previewStudentImport(f), /no students in the first sheet/);
  },
  "T5 personal email: only the owner's Google account counts, and only after confirming": async () => {
    const P = load("lib/auth/personalEmail.ts"), F = load("lib/auth/firstSignIn.ts"), A = load("lib/admin/studentActions.ts"), no = async (p, re) => { const r = await p; assert.equal(r.ok, false, "should be refused"); assert.match(r.error, re); }, yes = async (p) => { const r = await p; assert.equal(r.ok, true, r.error); return r; };
    const g = (email, x = {}) => JSON.stringify({ uid: "g-" + email, email, ...x }); deleted.length = 0;
    for (const u of ["dep", "adm", null]) { as(u); await assert.rejects(P.confirmPersonalEmail(g("me@gmail.com")), Redirect); }
    as("stu"); await no(P.confirmPersonalEmail(g("me@gmail.com")), /Save your personal/); await no(P.setPersonalEmail("x"), /valid/); await no(P.setPersonalEmail(""), /valid/); await no(P.setPersonalEmail("a@sritcbe.ac.in"), /not the/); store["users/dep"].email = "dep@gmail.com"; await no(P.setPersonalEmail("DEP@gmail.com"), /belongs/); await yes(P.setPersonalEmail(" Me@Gmail.com "));
    // typed but not confirmed: no way in
    await no(F.prepareGoogleSignIn(g("me@gmail.com")), /isn't confirmed/); assert.deepEqual(deleted, ["g-me@gmail.com"]);
    await no(P.confirmPersonalEmail("bad"), /expired/); await no(P.confirmPersonalEmail(g("other@gmail.com")), /You chose other@gmail.com/); await no(P.confirmPersonalEmail(g("me@gmail.com", { email_verified: false })), /Google account/); await no(P.confirmPersonalEmail(g("me@gmail.com", { firebase: { sign_in_provider: "password" } })), /Google account/); assert.equal(store["personalEmails/me@gmail.com"].confirmed, undefined);
    deleted.length = 0; await yes(P.confirmPersonalEmail(g("Me@gmail.com"))); assert.deepEqual(store["personalEmails/me@gmail.com"], { uid: "stu", confirmed: true }); assert.equal(deleted.length, 1);
    assert.equal((await yes(F.prepareGoogleSignIn(g("me@gmail.com")))).customToken, "custom:stu"); for (const x of [{ email_verified: false }, { firebase: { sign_in_provider: "password" } }]) assert.equal((await F.prepareGoogleSignIn(g("me@gmail.com", x))).customToken, undefined);
    // choosing one's own or someone else's real account never deletes it
    deleted.length = 0; await no(P.confirmPersonalEmail(JSON.stringify({ uid: "stu", email: "stu@sritcbe.ac.in" })), /You chose/); await no(P.confirmPersonalEmail(JSON.stringify({ uid: "dep", email: "dep@gmail.com" })), /You chose/); assert.deepEqual(deleted, []);
    // others can't take it; same address again keeps it; a new one must be confirmed again
    store["users/s2"] = { uid: "s2", roles: ["student"], name: "S2", active: true }; as("s2"); await no(P.setPersonalEmail("me@gmail.com"), /belongs/); as("stu"); await yes(P.setPersonalEmail("me@gmail.com")); assert.equal(store["personalEmails/me@gmail.com"].confirmed, true); await yes(P.setPersonalEmail("new@gmail.com")); assert.equal(store["personalEmails/me@gmail.com"], undefined); assert.equal((await F.prepareGoogleSignIn(g("me@gmail.com"))).customToken, undefined); await no(F.prepareGoogleSignIn(g("new@gmail.com")), /isn't confirmed/);
    await yes(P.confirmPersonalEmail(g("new@gmail.com"))); as("dep"); const d = (e) => ({ registerNumber: "1", name: "Stu", phone: "9876543210", parentPhone: "9876543211", className: "A", year: "1", hostelId: "h1", floor: "1", roomNo: "5", personalEmail: e }); await yes(A.correctStudent("stu", d("new@gmail.com"))); assert.equal(store["personalEmails/new@gmail.com"].confirmed, true, "correcting something else keeps it"); await yes(A.correctStudent("stu", d("third@gmail.com"))); assert.equal(store["personalEmails/third@gmail.com"].confirmed, undefined);
    as("tutx"); store["users/tutx"] = { uid: "tutx", roles: ["tutor"], name: "T", active: true }; await yes(P.setPersonalEmail("t@gmail.com")); await no(F.prepareGoogleSignIn(g("t@gmail.com")), /isn't confirmed/); assert.deepEqual(await F.prepareGoogleSignIn(g("nobody@gmail.com")), { ok: true }); assert.equal((await F.prepareGoogleSignIn("bad")).ok, false);
  },
  "E1 CSV export: both dates in India time, own students only, safe text": async () => {
    const { GET } = fresh("app/api/export/route.ts"), at = (d) => new Date(d + ":00+05:30").toISOString();
    const ask = async (from, to) => { const r = await GET({ nextUrl: new URL("http://a/api/export?from=" + from + "&to=" + to) }); const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await r.arrayBuffer()); return { status: r.status, text, codes: text.split("\r\n").slice(1, -1).map((l) => l.split(",")[0]) }; };
    const put = (id, when, hostelId, floor, x = {}) => pass(id, x.status ?? "CLOSED_COMPLETED", 1, { leavingDateTime: at(when), studentSnapshot: { name: x.name ?? "Stu", year: "1", className: "CSE-B", hostelId, hostelName: hostelId, floor, parentPhone: "9000000001" }, reason: x.reason ?? "Home" });
    put("before", "2026-12-29T23:59", "h1", "1"); put("first", "2026-12-30T00:00", "h1", "1"); put("newyear", "2027-01-01T00:10", "h2", "1", { status: "CANCELLED" });
    put("mid", "2027-01-20T10:00", "h1", "2", { reason: '=HYPERLINK("http://x","a")\nsecond, line', name: "தமிழ்" }); put("last", "2027-02-01T23:59", "h1", "1"); put("after", "2027-02-02T00:00", "h1", "1");
    as("adm"); const a = await ask("2026-12-30", "2027-02-01"); assert.equal(a.status, 200); assert.deepEqual(a.codes, ["first", "newyear", "mid", "last"]);
    assert.ok(a.text.startsWith("\uFEFFPass Code,Status,"), "starts so that Excel reads Tamil"); assert.ok(a.text.includes("தமிழ்") && a.text.includes("newyear,Cancelled,") && a.text.includes("2026-12-30 00:00")); assert.ok(a.text.includes(`"'=HYPERLINK(""http://x"",""a"") second, line"`), a.text);
    // wardens get their own students only, and nothing while a substitute has their work
    const own = async (who) => { as(who); return (await ask("2026-12-30", "2027-02-01")).codes; }; person("cw", "head_warden"); assert.equal((await own("cw")).length, 4);
    assert.deepEqual(await own("dep"), ["first", "mid", "last"]); assert.deepEqual(await own("chief"), ["first", "mid", "last"]);
    store["wardenAssignments/1"].floors = ["2"]; store["wardenAssignments/3"] = { hostelId: "h1", year: "all", wardenUid: "dep2", level: "deputy_warden", floors: ["1"] }; person("dep2", "deputy_warden"); live(); const { GET: G2 } = fresh("app/api/export/route.ts");
    as("dep"); const only = await (await G2({ nextUrl: new URL("http://a/x?from=2026-12-30&to=2027-02-01") })).text(); assert.ok(only.includes("mid,") && !only.includes("first,") && !only.includes("newyear,"), only);
    // nobody else, and only sensible dates
    for (const who of ["stu", "sec", null]) { as(who); assert.equal((await ask("2026-12-30", "2027-02-01")).status, 404, String(who)); }
    as("adm"); for (const [f, t, re] of [["2027-02-01", "2026-12-30", /before the start/], ["", "2027-01-01", /Choose a start/], ["2027-02-30", "2027-03-05", /Choose a start/], ["2025-01-01", "2026-12-31", /one year/]]) { const r = await ask(f, t); assert.equal(r.status, 400); assert.match(r.text, re); }
    assert.deepEqual((await ask("2026-06-01", "2026-06-02")).codes, []); assert.equal((await ask("2026-06-01", "2027-05-31")).codes.length, 6);
    // a failure breaks the download instead of leaving days out
    const D = adminDb.collection; adminDb.collection = (n) => { if (n === "outpasses") throw new Error("down"); return D(n); }; const log = console.error; console.error = () => {}; try { await assert.rejects(ask("2026-12-30", "2027-02-01")); } finally { adminDb.collection = D; console.error = log; }
  },
};
(async () => {
  let failed = 0;  // createOutpass numbers passes through a counter helper that isn't under test.
  mocks["@/lib/outpass/sequence"] = { reserveNextPassCode: async () => "SRIT-TEST" };
  for (const [name, fn] of Object.entries({ ...tests, ...newTests })) {
    strict = false; reset(); live(); session = null; jar = {}; verified = true;
    try { await fn(); console.log("PASS", name); } catch (e) { failed++; console.log("FAIL", name, "\n", e.stack); }
  }
  process.exit(failed ? 1 : 0);
})();
