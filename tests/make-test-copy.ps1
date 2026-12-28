# Makes a separate, production-built test copy of the app in "$S\iso" (port 3200), so the open app is left alone.
param([Parameter(Mandatory)]$S)
$W=(Resolve-Path "$PSScriptRoot\..").Path
$i="$S\iso"
robocopy $W $i /MIR /XD "$W\.git" "$W\.next" "$i\.next" /XF ".env*" "_*.mjs" /NFL /NDL /NJH /NJS /NP | Out-Null
$f=[IO.File]::ReadAllText("$i\firebase.json")|ConvertFrom-Json
$f.emulators=[pscustomobject]@{auth=@{port=9299};firestore=@{port=8288;websocketPort=8289};hub=@{port=4820};logging=@{port=4830};ui=@{enabled=$false}}
$u=New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllText("$i\firebase.json",($f|ConvertTo-Json -Depth 9),$u)
$p=[IO.File]::ReadAllText("$i\package.json").Replace(' --ui','');[IO.File]::WriteAllText("$i\package.json",$p,$u)
$l=[IO.File]::ReadAllText("$i\scripts\local-test.mjs").Replace('"dev", "--host','"start", "--host');[IO.File]::WriteAllText("$i\scripts\local-test.mjs",$l,$u)
Set-Location $i
$env:NEXT_PUBLIC_AUTH_EMULATOR_URL='http://127.0.0.1:9299';$env:NEXT_PUBLIC_FIREBASE_API_KEY='local-testing';$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN='demo-srit-outpass.firebaseapp.com';$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID='demo-srit-outpass';$env:NEXT_PUBLIC_FIREBASE_APP_ID='local-testing';$env:NEXT_PUBLIC_APP_URL='http://localhost:3200';$env:QR_SIGNING_SECRET='local-testing-only'
npx.cmd next build --webpack
