// What the login page says when signing in goes wrong. node tests/browser/login.js <screenshot folder>
const { tab, check, done } = require("./accounts.js");
const RIGHT = process.env.TEST_PASSWORD || "Outpass-Local-26";
const block = (T, patterns) => T.send("Fetch.enable", { patterns: patterns.map((urlPattern) => ({ urlPattern })) });
(async () => {
  const T = await tab(9491, 390);
  const attempt = async (who, password) => { await T.set("#identifier", who); await T.set("#password", password); await T.click("Sign in"); };
  const says = async (name, text, ms = 15000) => { check(name, await T.sees(text, ms), await T.text()); check("  and can try again", await T.wait("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Sign in'&&!b.disabled)", 3000)); check("  no technical text", !/Firebase|auth\//.test(await T.text())); };
  try {
    await T.go("/login"); await attempt("TEST105", "wrong-password-1"); await says("wrong password", "Invalid login or password.");
    await attempt("NOBODY999", RIGHT); await says("unknown login", "No account found");
    await T.shot("login-message"); check("fits a phone", await T.fits());
    // Requests that never get an answer, as when the connection stalls.
    await block(T, ["*/api/auth/session*"]); await attempt("TEST105", RIGHT);
    check("still trying after a few seconds", !(await T.sees("connection is slow", 8000))); await says("stalled connection", "The connection is slow or was lost.", 20000);
    await T.send("Fetch.disable"); await T.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await attempt("TEST105", RIGHT); await says("no internet", "The connection is slow or was lost."); await T.ev("window.__same=true");
    await T.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await new Promise((r) => setTimeout(r, 3000)); check("what was typed is kept when the internet is back", (await T.ev("window.__same")) === true && (await T.ev("document.querySelector('#identifier').value")) === "TEST105");
    await T.ev("window.__f=window.fetch;window.fetch=(u,o)=>String(u).includes('/api/auth/session')?Promise.resolve(new Response('{}',{status:500})):window.__f(u,o)");
    await attempt("TEST105", RIGHT); await says("server problem", "The app can't sign you in right now.");
    await T.ev("window.fetch=window.__f"); await attempt("TEST105", RIGHT); check("then signs in as usual", await T.wait("location.pathname==='/student'", 30000), await T.text());
  } catch (e) { check("run finished", false, e.stack); } finally { T.close(); done(); }
})();
