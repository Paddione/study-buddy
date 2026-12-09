# Progress: study-buddy-sicherung

Prozent: 100 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/progress-endpoint.test.ts` → 5/5 grün gegen `progressMiddleware` (`src/server/progress.ts`): 204 ohne Sicherung, Schreiben/Lesen, atomar über temporäre Datei ohne Reste, Rotation auf 5 Stände (nach 8 Schreibvorgängen aktuell = 8, Rotation 7 … 3), Ablehnung unbekannter Paket-IDs (404), Pfad-Traversal und ungültiger Inhalte (400/404, Datei außerhalb unverändert), fremder `Origin` (403), Nicht-Loopback-Absender 192.168.1.20, 10.0.0.5, ::ffff:172.20.0.1 und ohne Adresse (403). Commit `225afcb`.
- 2026-12-10: Kriterium 2 — Beleg: Playwright `tests/e2e/backup.spec.ts` (desktop + mobile) grün: Übung DEMO01-IDS21 gelöst → `tests/.tmp/data/demo/progress.json` enthält `geloest`; neuer Browserkontext (leere IndexedDB) zeigt „1 von 6“ gelöst und „Stand vom …“; extern neuere Datei → modaler Dialog „Neuere Sicherung gefunden“ (Escape schließt nicht), „Sicherung laden“ übernimmt die Datei (2 von 6), „Browserstand behalten“ schreibt den Browserstand zurück, ältere Stände rotiert. `tests/e2e/fixtures.ts` entfernt Sicherungen je Test. Commit `225afcb`.
- 2026-12-10: Kriterium 3 — Beleg: Skript `scripts/windows/study-buddy.cmd` (CRLF), Kopie unter `C:\Users\PatrickKorczewski\OneDrive - Core-IT\Desktop\study-buddy.cmd` (`/mnt/c/Users/PatrickKorczewski/OneDrive - Core-IT/Desktop/study-buddy.cmd`, Shell-Ordner „Desktop“ laut `[Environment]::GetFolderPath('Desktop')`). Aus WSL: `cmd.exe /c <skript> --kein-browser` startete den Server (`curl http://localhost:5181/` in WSL → 200). Kaltstart aus WSL per `powershell.exe` mit `Start-Process … -PassThru; WaitForExit` (D6) mit Commit `92b6ffe`: Skript beendet nach 2 s mit Exitcode 0, `curl.exe -f http://localhost:5181/` unter Windows → 200, `GET http://127.0.0.1:5181/api/progress/srn2ps` unter Windows → 204 (Loopback über die WSL-Weiterleitung akzeptiert), `curl http://localhost:5181/` in WSL → 200, Serverprozess `node /home/patrick/study-buddy/node_modules/.bin/vite --port 5181 --strictPort`; zweiter Aufruf bei laufendem Server endet nach 0 s ohne zweiten Server. Danach Server beendet. Der erste Kaltstart deckte auf, dass `curl.exe` ohne `-f` auch HTTP-Fehlerseiten als Erfolg wertete; behoben in `92b6ffe`.
- 2026-12-10: Kriterium 4 — Beleg: axe (wcag2a/aa, wcag21a/aa) ohne `serious`/`critical` auf Einstellungen (Abschnitt Sicherung) und Wiederherstellungsdialog, desktop und mobile (`backup.spec.ts`).
- 2026-12-10: Kriterium 5 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 52/52, Build, Playwright 14/14); `node scripts/check-no-content.mjs --count` → `0`; neue Regel meldet eingecheckte `progress*.json` (Probe mit `git add -f tests/progress-probe.json` → 1 Verstoß, danach entfernt), `.gitignore` enthält `progress*.json`; README-Abschnitte „Start“ und „Fortschritt und Sicherung“ aktualisiert; gelandet auf `origin/main` mit `225afcb`, Abschluss per `python3 ~/scripts/agent-workspace.py land`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
