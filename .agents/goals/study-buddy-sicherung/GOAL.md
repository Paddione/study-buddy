# Goal: study-buddy-sicherung

health_goals: [G-STUDY01]

## Objective
Kein Lernstand geht verloren: Der Fortschritt wird automatisch als Datei neben dem Lernpaket auf F: gesichert und in einem leeren Browser beim Start wiederhergestellt. Unter Windows startet ein Doppelklick die App und öffnet sie im Browser.

## Ist-Befunde
- B1 Fortschritt liegt nur in der IndexedDB des Browsers (`src/app/store.ts`, DB `study-buddy`); Sicherung nur per manuellem Export/Import in den Einstellungen.
- B2 Der Vite-Server liefert das Datenverzeichnis aus (`vite.config.ts`, `DATA_ROOT = STUDY_BUDDY_DATA || /mnt/f/study-buddy-content/_built`), nur lesend.
- B3 Start heute: in WSL `cd ~/study-buddy && STUDY_BUDDY_DATA=/mnt/f/study-buddy-content/_built npm run dev`, dann Browser unter Windows auf `http://localhost:5181`.
- B4 Gebaute Pakete und alles unter `_built/` sind lokal und nie im Repo (`check-no-content.mjs`, `.gitignore`).

## Entscheidungen
- D1 (Eigner) Goal gewählt, Reihenfolge 4 von 4.
- D2 Sicherungsdatei `$STUDY_BUDDY_DATA/<paket-id>/progress.json` im bestehenden Exportformat. Schreiben über einen Endpunkt des Vite-Servers (Dev und Preview), nur von `127.0.0.1`/`localhost`, Paket-ID gegen vorhandene Pakete geprüft, atomar (temporäre Datei + Umbenennen), dazu rollierend die letzten 5 Stände `progress.<zeitstempel>.json`.
- D3 Die App sichert gebündelt höchstens alle 10 s nach Änderungen und beim Verlassen der Seite. Beim Start mit leerer IndexedDB wird die Datei automatisch geladen; ist die Datei neuer als der Browserstand, fragt die App, welcher Stand gilt.
- D4 Die Einstellungen zeigen Zeitpunkt der letzten Sicherung und Fehler beim Schreiben.
- D5 Windows-Start: versioniertes Skript `scripts/windows/study-buddy.cmd` (ruft per `wsl.exe` den Dev-Server mit `STUDY_BUDDY_DATA` auf und öffnet den Browser, sobald der Port antwortet); eine Kopie bzw. Verknüpfung landet auf dem Windows-Desktop des Eigners.
- D6 (2026-12-10) Umsetzung: Distribution `k3d-dev`, Desktop des Eigners ist der OneDrive-Shell-Ordner `C:\Users\PatrickKorczewski\OneDrive - Core-IT\Desktop` (Kopie, keine Verknüpfung). Das Skript kennt `--kein-browser` für den Nachweis ohne Browserfenster. Ein Aufruf per `cmd.exe /c` aus WSL startet den Server, kehrt aber erst mit dessen Ende zurück, weil das WSL-Interop die vererbten Handles des gestarteten Fensters hält; der Nachweis für Rückkehr und Laufzeit läuft deshalb aus WSL über `powershell.exe` mit `Start-Process -PassThru` und `WaitForExit`. Der Endpunkt lehnt zusätzlich Anfragen mit fremdem `Origin` ab (Schutz gegen Schreibzugriffe fremder Webseiten über localhost). Ein bereits belegter Browser wird nur dann zur Auswahl gefragt, wenn die Datei neuer ist als der letzte Abgleich dieses Browsers und inhaltlich abweicht.

## Erfolgskriterien
1. Endpunkt sicher und robust — Nachweis: Vitest gegen die Middleware: schreibt atomar, rotiert auf 5 Stände, lehnt unbekannte Paket-IDs, Pfad-Traversal und Nicht-Loopback-Anfragen ab.
2. Automatische Sicherung und Wiederherstellung — Nachweis: Playwright mit Fixture-Paket: Übung lösen → `progress.json` im Testdatenverzeichnis enthält den Stand; neuer Browserkontext (leere IndexedDB) → Stand wird wiederhergestellt; neuere Datei als Browserstand → Auswahl-Dialog.
3. Windows-Start — Nachweis: `cmd.exe /c` bzw. Aufruf des Skripts aus WSL startet den Server, `curl http://localhost:5181/` antwortet 200; Skript liegt auf dem Windows-Desktop (Pfad im Beleg).
4. Zugänglich — Nachweis: axe ohne `serious`/`critical` auf Einstellungen und Wiederherstellungsdialog, Desktop und Mobil.
5. Ausgeliefert — Nachweis: `npm run verify` grün, Content-Check 0 (keine `progress*.json` im Repo), README-Startabschnitt aktualisiert, gelandet auf `origin/main`.

## Nicht-Ziele
- Synchronisation zwischen Geräten oder Cloud-Speicher.
- Verschlüsselung der Sicherungsdatei.

## Abhängigkeiten
- Laufwerk F: unter `/mnt/f` für den Nachweis mit echten Daten; die Tests nutzen ein Testdatenverzeichnis.
- Fertige Store-Erweiterungen aus `study-buddy-wiederholung` und `study-buddy-plan-stufen`, damit die Sicherung alle Einträge umfasst.
- plan_refs: [.agents/plans/study-buddy-sicherung/tasks.md]
