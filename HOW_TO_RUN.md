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
| Warden (Chief Warden) | `chiefwarden@outpass.test` |
| Associate Wardens (Deputy Wardens) | `deputy1@outpass.test`, `deputy2@outpass.test`, `deputy3@outpass.test` |
| Tutor | `tutor@outpass.test` |
| Security | `security@outpass.test` |
| Print Shop | `printshop@outpass.test` |
| Students | `TEST001`, `TEST002`, `TEST003` |

These accounts work only on your computer. For what to test, step by step, see [LOCAL_TESTING.md](LOCAL_TESTING.md).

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
