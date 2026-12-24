# Student Onboarding: Test Report

**App:** SRIT Hosteller Outpass
**Final test date:** 25 December 2026
**Result:** All five onboarding tasks are built. Every error found was fixed, and every test passes on the final code.
**Tested with:** made-up data on one computer. The live website, the real database and real Google sign-in have not been tested yet (see section 5).

## 1. What was built

| Task | What it does |
|---|---|
| 1. Hostel setup | The admin adds blocks, floors, departments and classes, and links each floor to its deputy warden |
| 2. Access codes | The admin or a deputy warden creates a code with a time limit and a student limit. New students need one to join |
| 3. Student form and approval | A new student fills in the form, then waits until the admin or a deputy warden of that block approves. A rejected student sees the reason, corrects the form and sends it again |
| 4. Import from Excel | The admin uploads a list of students. The app checks every row before saving. Imported students need no code or approval |
| 5. Personal email sign-in | A student confirms a personal email once, then can use either email with Google |

## 2. Final test results

| Test | What was checked | Result |
|---|---|---|
| App rules | Who can do what, limits, wrong details, moving students, and earlier features | 26 of 26 passed |
| Chrome: hostel setup | Blocks, floors, classes and wardens in the admin panel | 17 of 17 passed |
| Chrome: roles | Each kind of user signs in and sees only their own pages | 36 of 36 passed |
| Chrome: access codes | Create, use, expire, stop and limits | 38 of 38 passed |
| Chrome: form and approval | Join, wait, reject, send again, approve | 41 of 41 passed |
| Chrome: Excel import | A file made in Microsoft Excel, with good and bad rows | 20 of 20 passed |
| Chrome: personal email | Confirm, sign in, and refuse other people's emails | 18 of 18 passed |
| Chrome: one full pass | Request, approvals, QR pass, out and back in | 20 of 20 passed |
| Chrome: signature | Drawing with a mouse and a finger, on phone and computer sizes | 3 of 3 passed |
| Busy time | 60 students joining with one code at the same moment | 4 of 4 passed |
| Live-style build | Excel import and approval pages in the version made for the website | 4 of 4 passed |
| Older features | Main pages at phone and computer sizes | 63 of 63 passed |
| Code checks | Type check, code check and production build | Passed |

**Busy time:** with a limit of 20, exactly 20 of the 60 students got in. With no limit, all 60 did.

**Large import:** a list of 800 students used about 390 database reads in total, for checking and saving.

## 3. Errors found and fixed

### Task 1: hostel setup

| No. | Error | Fix |
|---|---|---|
| 1 | A signature couldn't be drawn in the local app, because a Chrome password warning covered the page | Changed the test password |
| 2 | The local app wouldn't start with Java 21 | The guide now asks for Java 25 |
| 3 | The local app was open to other computers on the network | It now opens only on the computer running it |
| 4 | Floors showed as "Floor Ground" | Shows "Ground" |
| 5 | An error message was squeezed beside a button | Moved it to its own line |
| 6 | Two menu names in the testing guide were wrong | Corrected |

### Task 2: access codes

| No. | Error | Fix |
|---|---|---|
| 7 | Many students got errors when 60 joined at the same moment | Sign-ups now take turns and try again by themselves |
| 8 | The admin menu didn't fit on tablets and small laptops | It changes to the ☰ button when there isn't enough room |
| 9 | Sign-up didn't check that a college email was verified (older problem) | Only verified college emails are accepted |
| 10 | The database rules allowed a profile without a code | Blocked |
| 11 | "Up to 1 hours" | Now "1 hour" |

### Task 3: student form and approval

| No. | Error | Fix |
|---|---|---|
| 12 | A mistake in the personal email showed an unclear message | The message now says what to correct |
| 13 | New Request still showed "Floor Ground" | Shows "Ground" |
| 14 | The database rules allowed a request to be created without going through the app, and so without approval | Blocked |
| 15 | The deputy warden's waiting list might have failed on the live database, which can need an extra setting for that kind of search | The search was changed so no extra setting is needed |

### Task 4: Excel import

| No. | Error | Fix |
|---|---|---|
| 16 | Staff invitations didn't check that the email was verified (older problem) | A verified email is now required |
| 17 | The preview said "2 Needs correcting" | Now "To correct" |

### Task 5: personal email sign-in

| No. | Error | Fix |
|---|---|---|
| 18 | A student could save another person's login email as their personal email, which could lock that person out | Refused |

## 4. Failures caused by the tests, not the app

| What failed | Reason | What was done |
|---|---|---|
| Some older tests, after task 3 | They expected the old form and notifications | Updated to match the new form |
| "Inactive student is kept out" | The test looked only at the first page of a long student list | The test now searches for the student. Passed |
| Six personal email checks on a second run | The email was already confirmed in the first run | Ran again with fresh data. Passed |
| Signature test in the final round | The student already had a signature from an earlier test, so the app correctly opened the dashboard | The test now opens the signature page itself. Passed |

## 5. Not tested yet

- Real Google sign-in with college and personal emails
- The real database with the new rules
- The live website, and real phones

Try these with one or two students before opening it to everyone.

## 6. Before students use it

1. Deploy the new database rules (`firestore.rules`). Uploading the code to GitHub does not do this.
2. In the admin panel, add the blocks, floors, departments and classes, then link the wardens and tutors.
3. Import the Excel list, or create an access code. New students can't join without one of these.
4. Tell deputy wardens to check the **Students** page for students waiting for approval.

## 7. Points to know

- **Parent's phone number:** an approved student can still change this in My Profile, without the warden checking it again. The college should decide whether to allow this.
- **Package warnings:** the package check (`npm audit`) lists 6 warnings from an older tool used to build the app. They don't come from the Excel packages added for task 4.

To repeat these tests by hand, follow [LOCAL_TESTING.md](LOCAL_TESTING.md), Tests A to I.
