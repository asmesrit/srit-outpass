# Testing the Outpass app on your own computer

This guide lets you run the whole app on a Windows computer and try it as a student, tutor, warden, security guard or admin.

Everything uses **made-up data on your computer**. It never touches the real students, passes or accounts, so you can press any button safely.

## 1. Install two programs (first time only)

| Program | Which version | Where |
|---|---|---|
| Node.js | The **LTS** version | <https://nodejs.org> |
| Java | Version **25** or newer | <https://adoptium.net> |

Keep the default choices while installing. Then **restart the computer**.

To check them, open **PowerShell** from the Start menu and run these one at a time. Each should print a version number.

```powershell
node -v
java -version
```

## 2. Get the app ready (first time only)

1. Open the `web` folder in File Explorer. It is the folder this guide is in.
2. Click the address bar, type `cmd` and press **Enter**. A black window opens.
3. Run this and wait for it to finish:

```
npm install
```

## 3. Start the app

**Easiest way:** double-click **START-LOCAL-TEST.cmd** in the `web` folder. It does steps 2 and 3 for you. See [HOW_TO_RUN.md](HOW_TO_RUN.md) if it doesn't start.

**Or type it yourself:**

In the same black window, run:

```
npm run local
```

- The first start needs the internet and takes a few minutes, because it downloads Google's Firebase test tools. Later starts are much quicker.
- When you see **Ready**, open <http://localhost:3000> in Chrome.
- The first time you open each page it can take a few seconds.
- Keep the black window open while you test.

**To stop,** click the black window and press **Ctrl + C**. If it asks "Terminate batch job", type `Y`.

**Every start begins with fresh data.** Anything you added is cleared, so you can always start again.

## 4. Test accounts

**The password for every account is `Outpass-Local-26`.** Type the login and password in the lower part of the login page.

| Role | Login | What they look after |
|---|---|---|
| Admin | `admin@outpass.test` | Everything |
| Chief Warden | `chiefwarden@outpass.test` | Every block, and all the wardens |
| Associate Warden | `associatewarden@outpass.test` | Final approval, all blocks |
| Deputy Warden 1 | `deputy1@outpass.test` | Boys Block A: Ground and floor 1 |
| Deputy Warden 2 | `deputy2@outpass.test` | Boys Block A: floors 2 and 3 |
| Deputy Warden 3 | `deputy3@outpass.test` | Girls Block A: all floors |
| Tutor | `tutor@outpass.test` | Every class with a test student: CSE A, IT A and MECH A |
| ACs of CSE | `ac1.cse@outpass.test`, `ac2.cse@outpass.test` | CSE, all years |
| ACs of IT | `ac1.it@outpass.test`, `ac2.it@outpass.test` | IT, all years |
| AC of MECH | `ac1.mech@outpass.test` | MECH, all years |
| HOD CSE | `hod.cse@outpass.test` | CSE, years 2 to 4 |
| HOD IT | `hod.it@outpass.test` | IT, years 2 to 4 |
| HOD MECH | `hod.mech@outpass.test` | MECH, years 2 to 4 |
| HOD First Year | `hod.firstyear@outpass.test` | First years of every department |
| Security | `security@outpass.test` | The gate |
| Print Shop | `printshop@outpass.test` | Printing passes |
| Student 1 | `TEST001` | Boys Block A, Ground, CSE A |
| Student 2 | `TEST002` | Boys Block A, floor 2, CSE A |
| Student 3 | `TEST003` | Girls Block A, floor 1, MECH A, year 1. Has no signature yet, so you can test drawing one |

