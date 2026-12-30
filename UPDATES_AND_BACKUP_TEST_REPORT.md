# Six Updates and Daily Backup: Test Report

**App:** SRIT Hosteller Outpass
**Test date:** 28 December 2026
**Result:** The six updates and the daily backup are built. Every error found in the app was fixed, and every test passes on the final code.
**Tested with:** made-up data on one computer. The live website, the real database, real Google sign-in and the server PC have not been tested yet (see section 4).

## 1. What was built

| Update | What it does now |
|---|---|
| 1. Tutor only for leave | The student chooses **Outpass** or **Leave**. Only leave goes to the class tutor |
| 2. Correct times | No one can choose a time that has passed. The gate refuses a student who tries to leave before the requested time. Coming back early is allowed |
| 3. Back button and fewer reads | Every page except the home page has **Back**. A page opened again is shown from memory, and reloads only if its data changed |
| 4. One time for many students | Requests are grouped by leaving date, earliest first. The warden gives one call time to the whole group, and can untick anyone |
| 5. Substitute warden | A warden chooses a substitute with start and end times. Only the substitute can act in that period, then the work returns by itself |
| 6. QR scan first | Staff open on the scan page. One scan shows all the details and the buttons that person may use. Search and the dashboards still work |

**Daily backup**

- The admin creates a backup key and sees the last backup on the new **Daily Backup** page.
- A small program on the server PC saves an Excel file and a JSON file at 11:59 PM. If the PC was off, it saves them after it starts again.
- The admin is notified when a night is missed.
- The admin can remove old finished passes from the database once they are in the backup.
- Notifications older than 30 days are cleared after each backup.

## 2. Errors found and fixed, most serious first

### High

| Error | Fix |
|---|---|
| About 100 passes a day used 92,000 database reads, over the free limit of 50,000 | Now about 24,500 |
| When 50 students submitted together, about half got an error | 300 of 300 now go through |
| A lookup of passes by code could be called without logging in | It can no longer be reached from outside |
| Students could ask for yesterday, wardens could give a time that had passed, and the gate let students out early | Refused on the page and again on the server |
| If the server PC's saved copy was damaged, the next file was short, and old passes missing from it could then be removed from the database | The program fetches everything again, and the app refuses to remove passes unless the backup is complete |
| A damaged status file, for example after a power cut, would have stopped all later backups without a message | The program starts afresh and writes a note in its log |

### Medium

| Error | Fix |
|---|---|
| The logo and the installed app icon always opened the login page | They open the person's own home page |
| A phone set to another time zone changed the times | Times are always read as India time |
| A warden could open the parent call page of a student from another block | Refused |
| A page reached with Back could show old data | It checks for changes first |
| When the second backup drive was missing, the program made a stray file and gave no warning | The admin sees a warning |
| If Windows refused the nightly schedule, setup kept waiting for 30 minutes | It stops and shows the reason |

### Low

| Error | Fix |
|---|---|
| With the site down, the backup program took about 5 minutes to give up | It now takes about half as long, and tries again every hour |
| Warden lists were read more than once for one page | Read once |

Some checks also failed because of the tests themselves, such as data left over from an earlier run. Those tests were corrected and run again.

## 3. Final test results

| Test | Result |
|---|---|
| App rules | 33 of 33 passed |
| Chrome: times, leave and the gate | 38 of 38 passed |
| Chrome: group call times and substitutes | 32 of 32 passed |
| Chrome: Back button and remembered pages | 21 of 21 passed |
| Chrome: one full pass | 20 of 20 passed |
| Chrome: roles | 38 of 38 passed |
| Chrome: admin setup | 17 of 17 passed |
| Chrome: access codes | 38 of 38 passed |
| Chrome: sign-up and approval | 41 of 41 passed |
| Chrome: Excel import | 20 of 20 passed |
| Chrome: personal email | 18 of 18 passed |
| Chrome: signature | 3 of 3 passed |
| Production build, code checks | Passed |

The Chrome tests ran on the production build with fresh data.

**Backup tests**

| Case | Result |
|---|---|
| 8,013 passes | Saved in 7 seconds. Status, reason, leaving and return time of every pass matched the database |
| Opened in Microsoft Excel | All 8 sheets opened |
| Next night, one pass changed | Only the changes were fetched, and the file was still complete |
| PC was off at 11:59 PM | The file was saved later with the missed night's date |
| Today's file open in Excel | Saved under a second name |
| Wrong key, or site down | No false success. The reason is in the log |
| Backup missed | Red message on the page and a notification to the admin |
| Remove old passes | 2,516 removed from the database, and still in the next Excel file. Late returns with no reason were kept |
| Remove old passes without a recent or complete backup | Refused |
| Student or stranger tries to get the data | Refused |

## 4. Not tested yet

- The live website, the real database and real Google sign-in
- The setup on the real server PC, including the 11:59 PM schedule. The schedule step was replaced by a stand-in during tests
- Scanning with a real phone camera
- Deploying the new database rules and indexes

