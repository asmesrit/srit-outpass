# Handover: SRIT Outpass

**As of 29 December 2026.** For whoever continues this work: what is finished, what is left, and what to do first.

## 1. Where things stand

- The Outpass app is live at <https://outpass.asmesrit.com>, with everything in section 3.
- The launch is planned for **31 December 2026**.
- **Testers are testing the live site** with made-up accounts. See [TESTER_GUIDE.md](TESTER_GUIDE.md). These accounts must be removed before real students start.
- It is not ready for real students yet. It still needs real accounts, real hostel data and a decision about the Firebase plan.
- From about April 2027 the app has to run without a developer. [ADMIN_GUIDE.md](ADMIN_GUIDE.md) tells the admin what to do each month and each year.

## 2. Focus on these first

| Order | Task | Who | Why it matters |
|---|---|---|---|
| 1 | After the testing, run `npm.cmd run testers:remove -- --yes`. Also turn off the older demo accounts, and add real ones with at least two admins | Project owner and admin | Must be done **before** any real student data is added |
| 2 | Add the real blocks, floors, departments, classes and staff, then open **App Check** | Admin | Requests can't reach the right people without them. App Check lists what is missing |
| 3 | Decide on the paid Firebase plan (Blaze) | College | The free plan handles a little under 300 passes a day. The busiest day is 600 to 700 |
| 4 | Try the live site with one or two real students | Admin | Google sign-in is switched on for the live address, but joining with a real college account has not been tested |
| 5 | Set up the server PC and check the backup for 3 nights | College IT and admin | No automatic backup runs until then, and a new year can't be started without one |
| 6 | Decide who holds the Firebase, Vercel, GitHub and domain accounts | College | The app stops if one of them is closed |

## 3. What is finished

| Part | What it does |
|---|---|
| Student onboarding | Access codes, sign-up form, approval by a warden or the admin, and Excel import |
| Outpass approvals | Call time, parent call, deputy warden, then final approval. Group call times and "approve all" |
| Gate | QR scan or search. Nobody can leave before the requested time |
| Substitute wardens | Another warden takes over between chosen dates |
| Parent's phone changes | A student's change applies only after a warden accepts it |
| Backup page | The admin creates the key that the server PC uses |
| Leave form (HL2) | Goes to the tutor, Academic Coordinator (AC), HOD, then the wardens. See [LEAVE_FORM_PLAN.md](LEAVE_FORM_PLAN.md) |
| Associate Warden and Chief Warden | The old Chief Warden role is now called Associate Warden. The new Chief Warden is above all the wardens |
| ACs and HODs | Set for each department on the Academics page. First years share one HOD |
| Find a student | Search by register number or the start of the name, on staff dashboards |
| Printing | The student gets the outpass and the leave form together once the pass is issued |
| Less database use | About 40% fewer reads on a busy day, before leave forms are counted |
| Backup files | Complete Excel and JSON files every night |
| Safer database rules | Only the app's server can change a request |
| New Academic Year | Moves years 1 to 3 up with their tutors, turns off year 4 logins and keeps their data. Has a preview, needs a recent backup, and can be undone for 30 days |
| Clear last year's passes | Removes last year's finished passes, but only those already in the backup |
| App Check and reminders | Lists what could stop the app, and reminds the admins |

## 4. What is left to build

| Order | Task | Notes |
|---|---|---|
| 1 | **Gate Pass:** who can sign in | Add a Principal role, manage people from the admin panel, and block students. The principal can book visitors and see all visits, but change nothing else |
| 2 | **Gate Pass:** visit date and 4:55 PM closing | Bookings have no visit date yet. Bookings not used by 4:55 PM on that date should close. Not agreed in detail |
| 3 | **Gate Pass:** nightly backup | Uses the same server PC |
| 4 | **Apps portal** | Built in the folder `SRIT APPS PORTAL`, but the college firewall blocks `apps.asmesrit.com`, so check from another network whether it is online, and ask IT to allow it. The "All Apps" links in both apps lead there |

The Gate Pass app also has finished changes that are **only on the project PC**: the new look that matches Outpass, and saved exit dates. They need to be committed to `asmesrit/srit-gatepass`.

## 5. How to publish a change

`main` on GitHub publishes to the live site by itself, so follow this order:

