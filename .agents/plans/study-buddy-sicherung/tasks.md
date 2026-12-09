---
title: Automatische Sicherung neben dem Lernpaket, Wiederherstellung und Windows-Start
status: completed
goal: study-buddy-sicherung
branch: feat/sicherung
created: 2026-12-10
---

# Plan: study-buddy-sicherung

Pfad: feature. Repo-Vertrag: `main_branch: main`, `tickets: none`, `task_runner: none`, `land: ff`.

## Task 1: Endpunkt `src/server/progress.ts` (Kriterium 1)
- `progressMiddleware(dataRoot)` für `/api/progress/<paket-id>`: GET (204 ohne Sicherung), PUT/POST mit Prüfung auf Exportformat und Paket, nur Loopback-Absender und localhost-Origin, Paket-ID gegen `<daten>/<id>/manifest.json`.
- `writeProgress`: temporäre Datei + `rename`, alter Stand als `progress.<zeitstempel>.json`, höchstens 5 behalten.
- In `vite.config.ts` für Dev- und Preview-Server eingebunden.
- Test: `tests/unit/progress-endpoint.test.ts`.

## Task 2: Client `src/app/backup.ts` und `components/BackupGate.tsx` (Kriterien 2, 4)
- Startprüfung: leerer Browser → Datei importieren; Datei neuer als letzter Abgleich und abweichend → modaler Dialog „Sicherung laden“ / „Browserstand behalten“.
- Automatisch sichern: nach `study-buddy:store` gebündelt, höchstens alle 10 s, sofort bei verborgenem Tab, `keepalive` bei `pagehide`.
- Einstellungen: letzte Sicherung, Wiederherstellung, Schreibfehler, „Jetzt sichern“.
- E2E: `tests/e2e/backup.spec.ts`; `tests/e2e/fixtures.ts` räumt Sicherungen je Test auf.

## Task 3: Windows-Start (Kriterium 3)
- `scripts/windows/study-buddy.cmd` (CRLF per `.gitattributes`): `wsl.exe -d k3d-dev --cd ~`, Dev-Server mit `STUDY_BUDDY_DATA`, Warten per `curl.exe`, Browser öffnen; `--kein-browser` für den Test.
- Kopie auf `C:\Users\PatrickKorczewski\OneDrive - Core-IT\Desktop` (Shell-Ordner „Desktop“ des Eigners).

## Task 4: Abschluss (Kriterium 5)
- `.gitignore` und `check-no-content.mjs` schließen `progress*.json` aus; README-Startabschnitt; `npm run verify`; Landung; Nachweis Windows-Start nach Landung.
