# SRIT Outpass

Outpasses and leave forms for the hostel students of SRIT: request, approval, QR check at the gate and return.

**Live site:** <https://outpass.asmesrit.com>

| I want to | Read |
|---|---|
| Try the app on my own computer | [HOW_TO_RUN.md](HOW_TO_RUN.md) |
| Test the live site before the launch | [TESTER_GUIDE.md](TESTER_GUIDE.md) |
| Test each feature step by step | [LOCAL_TESTING.md](LOCAL_TESTING.md) |
| Look after the app as its admin | [ADMIN_GUIDE.md](ADMIN_GUIDE.md) |
| Continue the development | [HANDOVER.md](HANDOVER.md) |
| Set up the nightly backup | [SERVER_PC_BACKUP_SETUP.md](SERVER_PC_BACKUP_SETUP.md) |
| Run the automatic tests | [tests/README.md](tests/README.md) |

**Don't run `npm run dev`.** It uses the real database. Start the app with `START-LOCAL-TEST.cmd` instead.

Built with Next.js and Firebase (Auth and Firestore). A push to `main` updates the live site.