1. Run `npm test`, then `npx tsc --noEmit`, then the browser tests in [tests/README.md](tests/README.md).
2. If `firestore.rules` or `firestore.indexes.json` changed, deploy them first, from the `web` folder:
   ```
   set NODE_OPTIONS=--use-system-ca
   node --env-file=.env.local scripts/deploy-firestore-config.mjs
   ```
3. Commit and push to `main`. Vercel then updates the live site in about 2 minutes.
4. Open the live site and check it.

**To go back:** in Vercel, open the earlier deployment and choose **Promote to Production**. Version `25144f0` is the one before the academic year pages, and `dce9bec` the one before the leave form.

**Still to do once on the live site:**

- As the admin, add the real departments, and the AC and HOD accounts on the **Users** page, then choose them on the **Academics** page. Only the test departments have them now. **Until this is done, students can't request leave.** Ordinary outpasses still work.
- Add a Chief Warden account. Anyone who was Chief Warden before now shows as Associate Warden.
- In the Firebase console, delete the unused index on `outpasses` with `status` and `leavingDateTime`. The script only adds indexes.

## 6. Decisions still needed

| Question | How it works now |
|---|---|
| Can the college use the Blaze plan? | Free plan |
| May the admin approve leave when a tutor, AC or HOD can't be reached? | Yes, and the form shows that the admin did it |
| Should the print shop be able to print leave forms? | No, because the form has the family's address and phone numbers |
| What are the real blocks, floors and wardens, for boys and girls? | Only test data |
| In which month does the academic year change? | June. The admin can change the month on the New Academic Year page |

## 7. Rules already agreed

- Everything is run from the admin panel, never by changing the code.
- Student requests and passes are **never closed automatically**.
- An ordinary outpass skips the tutor. Only leave goes to the tutor, AC and HOD.
- A student may return early, but may not leave early.
- The database stays online in Firebase. The server PC only stores backups.
- Notifications are shown inside the app only.
- There is no limit on how many passes a student can have.

## 8. Tests

The latest results are at the end of [UPDATES_AND_BACKUP_TEST_REPORT.md](UPDATES_AND_BACKUP_TEST_REPORT.md). How to run the tests is in [tests/README.md](tests/README.md).

The approval flows were also run on the live site with the test accounts on 29 December 2026.

**Not tested:** joining with a real college Google account, scanning with a phone's camera, and the server PC.

## 9. Good to know before changing the code

- **Don't run `npm run dev`.** It uses the real database. Use `START-LOCAL-TEST.cmd`.
- The live database is Firestore **Enterprise** edition. A query without an index still works, but reads the whole collection and uses up the daily limit. Add every new frequent query to `firestore.indexes.json`.
- Two role ids don't match their names: `chief_warden` is the Associate Warden, and `head_warden` is the Chief Warden.
- Test accounts are in `scripts/test-accounts.mjs`. After changing them, restart the local app and run `npm run check:logins`.
- The live test accounts use another password, kept in `TESTER_LOGINS.md` one folder above `web`. Never add that file to GitHub.
- **The GitHub repository is public** (checked 28 December 2026). Never add keys, `.env.local`, real names or phone numbers. Making it private is recommended.
- Ask college IT to exclude `*.asmesrit.com` from Sophos HTTPS scanning, or the nightly backup may fail.

## 10. Other guides

| Guide | Use it to |
|---|---|
| [HOW_TO_RUN.md](HOW_TO_RUN.md) | Start the app on a PC. Has every test login |
| [TESTER_GUIDE.md](TESTER_GUIDE.md) | Test the live site, and remove the test accounts afterwards |
| [LOCAL_TESTING.md](LOCAL_TESTING.md) | Test each feature step by step |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Look after the app without a developer |
| [LEAVE_FORM_PLAN.md](LEAVE_FORM_PLAN.md) | See how the leave form works |
| [SERVER_PC_BACKUP_SETUP.md](SERVER_PC_BACKUP_SETUP.md) | Set up the nightly backup |
| [ONBOARDING_TEST_REPORT.md](ONBOARDING_TEST_REPORT.md), [UPDATES_AND_BACKUP_TEST_REPORT.md](UPDATES_AND_BACKUP_TEST_REPORT.md) | See test results, and errors found and fixed |
