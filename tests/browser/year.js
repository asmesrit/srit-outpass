// New Academic Year, clear-out and App Check. node tests/browser/year.js <screenshot folder>
// Moves every student, so use a freshly started test copy and run it last.
const { tab, check, sleep, done } = require("./accounts.js");
const DB = "http://127.0.0.1:8288/v1/projects/demo-srit-outpass/databases/default/documents", H = { Authorization: "Bearer owner", "content-type": "application/json" };
const val = (v) => (typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : v && typeof v === "object" ? { mapValue: { fields: fields(v) } } : { stringValue: v });
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
const put = async (p, o) => { const r = await fetch(DB + "/" + p, { method: "PATCH", headers: H, body: JSON.stringify({ fields: fields(o) }) }); if (!r.ok) throw new Error(p + (await r.text())); };
const all = async (c) => { let out = [], t = ""; do { const j = await (await fetch(`${DB}/${c}?pageSize=300${t && "&pageToken=" + t}`, { headers: H })).json(); out.push(...(j.documents ?? [])); t = j.nextPageToken; } while (t); return out; };
const year = async (reg) => { const d = (await all("users")).find((x) => x.fields.registerNumber?.stringValue === reg); return d.fields.year.stringValue + (d.fields.active.booleanValue ? "" : " off"); };
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();

