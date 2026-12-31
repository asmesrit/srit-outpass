# Handover: SRIT Outpass

**As of 31 December 2026.** For whoever continues this work: what is finished, what is left, and what to do first.

## 1. Where things stand

- The Outpass app is live at <https://outpass.asmesrit.com>, with everything in section 4.
- The launch is planned for **31 December 2026**.
- **Testers are testing the live site** with made-up accounts. See [TESTER_GUIDE.md](TESTER_GUIDE.md). These accounts must be removed before real students start.
- The live site has used the new Firebase project, `srit-outpass-system`, since 31 December. It belongs to the college account. The 26 test passes in the old project, `srit-outpass`, were not moved.
- It is not ready for real students yet. It still needs real accounts, real hostel data and a decision about the Firebase plan.
- From about April 2027 the app has to run without a developer. [ADMIN_GUIDE.md](ADMIN_GUIDE.md) tells the admin what to do each month and each year.

## 2. What was fixed, and what is still open

### Fixed on 30 December

Found by testing 1,000 made-up students at once. **All are live.**

| Problem | Cause | Fix |
|---|---|---|
| A student already outside could cancel the pass, and then vanished from the "out" and "late" lists | Cancelling was allowed after leaving | Refused once the student has left |
| Two people acting at the same moment both succeeded, so a cancelled pass could become valid again | The app didn't check again just before saving | `saveStep` checks the pass inside the save. The second person is told that it changed |
| A new server read the whole waiting list once for every student | Each first request loaded its own copy | They share one load, in `livePasses.ts` |
| **Approve all** and **Allot to all** refused more than 300 | A fixed limit | Up to 2,000, saved in groups of 300 |
| From 1 January, the last digits of a December pass would find nothing, and new pass numbers had the wrong year until 5:30 AM | Only the current year was searched, and the server's clock was used | Searches both years, and uses India time. |

Gate Pass had no errors in the same tests. Its server has moved from the US to Mumbai.

### Fixed on 29 December

| Problem | Cause | Fix | Why it matters | Status |
|---|---|---|---|---|
| The college account wasn't an admin in the live Outpass | It was added only to the new database, but the live site still uses the old one | Added an admin invitation to the live database too | The college must be able to run the app itself | Done. The college account is an admin in the new project |
| The backup had no signature pictures | It saved the names and times of approvals, but not the drawings | Each signature is saved once as a picture beside the Excel and JSON files | An old pass can be fully rebuilt | Live |
| Login could hang, or show a technical error | There was no time limit, and Firebase's own messages were shown | Stops after 20 seconds and shows a clear message | Users know what to do next | Live |
| Half-filled forms were cleared | The page reloaded whenever the phone's connection came back | The page no longer reloads by itself | Students don't have to fill in the leave form again | Live |
| Leave forms could stay on a shared phone | The browser kept a copy of the PDF | Leave form PDFs are never stored on the phone | They hold family addresses and phone numbers | Live |
| Another website could show the app inside its own page | Nothing told browsers to refuse | Browsers now refuse | A warden could be tricked into pressing Approve | Live |
| Anyone with a basic Firebase login can read some lists directly | Early database rules checked only "is signed in", not "is an approved student or staff member" | Nobody can open the database directly. Everything goes through the app's server | Protects students' personal emails, and stops a student changing their name, phone or room without approval | Live in both Firebase projects since 31 December |

Gate Pass and the apps page also changed on 29 December:

- **Gate Pass:** moved from Google Sheets to its own Firebase project. Staff are managed in the app, student emails are blocked unless the admin approves them, and it has its own nightly backup. All of this is live.
- **Apps page:** <https://apps.asmesrit.com> is online and lists Outpass, HIVE Events and Gate Pass.

### What is still open

| Order | Gap | What closes it | Who |
|---|---|---|---|
| 1 | Testing has to be closed before real data is added | See task 1 in section 3 | Project owner and admin |
| 2 | No automatic backup is running | Set up the server PC | College IT and admin |
| 3 | The databases can be deleted by mistake | Turn on deletion protection in all three Firebase projects | Developer |
| 4 | Free plan limits could stop the apps on busy days | Paid Vercel and Firebase plans, with a budget alert | College |
| 5 | Account safety | Review who has access to GitHub, Vercel and Firebase, turn on 2-step verification, and protect `main` | GitHub account holder |

## 3. Focus on these first

| Order | Task | Who | Why it matters |
|---|---|---|---|
| 1 | After the testing, run `npm.cmd run testers:remove -- --yes`. Also turn off the older demo accounts, and add real ones with at least two admins | Project owner and admin | Must be done **before** any real student data is added |
| 2 | Add the real blocks, floors, departments, classes and staff, then open **App Check** | Admin | Requests can't reach the right people without them. App Check lists what is missing |
| 3 | Decide on the paid Firebase plan (Blaze) | College | The free plan handles a little under 300 passes a day. The busiest day is 600 to 700 |
| 4 | Try the live site with one or two real students | Admin | Google sign-in is switched on for the live address, but joining with a real college account has not been tested |
| 5 | Set up the server PC and check the backup for 3 nights | College IT and admin | No automatic backup runs until then, and a new year can't be started without one |
| 6 | Decide who holds the Firebase, Vercel, GitHub and domain accounts | College | The app stops if one of them is closed |

