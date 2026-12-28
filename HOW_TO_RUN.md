# How to run the Outpass app on your computer

This runs the app on a Windows computer with made-up data. It doesn't touch the real students or passes.

## 1. The right folder

Always start the app from the folder named **`web`**. On the project PC, its full path is:

```
D:\CODEBASE OF PASS APPS\SRIT OUTPASS SYSTEM FOR HOSTELLERS\web
```

```
CODEBASE OF PASS APPS
├── SRIT APPS PORTAL
├── SRIT VISITOR PASS APPLICATION
└── SRIT OUTPASS SYSTEM FOR HOSTELLERS
    └── web                      <- run the app from here
        ├── START-LOCAL-TEST.cmd <- double-click this
        ├── package.json         <- if you can see this file, you are in the right folder
        ├── HOW_TO_RUN.md
        ├── LOCAL_TESTING.md
        ├── backup-program
        ├── public
        ├── scripts
        └── src
```

- **Don't rename** `web`, or the files and folders inside it.
- The folders above `web` can have any name. If you download the code from GitHub, the folder is called `srit-outpass` or similar instead of `web`. That is fine.

## 2. Install these once

| Program | Version | Where |
|---|---|---|
| Node.js | LTS | <https://nodejs.org> |
| Java | 25 or newer | <https://adoptium.net> |

Restart the computer after installing.

## 3. Start the app

1. Open the `web` folder.
2. Double-click **START-LOCAL-TEST.cmd**. A black window opens.
3. Wait. The browser opens the app by itself. The first start on a computer needs the internet and can take several minutes.
4. Keep the black window open while you test.

If the browser doesn't open, go to <http://localhost:3000>.

**To stop,** click the black window and press **Ctrl + C**. If it asks "Terminate batch job", type `Y`.

**Every start begins with fresh data.** Anything you added is cleared.

## 4. Log in

The password for every account is `Outpass-Local-26`.

| Role | Login |
|---|---|
| Admin | `admin@outpass.test` |
| Chief Warden (over all wardens) | `chiefwarden@outpass.test` |
| Associate Warden (final approval) | `associatewarden@outpass.test` |
| Deputy Wardens | `deputy1@outpass.test`, `deputy2@outpass.test`, `deputy3@outpass.test` |
| Tutor | `tutor@outpass.test` |
| Academic Coordinators, CSE | `ac1.cse@outpass.test`, `ac2.cse@outpass.test` |
| Academic Coordinators, IT | `ac1.it@outpass.test`, `ac2.it@outpass.test` |
| Academic Coordinator, MECH | `ac1.mech@outpass.test` |
| HOD, CSE | `hod.cse@outpass.test` |
| HOD, IT | `hod.it@outpass.test` |
| HOD, MECH | `hod.mech@outpass.test` |
| HOD, first years | `hod.firstyear@outpass.test` |
| Security | `security@outpass.test` |
| Print Shop | `printshop@outpass.test` |
| Students | `TEST001`, `TEST002`, `TEST003`, and the 30 listed below |

These accounts work only on your computer. For what to test, step by step, see [LOCAL_TESTING.md](LOCAL_TESTING.md).

### Who approves whose leave

Only **Leave** goes to these people. An ordinary outpass goes straight to the wardens.

| Student | Tutor | Academic Coordinator (the student chooses) | HOD |
|---|---|---|---|
| `TEST001`, `TEST002`, `TEST101` to `TEST110` (CSE, year 2) | `tutor@outpass.test` | `ac1.cse@outpass.test` or `ac2.cse@outpass.test` | `hod.cse@outpass.test` |
| `TEST201` to `TEST210` (IT, year 3) | `tutor@outpass.test` | `ac1.it@outpass.test` or `ac2.it@outpass.test` | `hod.it@outpass.test` |
| `TEST301` to `TEST305` (MECH, year 2) | `tutor@outpass.test` | `ac1.mech@outpass.test` | `hod.mech@outpass.test` |
| `TEST003`, `TEST306` to `TEST310` (MECH, year 1) | `tutor@outpass.test` | `ac1.mech@outpass.test` | `hod.firstyear@outpass.test` |

### Check every login

If a login doesn't work, the app may have been started before that account was added. Close the black window and start the app again.

To try them all at once, keep the app running, open a second window in the `web` folder (click the address bar, type `cmd`, press **Enter**) and run:

```
npm run check:logins
```

It signs in as every account on this page and ends with **Every test login works**.

### Students for each deputy warden

Each deputy warden has 10 more students. Type the register number as the login. **The password is `Outpass-Local-26` for all of them.** They already have a signature, so they can request an outpass straight away.

**Deputy Warden 1** (`deputy1@outpass.test`): Boys Block A, CSE A, year 2