## 5. Database use

The live database is Firestore's Enterprise edition, which counts reads by size. These figures use its real billing rules and replace the earlier ones.

| Passes in one day | Reads before | Reads now | Free limit of 50,000 reads |
|---|---|---|---|
| 200 | About 48,000 | About 36,000 | Safe |
| 300 | About 71,000 | About 50,000 | At the limit |
| 700 | About 171,000 | About 105,000 | **Over the limit** |

At 700 passes, writes fell from about 47,000 to about 39,600. The free limit is 40,000.

These are estimates from a simulation with 600 students and 56 staff. Real use will vary.

## 6. Later changes, 28 December

| What was found or asked for | What was done | Tested |
|---|---|---|
| The JSON copy held only changed passes and was hidden in the Program folder | A complete, dated JSON file is saved next to the Excel file every night, and both are checked | 3,000 passes: every list matched the database |
| Imported students who hadn't signed in, and invited staff, were not in the backup | Both lists added | Yes |
| Every check for changes read the changed passes again | It reads only passes it doesn't have yet | 9,600 random comparisons with the true data, all equal |
| The associate warden was notified of every new request, and a deputy warden of their own call | The associate warden is notified when it is their turn. Nobody is notified of their own action | Yes |

JSON backup cases that also passed: a pass changed, 100 passes already removed from the app, the file open in another program, the saved copy cut short, the status file lost, and the second drive missing.

After these changes, all 35 logic tests and the browser tests passed again on a production build with made-up data. The signature drawing test was not repeated by itself; the sign-up test covers it.

## 7. Leave form and Chief Warden, 28 December

**Built**

| Part | What it does |
|---|---|
| Leave form (HL2) | A student who chooses **Leave** fills in the college's form. It goes to the tutor, the Academic Coordinator (AC) the student chose, then the HOD. The wardens get it after that |
| ACs and HODs | The admin chooses them for each department on the **Academics** page. First years of every department share one HOD |
| Rejecting | A reason is required. The student sees it and can correct the form and send it again |
| Printed form | The finished HL2 form as a PDF, with all the signatures |
| Associate Warden | The new name of the role that gives the final approval. It was called Chief Warden |
| Chief Warden | A new role above all the wardens, for every block |
| Backup | The Excel and JSON files include the leave form, its approvals, and each department's ACs and HOD |

**Errors found and fixed**

| Level | Error | Fix |
|---|---|---|
| High | The database rules would have let a student who bypassed the app move their own leave past the tutor, AC and HOD | Only the app's server can change requests now. 20 of 20 direct attempts gave the right result |
| Medium | The guides said the Associate Warden was the Deputy Warden | Corrected in every guide |
| Low | The Chief Warden's menu broke onto two lines | Shortened |

Some checks also failed because of mistakes in the tests themselves, such as two programs using the same port. Those were corrected and the checks were run again.

**Test results on the final code**

| Test | Result |
|---|---|
| App rules, including who may approve what | 46 of 46 passed |
| Database rules | 20 of 20 passed |
| Lists compared with the true data in random order | 9,600 of 9,600 equal |
| Chrome: 15 groups of checks, every role | 451 of 451 passed |
| Backup program with 3,000 passes, damaged files and a missing drive | Passed |

**Database use with the leave form**, if 1 request in 5 is leave:

| Passes in one day | Reads (free limit 50,000) | Writes (free limit 40,000) |
|---|---|---|
| 200 | About 38,000 | About 12,000 |
| 300 | About 53,000, **over** | About 19,000 |
| 700 | About 112,000, **over** | About 43,000, **over** |

**Not tested yet:** the live website, real Google sign-in and the server PC.

## 8. Student search and department accounts, 28 December

**Built**

| Part | What it does |
|---|---|
| Find a student | A search box on the dashboard of the wardens, and on Leave Requests for the tutor, AC and HOD. It finds a student by register number or the start of the name, and shows their details and latest requests |
| Who finds whom | Tutor: their classes. AC: their department. HOD: their department's years 2 to 4, or all first years. Deputy warden: their floors. Associate Warden: their blocks. Chief Warden: everyone |
| Test departments | CSE, IT and MECH, each with its own ACs and HOD |
| Login check | `npm run check:logins` tries every test login and checks that the guides list them all |

An AC or HOD sees only a student's leave requests, not ordinary outpasses. While a warden is away, the substitute finds their students instead.

**Errors found and fixed**

| Level | Error | Fix |
|---|---|---|
| High (testing only) | The Associate Warden's login didn't work. The app had been started before that account was added | The account was added to the running app, and every login was tried |
| Low (testing only) | All the test students had the same phone number | Each has their own |

**Test results**

| Test | Result |
|---|---|
| Every test login: 18 staff and 33 students | All work |
| App rules | 48 of 48 passed |
| Database rules | 20 of 20 passed |
| Chrome: 16 groups of checks | 528 of 528 passed |

