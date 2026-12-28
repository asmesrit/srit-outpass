@echo off
title Outpass - local testing
cd /d "%~dp0"

echo.
echo  Starting the Outpass app with made-up test data...
echo.

if not exist "package.json" (
  echo  This file must stay inside the "web" folder, next to package.json.
  goto stopped
)

where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js is not installed. Get the LTS version from https://nodejs.org
  echo  Then restart the computer and try again.
  goto stopped
)

where java >nul 2>nul
if errorlevel 1 (
  echo  Java is not installed. Get version 25 or newer from https://adoptium.net
  echo  Then restart the computer and try again.
  goto stopped
)

for %%P in (3000 4000 8088 9099) do (
  netstat -ano | findstr /r /c:"127.0.0.1:%%P .*LISTENING" /c:"\[::1\]:%%P .*LISTENING" /c:"0.0.0.0:%%P .*LISTENING" >nul
  if not errorlevel 1 (
    echo  Port %%P is already in use. The app may already be running in another window.
    echo  Try http://localhost:3000 or close the other window first.
    goto stopped
  )
)

rem Lets the downloads work behind the college firewall.
set "NODE_OPTIONS=--use-system-ca"

if not exist "node_modules\next\package.json" (
  echo  First run: installing the app's packages. This takes a few minutes.
  call npm install
  if errorlevel 1 (
    echo  The packages could not be installed. Check the internet connection.
    goto stopped
  )
)

echo  Chrome or your usual browser opens by itself when the app is ready.
echo  Keep this window open while you test. Press Ctrl+C here to stop.
echo.
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 300;$i++){try{Invoke-WebRequest http://localhost:3000/login -UseBasicParsing -TimeoutSec 20|Out-Null;Start-Process http://localhost:3000;break}catch{Start-Sleep 2}}"
call npm run local

:stopped
echo.
echo  The app is not running. The reason is shown above.
pause