## 4. What is finished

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
| Export Passes | The Admin and wardens download the passes between two dates as a CSV file. Wardens get only their own students |
| Backup files | Complete Excel and JSON files every night, with the signature pictures. Needs the server PC to be set up |
| Safer database rules | Only the app's server can change a request. Nobody can open the database directly |
| New Academic Year | Moves years 1 to 3 up with their tutors, turns off year 4 logins and keeps their data. Has a preview, needs a recent backup, and can be undone for 30 days |
| Clear last year's passes | Removes last year's finished passes, but only those already in the backup |
| App Check and reminders | Lists what could stop the app, and reminds the admins |

## 5. What is left to build

Outpass has no large feature left. These are for **Gate Pass**:

| Order | Task |
|---|---|
| 1 | Scan the pass's QR code to check a visitor out |
| 2 | Refresh the gate page automatically |
| 3 | Tell the host when their visitor arrives |
| 4 | End-of-day list of visitors still inside |
| 5 | Tester guide and admin guide |

## 6. How to publish a change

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

## 7. How new students join, and why they need an access code

Every student and past student may have a college email, so a college email alone doesn't show that someone lives in the hostel. The access code adds that check.

1. **A warden or the admin creates a code** on the Access Codes page, choosing the time limit and the number of students. A deputy warden can create codes only for their own blocks, because they know who is moving in.
2. **They share it with the new students.** One code is for a group, not for one student.
3. **The student opens the New Student page,** enters the code and signs in with their college Google account.
4. **The student fills in the form** and draws their signature. They have 30 minutes, even if the code expires meanwhile.
5. **The deputy warden or the admin checks the details** and approves or rejects them. A rejected student can correct the form and send it again.
6. **After approval, the student can request passes.** From then on they just sign in with Google and never need the code again.

If a code leaks, the time limit, student limit, **Stop** button and approval step limit the harm. Students on the admin's Excel import list don't need a code.

| Limit | Deputy warden | Admin and Chief Warden |
|---|---|---|
| Longest time | 24 hours | 30 days |
| Most students | 50 | No limit |
| Blocks | Their own | Any |

A new code starts at 30 minutes and 20 students. The admin can change these limits on the Settings page.

## 8. Decisions still needed

| Question | How it works now |
|---|---|
| Can the college use the Blaze plan? | Free plan |
| May the admin approve leave when a tutor, AC or HOD can't be reached? | Yes, and the form shows that the admin did it |
| Should the print shop be able to print leave forms? | No, because the form has the family's address and phone numbers |
| What are the real blocks, floors and wardens, for boys and girls? | Only test data |
| In which month does the academic year change? | June. The admin can change the month on the New Academic Year page |

## 9. Rules already agreed

- Everything is run from the admin panel, never by changing the code.
- Student requests and passes are **never closed automatically**.
- An ordinary outpass skips the tutor. Only leave goes to the tutor, AC and HOD.
- A student may return early, but may not leave early.
- The database stays online in Firebase. The server PC only stores backups.
- Notifications are shown inside the app only.
- There is no limit on how many passes a student can have.

## 10. Tests

The latest results are at the end of [UPDATES_AND_BACKUP_TEST_REPORT.md](UPDATES_AND_BACKUP_TEST_REPORT.md). How to run the tests is in [tests/README.md](tests/README.md).

On 30 December, 1,000 made-up students were taken through a whole day on the project PC: login, request, approvals, exit and return. Every step worked.

The approval flows were also run on the live site with the test accounts on 29 December 2026.

**Not tested:** joining with a real college Google account, scanning with a phone's camera, and the server PC.

## 11. Good to know before changing the code

- **Don't run `npm run dev`.** It uses the real database. Use `START-LOCAL-TEST.cmd`.
- The live database is Firestore **Enterprise** edition. A query without an index still works, but reads the whole collection and uses up the daily limit. Add every new frequent query to `firestore.indexes.json`.
- Two role ids don't match their names: `chief_warden` is the Associate Warden, and `head_warden` is the Chief Warden.
- Test accounts are in `scripts/test-accounts.mjs`. After changing them, restart the local app and run `npm run check:logins`.
- The commands `testers:add`, `testers:check` and `testers:remove` use the Firebase project in `.env.local`, which is the new project since 31 December.
- The live test accounts use another password, kept in `TESTER_LOGINS.md` one folder above `web`. Never add that file to GitHub.
- **The GitHub repository is public** (checked 28 December 2026). Never add keys, `.env.local`, real names or phone numbers. Making it private is recommended.
- Ask college IT to exclude `*.asmesrit.com` from Sophos HTTPS scanning, or the nightly backup may fail.

## 12. Other guides

| Guide | Use it to |
|---|---|
| [HOW_TO_RUN.md](HOW_TO_RUN.md) | Start the app on a PC. Has every test login |
| [TESTER_GUIDE.md](TESTER_GUIDE.md) | Test the live site, and remove the test accounts afterwards |
| [LOCAL_TESTING.md](LOCAL_TESTING.md) | Test each feature step by step |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Look after the app without a developer |
| [LEAVE_FORM_PLAN.md](LEAVE_FORM_PLAN.md) | See how the leave form works |
| [SERVER_PC_BACKUP_SETUP.md](SERVER_PC_BACKUP_SETUP.md) | Set up the nightly backup |
| [ONBOARDING_TEST_REPORT.md](ONBOARDING_TEST_REPORT.md), [UPDATES_AND_BACKUP_TEST_REPORT.md](UPDATES_AND_BACKUP_TEST_REPORT.md) | See test results, and errors found and fixed |
