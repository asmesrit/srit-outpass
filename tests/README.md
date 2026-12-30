# Tests

All of these use made-up data. None of them touches the live site, unless you set `TEST_SITE` (see below).

| Test | Command (from the `web` folder) | Needs |
|---|---|---|
| App rules | `npm test` | Nothing |
| Reads and writes on a busy day | `node tests/busy-day.js . 700 2` | Nothing |
| Test logins and guides | `npm run check:logins` | The app open with `npm run local` |
| Database rules | `node tests/rules.mjs` | The test copy, after the `leave` browser test |
| Adding and removing the live test accounts | `node tests/testers.mjs`, inside the test copy | The test copy |
| Browser | `node tests/browser/features.js <screenshot folder> <part>` and `accounts.js` | The test copy and Google Chrome |

**The test copy** is a second copy of the app on port 3200, so the app you have open is left alone:

1. Make it in any empty folder: `powershell -ExecutionPolicy Bypass -File tests/make-test-copy.ps1 -S C:\some-folder`
2. Start it: in `C:\some-folder\iso`, set the variable `PORT` to `3200` and run `npm run local`.

Parts of `features.js`: `leave`, `again`, `slots`, `bulk`, `back`, `chief`, `approvers`, `find`, `export`.
Parts of `accounts.js`: `admin`, `signup`, `import`, `flow`, `roles`, `codes`, `personal`.
`login.js` tests what the login page says when signing in fails. `phone.js` tests changing the parent's number. `year.js` tests the new academic year: it moves every
student, so start the test copy again before and after it. Restart the test copy for fresh data between long runs,
run `approvers` last, and run at most two parts at a time.

**On the live site:** after `npm run testers:add`, `features.js` also runs there. Set `TEST_SITE` to
`https://outpass.asmesrit.com` and `TEST_PASSWORD` to the testers' password. Don't run `approvers`, `year.js` or
`accounts.js` there: they change settings, or need the emulators.