| Student login | Password | Name | Floor | Room |
|---|---|---|---|---|
| `TEST101` | `Outpass-Local-26` | Test Student 101 | Ground | G-01 |
| `TEST102` | `Outpass-Local-26` | Test Student 102 | Ground | G-02 |
| `TEST103` | `Outpass-Local-26` | Test Student 103 | Ground | G-03 |
| `TEST104` | `Outpass-Local-26` | Test Student 104 | Ground | G-04 |
| `TEST105` | `Outpass-Local-26` | Test Student 105 | Ground | G-05 |
| `TEST106` | `Outpass-Local-26` | Test Student 106 | 1 | 101 |
| `TEST107` | `Outpass-Local-26` | Test Student 107 | 1 | 102 |
| `TEST108` | `Outpass-Local-26` | Test Student 108 | 1 | 103 |
| `TEST109` | `Outpass-Local-26` | Test Student 109 | 1 | 104 |
| `TEST110` | `Outpass-Local-26` | Test Student 110 | 1 | 105 |

**Deputy Warden 2** (`deputy2@outpass.test`): Boys Block A, IT A, year 3

| Student login | Password | Name | Floor | Room |
|---|---|---|---|---|
| `TEST201` | `Outpass-Local-26` | Test Student 201 | 2 | 201 |
| `TEST202` | `Outpass-Local-26` | Test Student 202 | 2 | 202 |
| `TEST203` | `Outpass-Local-26` | Test Student 203 | 2 | 203 |
| `TEST204` | `Outpass-Local-26` | Test Student 204 | 2 | 204 |
| `TEST205` | `Outpass-Local-26` | Test Student 205 | 2 | 205 |
| `TEST206` | `Outpass-Local-26` | Test Student 206 | 3 | 301 |
| `TEST207` | `Outpass-Local-26` | Test Student 207 | 3 | 302 |
| `TEST208` | `Outpass-Local-26` | Test Student 208 | 3 | 303 |
| `TEST209` | `Outpass-Local-26` | Test Student 209 | 3 | 304 |
| `TEST210` | `Outpass-Local-26` | Test Student 210 | 3 | 305 |

**Deputy Warden 3** (`deputy3@outpass.test`): Girls Block A, MECH A. `TEST301` to `TEST305` are in year 2, and `TEST306` to `TEST310` in year 1

| Student login | Password | Name | Floor | Room |
|---|---|---|---|---|
| `TEST301` | `Outpass-Local-26` | Test Student 301 | Ground | G-01 |
| `TEST302` | `Outpass-Local-26` | Test Student 302 | Ground | G-02 |
| `TEST303` | `Outpass-Local-26` | Test Student 303 | Ground | G-03 |
| `TEST304` | `Outpass-Local-26` | Test Student 304 | Ground | G-04 |
| `TEST305` | `Outpass-Local-26` | Test Student 305 | Ground | G-05 |
| `TEST306` | `Outpass-Local-26` | Test Student 306 | 1 | 101 |
| `TEST307` | `Outpass-Local-26` | Test Student 307 | 1 | 102 |
| `TEST308` | `Outpass-Local-26` | Test Student 308 | 1 | 103 |
| `TEST309` | `Outpass-Local-26` | Test Student 309 | 1 | 104 |
| `TEST310` | `Outpass-Local-26` | Test Student 310 | 1 | 105 |

The tutor (`tutor@outpass.test`), the associate warden (`associatewarden@outpass.test`) and the chief warden (`chiefwarden@outpass.test`) look after all 30.

## 5. If it doesn't start

| What you see | Why | What to do |
|---|---|---|
| `npm.ps1 cannot be loaded because running scripts is disabled on this system` | Windows PowerShell blocks the `npm` command. The VS Code terminal can show this too | Double-click **START-LOCAL-TEST.cmd**, or type `npm.cmd run local` instead of `npm run local` |
| `Could not read package.json` or `ENOENT` | You are in the wrong folder | Go into the `web` folder first |
| `Missing script: "local"` | You have an older copy of the code | Get the latest copy |
| `Port 3000 is already in use` | The app is already running | Use the window that is open, or close it and start again |
| "Node.js is not installed" or "Java is not installed" | It is missing, or the computer wasn't restarted | Install it, then restart |
| `no longer supports Java version before 25` | Java is too old | Install Java 25 or newer, then restart |
| "The packages could not be installed" | The internet or college firewall blocked the download | Try again, or use another internet connection |

## 6. To type the commands yourself

Open the `web` folder, click the address bar, type `cmd` and press **Enter**. Then run:

```
npm install
npm run local
```

`npm install` is needed only the first time.

## Please don't

- **Don't run `npm run dev` or `npm run seed:demo`.** They connect to the **real** data.
- **Don't share `.env.local`** or any file with `firebase-adminsdk` in its name. They are the keys to the real data.
