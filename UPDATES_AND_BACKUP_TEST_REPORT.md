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
- A small program on the server PC saves an Excel file at 11:59 PM. If the PC was off, it saves the file after it starts again.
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

| Passes in one day | Reads | Free limit of 50,000 |
|---|---|---|
| 100 | About 24,500 | Safe |
| 200 | About 42,800 | Just fits |
| 300 | About 61,800 | **Over the limit** |

These are estimates with 600 students and 56 staff. The nightly backup adds roughly 1,000 reads.