(async () => {
  const [A, S] = await Promise.all([tab(9721, 390), tab(9722, 390)]);
  try {
    // 150 more students, so that it takes several steps, and old passes.
    await Promise.all(Array.from({ length: 150 }, (_, i) => put("users/bulk" + i, { uid: "bulk" + i, roles: ["student"], name: "Bulk " + i, registerNumber: "BULK" + i, className: "CSE A", year: String((i % 4) + 1), hostelId: "boys-a", floor: "1", email: "b" + i + "@x", active: true, createdAt: ago(200) })));
    for (const reg of ["TEST001", "TEST101", "TEST110"]) { const d = (await all("users")).find((x) => x.fields.registerNumber?.stringValue === reg); await fetch(DB + "/users/" + d.name.split("/").pop() + "?updateMask.fieldPaths=createdAt" + (reg === "TEST110" ? "&updateMask.fieldPaths=year" : ""), { method: "PATCH", headers: H, body: JSON.stringify({ fields: fields({ createdAt: ago(200), ...(reg === "TEST110" ? { year: "4" } : {}) }) }) }); }
    for (let i = 0; i < 3; i++) await put("outpasses/old" + i, { passCode: "OLD" + i, studentId: "bulk0", status: i < 2 ? "CLOSED_COMPLETED" : "OUT", studentSnapshot: { name: "Bulk 0", registerNumber: "BULK0", year: "1", className: "CSE A", hostelId: "boys-a", hostelName: "A" }, updatedAt: ago(100), createdAt: ago(100), leavingDateTime: ago(100), enteringDateTimeExpected: ago(i < 2 ? 99 : -1) });

    await A.login("admin@outpass.test", "/staff/scan"); await A.go("/admin/settings"); check("settings lists the three pages", (await A.sees("App Check")) && (await A.sees("New Academic Year")));
    await A.click("App Check"); check("app check opens and lists the backup", await A.sees("The daily backup isn't working")); await sleep(300); check("app check: second admin wanted", await A.sees("There is only one admin")); check("app check fits a phone", await A.fits()); await A.shot("check");
    await A.go("/admin/year"); check("no clear-out before a year has started", !(await A.text()).includes("Clear last year"));
    await A.click("Check First"); check("refused without a backup", await A.sees("A backup from the last 2 days is needed first")); check("no start button without a backup", !(await A.text()).includes("to confirm"));
    await put("backup/state", { keyCreatedAt: ago(9), lastSuccessAt: ago(0), coveredTo: ago(0), passes: 9999, file: "x" });
    await A.click("Check Again"); check("asks to type the year", await A.sees("to confirm")); check("student still out is listed", (await A.text()).includes("Bulk 0 (BULK0)"));
    const [, label] = /Type (\S+) to confirm/.exec(await A.text());
    await A.set("#hold-search", "TEST101"); await A.click("Find"); check("finds a student to keep", await A.sees("TEST101")); await A.ev("[...document.querySelectorAll('button')].find(b=>b.textContent==='Keep')?.click()"); check("kept", await A.wait("[...document.querySelectorAll('button')].some(b=>b.textContent==='Remove')")); await A.shot("preview"); check("preview fits a phone", await A.fits());
    const startOff = () => A.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Start ${label}').disabled`); check("start is off until the year is typed", await startOff()); await A.set("#confirm-year", "2001-02"); check("wrong year keeps it off", await startOff()); await A.set("#confirm-year", label);
    const before = { a: await year("TEST001"), h: await year("TEST101") }; check("start pressed", await A.click("Start " + label)); check("finished", await A.sees("Finished.", 60000), await A.text());
    const users = await all("users"), bulk = users.filter((u) => u.fields.registerNumber?.stringValue.startsWith("BULK")); const n = {}; for (const u of bulk) { const k = u.fields.year.stringValue + (u.fields.active.booleanValue ? "" : "-"); n[k] = (n[k] ?? 0) + 1; } check("all 150 moved exactly once", JSON.stringify(n) === '{"2":38,"3":38,"4":37,"4-":37}', JSON.stringify(n));
    check("test student moved up", (await year("TEST001")) === (before.a === "4" ? "4 off" : String(+before.a + 1)), before.a + " -> " + (await year("TEST001"))); check("kept student stayed", (await year("TEST101")) === before.h);
    const out = (await all("outpasses")).find((d) => d.name.endsWith("/old2")); check("pass of a student who is out follows", out.fields.studentSnapshot.mapValue.fields.year.stringValue === "2" && out.fields.status.stringValue === "OUT");
    await A.go("/admin/year"); await A.click("Check First"); await A.sees("to confirm"); await A.set("#confirm-year", label); await A.click("Start " + label); check("a second start is refused", await A.sees("has already been started"));
    check("old passes counted", (await A.click("Check")) && (await A.sees("2 passes will be removed"))); await A.shot("done"); await A.click("Remove Passes"); check("old passes removed", await A.sees("2 passes removed.")); const left = (await all("outpasses")).map((d) => d.name.split("/").pop()); check("unfinished pass kept", left.includes("old2") && !left.includes("old0"));

    // A final year can't sign in; undo gives the login back.
    await S.go("/login"); await S.set("#identifier", "TEST110"); await S.set("#password", "Outpass-Local-26"); await S.ev("document.querySelector('form button[type=submit]').click()"); check("final year is refused at login", await S.sees("inactive"), await S.text());
    await A.click("Undo"); check("undone", await A.wait("!document.body.innerText.includes('Present academic year')", 60000)); const back = (await all("users")).filter((u) => u.fields.registerNumber?.stringValue.startsWith("BULK")); check("undo restored everyone", back.every((u) => u.fields.active.booleanValue && u.fields.year.stringValue === String((+u.fields.uid.stringValue.slice(4) % 4) + 1))); await S.login("TEST110", "/student"); check("final year can sign in again", (await S.ev("location.pathname")) === "/student"); check("undo restored the test student", (await year("TEST001")) === before.a);
    await A.ev("(()=>{const e=document.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'7');e.dispatchEvent(new Event('change',{bubbles:true}))})()"); check("reminder month saved", await A.sees("Saved."));
    for (const who of ["chiefwarden@outpass.test", "deputy1@outpass.test"]) { await S.login(who, "/staff/scan"); for (const p of ["/admin/year", "/admin/check"]) { await S.go(p); check(who + " can't open " + p, !/New Academic Year|App Check/.test(await S.ev("document.querySelector('h1').textContent"))); } }
    for (const t of [A, S]) check("no page errors", !t.errors.filter((e) => !/403|inactive/.test(e)).length, t.errors.join(" | "));
  } catch (e) { check("run finished", false, e.stack); } finally { A.close(); S.close(); done(); }
})();