Each deputy warden also has 10 more students: `TEST101` to `TEST110`, `TEST201` to `TEST210` and `TEST301` to `TEST310`. See [HOW_TO_RUN.md](HOW_TO_RUN.md#students-for-each-deputy-warden).

These accounts exist only on your computer. They do not work on the real website.

**Tip:** to be two people at once, use a normal Chrome window for one and an Incognito window (**Ctrl + Shift + N**) for the other.

## 5. What to test

Tick each box if it works. If something goes wrong, see "Reporting a problem" below.

### Test A: one pass from start to finish

- [ ] **Student 2:** press **New Request**, choose **Outpass**, give a reason, a leaving time a few minutes from now and a return time tomorrow, then submit.
- [ ] **Deputy Warden 1:** open **Allot Slots**. The request is **not** there, because floor 2 isn't theirs.
- [ ] **Deputy Warden 2:** the request **is** there. It is grouped under its leaving day. Pick a call time and press **Allot to all 1**.
- [ ] **Deputy Warden 2:** open the request from the dashboard and record that the parent approved. No real call is made.
- [ ] **Deputy Warden 2:** open the request and press **Sign & Approve**.
- [ ] **Associate Warden:** open the request and press **Sign & Approve**.
- [ ] **Student 2:** the pass is issued with a QR code, and the PDF opens.
- [ ] **Security:** open **Manual Entry** and try to record the student going out before the leaving time. The app refuses.
- [ ] **Security:** after the leaving time, record the student going out, then coming back in.

The tutor, AC and HOD are not asked for an ordinary outpass. Leave is in Test A2.

### Test A2: leave, with the HL2 leave form

- [ ] **Student 1:** press **New Request** and choose **Leave**. The leave form opens. Under **Your Academic Coordinator**, only the two CSE names are listed.
- [ ] Press **Submit Request** with the form empty. Each missing answer is pointed out. The **Optional** ones are not.
- [ ] Fill in the form, choose **Test AC CSE One** and submit.
- [ ] **Deputy Warden 1:** the request is **not** on the dashboard yet.
- [ ] **Tutor:** open **Leave Requests**. **Sign & Approve** works only after you tick that you called the parent. Approve it.
- [ ] **`ac2.cse`:** the leave is **not** in their list. **`ac1.cse`:** it is. Approve it.
- [ ] **HOD First Year:** the leave is **not** in their list. **HOD CSE:** it is. Approve it.
- [ ] **Deputy Warden 1:** the request has arrived. Finish it as in Test A.
- [ ] **Student 1:** while waiting, the request says both can be printed once the pass is issued. After the associate warden approves, **Print Outpass (PDF)** and **Print Leave Form (PDF)** are on the dashboard and near the top of the request. The form has every signature.

### Test A3: a rejected leave

- [ ] Send a leave request from `TEST101`. **Tutor:** press **Reject** and give a reason.
- [ ] **TEST101:** open the request. The reason is shown. Press **Correct and Send Again**. Everything is filled in already.

### Test A4: first years

- [ ] `TEST306` is a first-year MECH student. Start a leave request. The HOD is **Test HOD First Year** and the AC is **Test AC MECH One**.
- [ ] `TEST301` is a second-year MECH student. Their HOD is **Test HOD MECH**.
- [ ] `TEST201` is an IT student. Only the two IT names are listed, and the HOD is **Test HOD IT**.

### Test A5: finding a student

The **Find a student** box is on the **Dashboard** of the wardens, and on **Leave Requests** for the tutor, AC and HOD. Search by register number or by the start of the name.

- [ ] **Deputy Warden 1:** find `TEST101`. The class, room and phone numbers are shown. Press **Show requests** and open one.
- [ ] **Deputy Warden 1:** find `TEST201`. The app says none of your students match, because floor 2 isn't theirs. **Associate Warden:** the same search works.
- [ ] **`ac1.it`** and **HOD IT:** find `TEST201`. `TEST101` isn't found, because that student is in CSE.
- [ ] **HOD MECH:** `TEST301` is found, `TEST306` isn't. **HOD First Year:** the other way round.
- [ ] **Tutor:** type `Test Student`. The first 10 students are listed.

### Test B: hostel setup (Admin, Hostels page)

- [ ] Add a block with the floors `Ground, 1, 2`. Each floor shows "No deputy warden" in red.
- [ ] Under **Warden Assignments**, link a deputy warden to one floor. The red message on that floor goes away.
- [ ] Try to remove **Ground** from Boys Block A. The app refuses, because a student lives there.

### Test C: departments and classes (Admin, Academics page)

- [ ] Add a department with two classes.
- [ ] Assign the tutor to one of the classes.
- [ ] Try to remove **CSE A**. The app refuses, because students are in it.
- [ ] Under **Leave Form Approvers**, change the HOD of CSE to **Not chosen** and press **Save**. A CSE student in year 2 who chooses **Leave** now sees that the HOD is missing. Put the HOD back.

### Test D: moving a student (Admin, Users page)

- [ ] **Student 1:** send a request. It goes to Deputy Warden 1.
- [ ] **Admin:** open the **Students** list, change Student 1 to floor 3 and press **Save**.
- [ ] **Deputy Warden 2:** the request is now in their list instead.

### Test E: a new student joins with an access code

- [ ] **Deputy Warden 1:** open **Students**, then **Access Codes**, and press **Create Code**. A code such as `K7M-4QX` appears, marked **Open**. Only Boys Block A can be chosen.
- [ ] In an Incognito window, on the login page, press **Sign up with an access code**. Type a wrong code first. The app refuses it.
- [ ] Type the real code and press **Continue**, then press the **Continue with your sritcbe.ac.in account** button. A test version of the Google window opens.
- [ ] Press **Add new account**, type any made-up address ending in `@sritcbe.ac.in`, then press the sign-in button.
- [ ] Fill in the form. After you choose the year, class, block and floor, the deputy warden, associate warden and class tutor fill in by themselves.
- [ ] Draw a signature, then press **Continue**. The page says **Waiting for approval**, and the menu has no **New Request**.

### Test F: approving a new student

Do Test E first, and keep both windows open.

- [ ] **Deputy Warden 1:** the bell shows a new notification. Open **Students**. The new student is listed with their details.
- [ ] **Deputy Warden 3:** open **Students**. The student is **not** there, because it is a different block.
- [ ] **Deputy Warden 1:** press **Reject**, type a reason and send it.
- [ ] **New student:** press **Refresh**. The reason is shown above the form. Correct something and press **Send Again**. No new code is needed.
- [ ] **Deputy Warden 1:** press **Refresh**, then **Correct Details**, change the room number and save. Then press **Approve**.
- [ ] **New student:** press **Refresh**. The normal dashboard opens and **New Request** works.
- [ ] **Deputy Warden 1:** under **Correct a Student's Details**, find `TEST001`. Now try `TEST003`. It isn't found, because that student is in another block.

### Test G: access code limits

- [ ] **Deputy Warden 1:** try a code for 25 hours, then one for 51 students. The app refuses both.
- [ ] **Deputy Warden 1:** press **Stop** on a code. It moves to **Finished**, and a new student can no longer use it.
- [ ] **Associate Warden:** there is no **Students** page in the menu.
- [ ] **Admin:** open **Students**, then **Access Codes**. Every code is listed, with who created it. Create one for **All blocks** with the number of students left empty.
- [ ] **Admin:** open **Settings**, change a limit under **Access Codes** and press **Save Limits**. The new limit applies to the next code.

### Test H: importing students from Excel (Admin)

- [ ] Open **Students**, then **Import from Excel**, and press **Download the template**.
- [ ] Fill in two students. Give them college emails ending in `@sritcbe.ac.in`, and use the blocks, floors and classes on the **Help** sheet. Add a third with a class that doesn't exist.
- [ ] Choose the file and press **Check File**. Two students are **Ready**. The third is in red with the reason. Nothing is saved yet.
- [ ] Press **Import 2 Students**. Both appear under **Imported, Not Signed In Yet**.
- [ ] In an Incognito window, press **Sign in with Google** on the login page, then **Add new account**, and use one of the two emails. The student gets in without a code or approval, and **My Profile** shows the details from the file.

### Test I: signing in with a personal email

- [ ] **Student 1:** open **My Profile**. Under **Personal Email**, save a made-up address such as `one@gmail.com`.
- [ ] In an Incognito window, press **Sign in with Google** and use that address. The app refuses it, because it isn't confirmed yet.
- [ ] **Student 1:** press **Confirm with Google** and choose the same address. It says **Confirmed**.
- [ ] In the Incognito window, try again. Student 1's dashboard opens.

### Test J: times that have passed

- [ ] **Student 1:** try a request with yesterday's date. The app refuses it.
- [ ] **Deputy Warden 1:** try to allot a call time that has already passed. The app refuses it.

### Test K: one call time for many students

- [ ] Send requests from `TEST201`, `TEST202` and `TEST203` for tomorrow, and from `TEST204` for the day after.
- [ ] **Deputy Warden 2:** open **Allot Slots**. Tomorrow's group comes first.
- [ ] Untick one student, pick a time and press the button. Only the ticked students get it.

### Test K2: approving many passes at once (Associate Warden)

- [ ] Take three requests from `TEST201`, `TEST202` and `TEST203` as far as the deputy warden's **Sign & Approve**.
- [ ] **Associate Warden:** open the dashboard. All three are listed and ticked. Untick one and press **Approve 2 ticked**. Those two passes are issued. The third stays, still unticked.
- [ ] Tick it and press **Approve all 1**. The list is empty and all three students have their pass.

### Test K3: changing the parent's phone number

- [ ] **Student 1:** open **My Profile**. Under **Parent's Phone**, type a new 10-digit number and press **Send to Associate Warden**. The old number stays as the current one.
- [ ] **Associate Warden:** the bell shows a notification. On the dashboard, under **Parent Phone Changes**, both numbers are shown. Press **Accept**.
- [ ] **Student 1:** the new number is now the current one.
- [ ] Send another number and let the associate warden press **Reject**. The number does not change, and the student is told.

### Test L: a substitute warden

- [ ] **Deputy Warden 1:** open **Substitute**, choose Deputy Warden 2, set the times from now until a few minutes later, and save.
- [ ] **Deputy Warden 2:** Deputy Warden 1's students now appear in the lists. **Deputy Warden 1** no longer sees them.
- [ ] After the end time, the students are back with Deputy Warden 1.

### Test M: scanning a QR code

- [ ] Log in as a warden, tutor or admin. **Scan QR** opens first. Scan a student's pass, or type the register number.
- [ ] The page shows all the details, and only the buttons that person may use.

### Test M2: the Chief Warden

- [ ] Send an outpass request from `TEST201` and one from `TEST301`. **Chief Warden:** both are on the dashboard, although they are in different blocks.
- [ ] Take one of them through every step alone, from the call time to the final approval. The pass page shows **(Chief Warden)** next to the name, because it was done in another warden's place.
- [ ] Open **Hostels** and link a warden to a block. Open **Insights** and **All Passes**.
- [ ] The menu has no **Users**, **Academics** or **Settings**. Those stay with the admin.

### Test N: the backup page (Admin)

- [ ] Open **Settings**, then **Daily Backup**. Press **Create Key**. A key is shown once.
- [ ] Press **Check** under **Remove Old Passes**. The app refuses, because there is no backup yet.

### Test N2: App Check (Admin)

- [ ] Open **Settings**, then **App Check**. It lists that no backup is working and that there is only one admin.
- [ ] Open **Hostels** and remove a deputy warden from a floor. App Check now lists that floor. Put the warden back.

### Test N3: a new academic year (Admin)

**This moves every test student up a year.** Do it last, or start the app again afterwards for fresh data.

- [ ] Open **Settings**, then **New Academic Year**. Press **Check First**. It asks for a backup first.
- [ ] Open a second black window in the `web` folder and run `npm.cmd run local:backup`. This makes the test app believe that a backup was saved. Press **Check Again**.
- [ ] Every first year is listed under **Keep some students in their present year**, because the test accounts are new. Press **Remove** next to one of them, so that this student moves up.
- [ ] Type the year it shows and press **Start**. When it says **Finished**, the student you removed is in year 2.
- [ ] Press **Check** under **Clear last year's passes**. Only finished passes are counted.
- [ ] Press **Undo**. The student is back in year 1.

Setting up the server PC itself is in [SERVER_PC_BACKUP_SETUP.md](SERVER_PC_BACKUP_SETUP.md). Do that with the real website, not this test version.

## 6. If something goes wrong

| What you see | What to do |
|---|---|
| `running scripts is disabled on this system` | PowerShell blocks `npm`. Use START-LOCAL-TEST.cmd, or type `npm.cmd run local` |
| `'npm' is not recognized` | Node.js isn't installed, or the computer wasn't restarted |
| `no longer supports Java version before 25` | Install Java 25 or newer, then restart |
| `java` is not recognized, or "Could not spawn java" | Install Java, then restart |
| `Port 9099 is not open` or `Port 3000 is in use` | The app is already running in another window. Close it, or restart the computer |
| `self-signed certificate` or `unable to verify` | The college firewall is blocking the download. Run `set NODE_OPTIONS=--use-system-ca` and try again in the same window, or use another internet connection |
| The login says "Invalid login or password" | Check the capital **O** and **L** and the two dashes in `Outpass-Local-26` |
| "Your time to fill in this form has run out" | Each student has 30 minutes to finish the form. Create a new code and start again |
| "Waiting for approval" doesn't go away | A deputy warden of that block, or the admin, must approve the student. Then press **Refresh** |
| You are asked to draw a signature | That is normal for Student 3 and for new students |

## 7. Reporting a problem

Please note these five things:

1. Which account you were using
2. Which page you were on
3. What you pressed
4. What happened, and what you expected
5. A screenshot (**Windows + Shift + S**)

## Please don't

- **Don't run `npm run seed:demo`.** That older command adds demo accounts to the **real** Firebase project.
- **Don't use `npm run dev` for testing.** It connects to the **real** data.
- **Don't share the `.env.local` file** or any file with `firebase-adminsdk` in its name. They are the keys to the real data.
