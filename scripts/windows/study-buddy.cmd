@echo off
rem study-buddy unter Windows starten: Dev-Server in WSL, danach Browser.
rem Aufruf: Doppelklick, oder "study-buddy.cmd --kein-browser" (nur Server starten).
rem Anpassen, falls die WSL-Distribution oder der Datenpfad anders heissen.
setlocal
set "DISTRO=k3d-dev"
set "PORT=5181"
set "DATA=/mnt/f/study-buddy-content/_built"
set "URL=http://localhost:%PORT%/"

curl.exe -s -f -o NUL --max-time 2 "%URL%" && goto open

echo study-buddy wird gestartet ...
start "study-buddy (Fenster offen lassen)" /min wsl.exe -d %DISTRO% --cd ~ -- bash -lc "cd ~/study-buddy && STUDY_BUDDY_DATA=%DATA% exec npx vite --port %PORT% --strictPort"

set /a TRIES=0
:wait
curl.exe -s -f -o NUL --max-time 2 "%URL%" && goto open
set /a TRIES+=1
if %TRIES% geq 60 goto fail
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
