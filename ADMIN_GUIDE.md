# Looking after the Outpass app

For the hostel admin. You don't need to know any code: everything here is done in the app.

Sign in as an admin at <https://outpass.asmesrit.com>. The pages below are under **Settings**, in
**Looking After the App**.

## Every day: nothing

The app runs by itself. If something needs you, a notification appears on the bell at the top.
Please open the app at least once a week, because the reminders are only shown inside it.

| Notification | What to do |
|---|---|
| **Daily backup missed** | See "If the backup is missed" below |
| **App Check: … to put right** | Tap it. Each item has a link to the page that fixes it |
| **Start the new academic year** | See "Once a year" below. It comes every day from 1 June until it is done |

## Once a month (5 minutes)

- [ ] **App Check**: it should say "Everything is in order".
- [ ] **Daily Backup**: the last backup should be from last night.
- [ ] On the server PC, open last night's Excel file and check that it opens.
- [ ] Copy one backup file to a second place, such as a college drive that only you can open.

## To get the passes between two dates

1. Open **Export Passes**, from **Settings** or **All Passes**. Wardens find it on their dashboard.
2. Choose the start and end dates, then press **Download CSV**. The file opens in Excel.

Passes are chosen by the day the student leaves, and both dates are included, up to one year at a
time. The Admin and Chief Warden get every block. Other wardens get only their own students. Passes
already removed from the app are only in the nightly backup files. The file has phone numbers and
addresses, so keep it private.

## When a staff member leaves or joins

1. **Users**: add the new person and give them their role.
2. **Hostels** (wardens) or **Academics** (tutors, Academic Coordinators, HODs): put the new person in
   the old one's place.
3. **Users**: switch the old account to Inactive. Don't delete it: old passes still show the name.
4. **App Check**: make sure that nothing new is listed.

**Always keep at least two admins.** If the only admin leaves, nobody can manage the app.

A warden who is only away for a while doesn't need any of this. They choose a stand-in themselves
on their **Substitute** page.

## Once a year: the new academic year

Do this after the results are final, and **before** adding the new first years.

1. Open **Daily Backup** and check that last night's backup was saved.
2. Open **New Academic Year** and press **Check First**. Nothing changes yet.
3. Look at the list of students who are still out. It is better to wait until they are back.
4. Under **Keep some students in their present year**, add anyone who is repeating the year.
5. Type the year it shows, and press **Start**. Keep the page open until it says **Finished**. If the
   connection is lost, open the page again and press **Continue**.
6. **Academics**: choose tutors for the new first-year classes, and check the HODs and coordinators.
7. **Students** page: create access codes for the new first years, or import them from an Excel list.
8. **App Check**: put right whatever is listed.
9. Once you are sure that everything is correct, use **Clear last year's passes** on the New Academic
   Year page. Those passes stay in the backup files on the server PC, so **keep those files**.

Started by mistake? Press **Undo** on the same page, within 30 days.

What happens to the students:

| Students | Result |
|---|---|
| Years 1, 2 and 3 | Move up one year. Class, block, floor and room stay the same |
| Year 4 | Can no longer sign in. Their details are kept |
| First years added in the last 60 days | Stay in year 1, unless you remove them from the list |

If a student changes room or class, correct it on the **Users** page.

## If the backup is missed

1. Check that the server PC is on and connected to the internet.
2. Restart it. A missed backup is saved once the PC is back on.
3. Open **Daily Backup** in the app and read the error, if there is one.
4. If it says that the key is wrong, or the PC was replaced, set it up again with
   [SERVER_PC_BACKUP_SETUP.md](SERVER_PC_BACKUP_SETUP.md).

While backups are missed, the app itself keeps working. It only refuses to remove old passes or to
start a new year.

## If the app doesn't open

1. Try another phone on mobile data. If it opens there, the college network is blocking it: ask IT.
2. If it shows an error on every phone, wait 10 minutes and try again.
3. If it stops working on a very busy day and comes back the next afternoon, the free database limit
   was reached. Ask for the paid Firebase plan (Blaze).
4. If it still doesn't work, contact whoever holds the accounts below. [HANDOVER.md](HANDOVER.md) has
   the details that a developer needs.

Until it is back, use paper passes.

## Accounts the college must keep

The app stops if any of these is closed or not paid for. They should belong to a college email, with
two people able to sign in. **Fill in the names on your own printed copy, not here**: this file is
public.

| Account | What it is for |
|---|---|
| Firebase (Google) | The database and the logins |
| Vercel | Runs the website |
| GitHub | Keeps the code |
| Domain `asmesrit.com` | The web address. **It has to be renewed** |
