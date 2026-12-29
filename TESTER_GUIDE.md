# Testing the live Outpass website

For the people who test the app before the launch. You need only a phone or a computer with Chrome.

**Website:** <https://outpass.asmesrit.com>

The project owner gives you the password. It isn't in this file, because this file is public.

## 1. Before you start

- This is the **real website** with made-up people. Use only the logins below.
- Type the login and password in the lower part of the login page.
- To be two people at once, use a normal Chrome window for one and an Incognito window (**Ctrl + Shift + N**) for the other.
- **Don't call the phone numbers.** They are made up, and could belong to somebody.
- The Admin and Chief Warden also see a few older requests that aren't from `TEST` students. Leave those alone: before **Approve all**, untick them.
- Several people can test at once. Agree first on who uses which students, so you don't change each other's requests.

## 2. Logins

| Role | Login | What they look after |
|---|---|---|
| Admin | `admin@outpass.test` | Everything |
| Chief Warden | `chiefwarden@outpass.test` | Every block, and all the wardens |
| Associate Warden | `associatewarden@outpass.test` | Final approval, all blocks |
| Deputy Warden 1 | `deputy1@outpass.test` | Boys Block A: Ground and floor 1 |
| Deputy Warden 2 | `deputy2@outpass.test` | Boys Block A: floors 2 and 3 |
| Deputy Warden 3 | `deputy3@outpass.test` | Girls Block A |
| Tutor | `tutor@outpass.test` | CSE A, IT A and MECH A |
| ACs | `ac1.cse@outpass.test`, `ac2.cse@outpass.test`, `ac1.it@outpass.test`, `ac2.it@outpass.test`, `ac1.mech@outpass.test` | Their own department |
| HODs | `hod.cse@outpass.test`, `hod.it@outpass.test`, `hod.mech@outpass.test` | Years 2 to 4 of their department |
| First-year HOD | `hod.firstyear@outpass.test` | First years of every department |
| Security | `security@outpass.test` | The gate |
| Print Shop | `printshop@outpass.test` | Printing passes |

| Students | Department | Deputy warden |
|---|---|---|
| `TEST001`, `TEST101` to `TEST110` | CSE, year 2 | Deputy Warden 1 |
| `TEST002` | CSE, year 2 | Deputy Warden 2 |
| `TEST201` to `TEST210` | IT, year 3 | Deputy Warden 2 |
| `TEST301` to `TEST305` | MECH, year 2 | Deputy Warden 3 |
| `TEST003`, `TEST306` to `TEST310` | MECH, year 1 | Deputy Warden 3 |

## 3. What to test

The steps are in section 5 of [LOCAL_TESTING.md](LOCAL_TESTING.md#5-what-to-test). Do them in this order:

| Order | Tests | About |
|---|---|---|
| 1 | A, J, M | One outpass from the request to the return, wrong times, scanning |
| 2 | A2, A3, A4 | Leave with the leave form, a rejected leave, first years |
| 3 | K, K2, K3, L, M2 | Many students at once, parent's phone, substitute warden, Chief Warden |
| 4 | A5, D, G | Finding and moving students, access code limits |
| 5 | E and F | A new student joins. See below |

**Use a phone for the student and the security guard.** Those are the people who will use phones every day. Camera scanning can only be tested on a real phone: show the student's QR code on one phone and scan it with another.

**Tests E and F on the live site:** there is no test version of the Google window. Use a real `@sritcbe.ac.in` Google account that has never been used in this app, and choose **Boys Block A** or **Girls Block A** in the form. That account stays in the app afterwards, so note which one you used.

## 4. Please don't do these on the live site

- **New Academic Year** (Test N3). It would move every student.
- **Remove Old Passes**, **Clear last year's passes** and **Daily Backup** (Test N).
- Changing or turning off accounts, blocks or wardens that aren't in the lists above.
- Importing real students.

Test these on a PC instead. See [HOW_TO_RUN.md](HOW_TO_RUN.md).

## 5. Reporting a problem

For each problem, send:

1. The login you used
2. The page, and what you pressed
3. What happened, and what you expected
4. The date and time
5. Your phone or computer, and a screenshot

---

## For the project owner

Run these in the `web` folder on the project PC:

| Command | What it does |
|---|---|
| `npm.cmd run testers:add` | Adds the test accounts to the live site, or puts them back as they were |
| `npm.cmd run testers:check` | Tries every login on the live site |
| `npm.cmd run testers:remove` | Shows what would be removed. Removes nothing |
| `npm.cmd run testers:remove -- --yes` | Removes the test accounts, their requests and the test blocks |

- The password is in `TESTER_LOGINS.md`, one folder above `web`. Never move that file into `web`.
- **Remove the test accounts before real students start.** One of them is an admin.
- If a tester joined with a real Google account, move that student out of the test block on the **Users** page first. The remove command tells you if this is needed.