**Not tested yet:** the live website, real Google sign-in and the server PC.

**Later on 28 December:** after the HOD approved, the student saw only the leave form, and the print buttons were at the bottom of a long page. Now **Print Outpass** and **Print Leave Form** appear together once the pass is issued, on the dashboard and near the top of the request. Checked again: 139 of 139 browser checks on the affected pages, and 48 of 48 app rules.

## 9. Going live and the new academic year, 28 December

**Put live:** everything in sections 7 and 8, as version `25144f0`. Both addresses, <https://outpass.asmesrit.com> and <https://srit-outpass-one.vercel.app>, showed the login and sign-up pages, and pages that need a login still asked for one.

**Built afterwards**

| Part | What it does |
|---|---|
| New Academic Year | Shows a preview, then moves years 1 to 3 up with their tutors and turns off year 4 logins. Needs a backup from the last 2 days. Chosen students can be kept back, and it can be undone for 30 days |
| Clear last year's passes | Removes finished passes from before the new year, but only those already in the backup |
| App Check | Lists what could stop the app: no backup, one admin, a floor without a warden, a class without a tutor, a nearly full database |
| Reminders to the admins | Every day from June until the new year is started, and once a week while App Check lists something |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | What the admin does each month and each year, without a developer |

**Test results**

| Test | Result |
|---|---|
| App rules, including 800 students, a stop partway and a double press | 55 of 55 passed |
| New Academic Year in Chrome, with 150 extra students | 36 of 36 passed |
| Chrome: all 16 earlier groups of checks, every role | 533 of 533 passed |
| Database rules | 20 of 20 passed |

**Not tested yet:** pages behind the login on the live site, real Google sign-in and the server PC.

## 10. Testing on the live site, 29 December

**Added**

| Part | What it does |
|---|---|
| Test accounts on the live site | 18 staff and 33 students with a separate password that isn't on GitHub. One command removes them and everything they made. See [TESTER_GUIDE.md](TESTER_GUIDE.md) |
| Clear login messages | Says whether the password is wrong, the connection is slow, or the app has a problem |

**Errors found and fixed**

| Priority | Error | Fixed by |
|---|---|---|
| High | When a phone lost its connection and got it back, the page reloaded, so a half-filled leave form was cleared | The page stays as it is |
| High | The installed app was allowed to keep a leave form PDF, with the family's address and phone numbers, in the phone's storage | It is never stored, like the pass PDF |
| High | If the connection stalled, the login page said "Signing in..." for ever | It stops after 20 seconds and says why |
| Medium | A wrong password showed "Firebase: Error (auth/wrong-password)" | It says "Invalid login or password." |
| Medium | Another website could show the app inside its own page, where a warden could be tricked into pressing a button | Browsers now refuse that |
| Medium | README.md told developers to run `npm run dev`, which uses the real database | Rewritten |
| Medium | An old, unneeded script wrote made-up data to the live site | Removed |

**On the live site,** with the test accounts and in Chrome: every login worked, and so did the whole path of an outpass and of a leave form, group call times, approving many at once, a rejected leave, first years, finding a student, the Back button and the Chief Warden. This was done before the fixes above were put live.

- Two groups of checks stopped once because a login got no answer. They passed when run again.
- One check expected 2 waiting requests and found 3, because of an older request on the live site. The two test requests were then approved one by one.

**Not tested yet:** joining with a real college Google account, scanning with a phone's camera, and the server PC.

**Results on the final code, on the PC**

| Test | Result |
|---|---|
| App rules | 55 of 55 passed |
| Chrome: 18 groups of checks, every role | 589 of 589 passed |
| Database rules | 20 of 20 passed |
| Adding and removing the live test accounts | 37 of 37 passed |

## 11. 1,000 students at once, 30 December

**Errors found and fixed**

| Priority | Error | Fixed by |
|---|---|---|
| High | A student already outside could cancel the pass, so the return couldn't be recorded | Refused once the student has left |
| High | Two people acting on one pass at the same moment both succeeded | The second one is told that the pass changed |
| High | A new server read the whole waiting list again for every student | They share one load. 300 people with 200 waiting passes now use 200 reads |
| Medium | Approve all and Allot to all refused more than 300 passes | Up to 2,000, saved in groups |
| Medium | After New Year, the last digits of a December pass found nothing, and the year used the server's clock | Searches both years, and uses India time |

**Test results on the fixed code**

| Test | Result |
|---|---|
| App rules | 60 of 60 passed |
| Chrome: 18 groups of checks, every role | 589 of 589 passed |
| Database rules: nobody can open the database directly | 11 of 11 passed |
| Same-moment actions and break-in attempts | 24 of 24 passed |
| 1,000 students: login, request, approvals, exit and return | Passed. All were logged in within 2.1 seconds |

**Not tested yet:** the same number of people on the live site, a phone's camera, joining with a real college Google account, and the server PC.
