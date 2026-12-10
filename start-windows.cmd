@echo off
rem study-buddy unter Windows ohne WSL starten: Doppelklick im Repo-Ordner.
rem Beim ersten Start werden die Abhaengigkeiten installiert (npm install, einige Minuten).
rem Lernpakete liegen danach in _built\ im Repo-Ordner. "start-windows.cmd --kein-browser" startet nur den Server.
rem Anderer Port: vorher "set STUDY_BUDDY_PORT=5191" (Standard 5181).
setlocal
cd /d "%~dp0"
if defined STUDY_BUDDY_PORT (set "PORT=%STUDY_BUDDY_PORT%") else (set "PORT=5181")
set "URL=http://localhost:%PORT%/"

where node >NUL 2>NUL
if errorlevel 1 (
  echo Node.js fehlt. Bitte die LTS-Version von https://nodejs.org installieren und dieses Fenster neu starten.
  pause
  exit /b 1
)

rem Windows-Kurzpfade (C:\Users\VORNAM~1\...) in den Langpfad wandeln, sonst liefert Vite seinen Client nicht aus
for /f "usebackq delims=" %%L in (`node -p "require('fs').realpathSync.native(process.cwd())"`) do cd /d "%%L"

curl.exe -s -f -o NUL --max-time 2 "%URL%" && goto open

if not exist node_modules\vite (
  echo Erster Start: Abhaengigkeiten werden installiert ...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo npm install ist fehlgeschlagen. Ausgabe oben pruefen.
    pause
    exit /b 1
  )
)

echo study-buddy wird gestartet ...
start "study-buddy (Fenster offen lassen)" /min cmd /c "npx vite --port %PORT% --strictPort"

set /a TRIES=0
:wait
curl.exe -s -f -o NUL --max-time 2 "%URL%" && goto open
set /a TRIES+=1
if %TRIES% geq 90 goto fail
ping -n 2 127.0.0.1 >NUL
goto wait

:open
if /i "%~1"=="--kein-browser" goto end
start "" "%URL%"
goto end

:fail
echo study-buddy antwortet nicht auf %URL%. Fenster "study-buddy" auf Fehler pruefen.
pause
exit /b 1

:end
endlocal
