# Setting up the daily backup on the server PC

This is done **once**. Afterwards the server PC saves all Outpass data every night at 11:59 PM by itself, as an Excel file and a JSON file, together with the signature pictures.

The Gate Pass app has its own backup, which runs on the same PC in its own folder. Its setup is the same, with its own key and setup file.

## Before you start

- The new version of the app must be live on the real website.
- The server PC runs Windows 10, 11 or Server 2016 or newer, and its clock is set to India time.
- You can log in to that PC with an administrator account.
- You know the admin login of the Outpass app.
- Ask IT to leave `*.asmesrit.com` out of the Sophos HTTPS scanning. Otherwise the backup may not reach the site.
- Nothing has to be installed. Excel is only needed to open the files.

## Set it up

1. On the server PC, open the Outpass website and log in as **admin**.
2. Open **Settings**, then press **Daily Backup**.
3. Press **Create Key**, then **Copy Key**. The key is shown only once.
4. Click **download the setup file**.
5. Open the Downloads folder and double-click **Outpass-Backup-Setup.cmd**.
   - If Windows says "Windows protected your PC", press **More info**, then **Run anyway**.
   - When Windows asks for permission, press **Yes**. A second black window opens. Use that one.
6. Answer the questions:

| Question | What to do |
|---|---|
| Folder for the backups | Press **Enter** to accept the suggested folder |
| Second folder for a copy | Type a folder on another drive, such as `E:\Outpass Copy`. It must already exist. Press **Enter** to skip |
| Paste the backup key | Right-click in the window to paste, then press **Enter** |

7. Wait for the green **DONE** line. The first backup is saved.
8. In the app, refresh the **Daily Backup** page. It shows the time, the file and the computer's name.
9. Delete the setup file, then log out of the app.

## Check it for 3 nights

Each morning, open the **Daily Backup** page.

| Night | Last backup is about 11:59 PM | Both files have that night's date |
|---|---|---|
| 1 | ☐ | ☐ |
| 2 | ☐ | ☐ |
| 3 | ☐ | ☐ |

On the second evening, shut the PC down before 11:59 PM and start it the next morning. The missed files should appear within about an hour of starting.

## What is saved

Two files per night. **Each one holds everything so far.**

| File | Use it for |
|---|---|
| `Outpass_2026-12-28.xlsx` | Reading and printing in Excel |
| `Outpass_2026-12-28.json` | Putting the data back into a database. It holds every detail of each record |

Both hold these lists: Passes, Students, Staff, Hostels, Wardens, Substitutes, Departments, First-Year HOD, Tutors, imported students who haven't signed in yet, and invited staff.

- Every signature used on a pass or profile is saved once as a picture in the **Signatures** folder. In the JSON file, `/api/signature/NAME` means the picture `NAME.png`.
- Passwords are not included.
- Notifications older than 30 days are deleted from the app after each backup, to save space. They are not in the files.
- Old passes that the admin removes from the app stay in the later backup files.
- The app has no button for putting a backup back. A developer can do it from the JSON file.

## Keep it safe

The files hold students' and parents' phone numbers.

- Only administrators of the PC can open the folder. Windows may ask you to press **Continue**.
- Signatures could be misused, so never share the **Signatures** folder.
- Keep a second copy on another drive. If the PC's disk fails, passes already removed from the app exist only in these files.
- The JSON files grow through the year. The app warns the admin when the PC has less than 10 GB free. You can then move older files to another drive, but keep the newest ones and the **Signatures** folder.
- Never delete the **Program** folder, and never share the backup key.

## If something goes wrong

The admin gets a notification when a night is missed.

| What you see | What to do |
|---|---|
| "Backup missed" in the app | Check that the PC is on and has internet. It tries again every hour |
| "The site refused the backup key" | Press **Replace Key** on the Daily Backup page, then run the setup again with the same folder |
| "The site could not be reached" | Check the internet, then ask IT about the Sophos setting above |
| "The reply was not a picture" | The firewall is probably changing the replies. Ask IT about the Sophos setting above |
| "The second copy could not be saved" | Connect the second drive again |
| "The file holds fewer passes than before" | Keep all older files and tell the developer |
| "Already has other files in it" | Choose a new folder, not one used for something else |

**To save a backup straight away,** right-click **Back Up Now.cmd** in the backup folder and choose **Run as administrator**.

**To see what happened,** open `Program\backup.log` in the backup folder.

**To stop the backups,** open **Task Scheduler** in Windows and delete **Outpass Daily Backup**. The saved files stay.

**To move to a new PC,** copy the whole backup folder to it first. Then create a new key and run the setup there, choosing that same folder.
