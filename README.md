# study-buddy

Lokale Lern-App für Studienhefte und Klausurvorgaben. Ein Lernpaket (Hefte als HTML oder PDF plus
`Vorgaben.txt`) wird importiert, je Kapitel um eine Erklärung, Merkkarten und eine Wissensabfrage ergänzt
und offline im Browser gelernt: Lernplan bis zum Klausurtermin, Kapitelansicht, Kapitelquiz (bestanden ab
80 %) und alle Original-Übungen einzeln mit Status.

Studienmaterial bleibt lokal. Dieses Repo enthält nur Code, Schemas, selbst geschriebene Test-Fixtures und
den Skill. `npm run check:content` verhindert, dass Hefte oder gebaute Pakete eingecheckt werden.

## Start

Unter Windows: Doppelklick auf `study-buddy.cmd` (Kopie von [`scripts/windows/study-buddy.cmd`](scripts/windows/study-buddy.cmd)
auf dem Desktop). Das Skript startet per `wsl.exe -d k3d-dev` in `~/study-buddy` den Dev-Server mit
`STUDY_BUDDY_DATA=/mnt/f/study-buddy-content/_built`, wartet, bis `http://localhost:5181/` antwortet, und öffnet
den Browser. Läuft der Server schon, öffnet es nur den Browser. Das Fenster „study-buddy“ hält den Server; schließen
beendet ihn. Distribution, Port und Datenpfad stehen oben im Skript. `study-buddy.cmd --kein-browser` startet nur
den Server. Nach Änderungen am Skript die Desktop-Kopie erneuern.

In WSL:

```bash
npm install
npm run ingest -- --source /mnt/f/study-buddy-content --package srn2ps
npm run validate -- --package srn2ps
npm run dev            # http://localhost:5181/
```

Gebaute Pakete liegen unter `/mnt/f/study-buddy-content/_built/<paket-id>/` (`STUDY_BUDDY_DATA`
überschreibt den Pfad).

## Fortschritt und Sicherung

Der Fortschritt liegt in der IndexedDB des Browsers und wird automatisch als
`<STUDY_BUDDY_DATA>/<paket-id>/progress.json` gesichert (höchstens alle 10 s nach Änderungen und beim Verlassen
der Seite, atomar geschrieben, die letzten 5 Stände als `progress.<zeitstempel>.json`). Der Endpunkt
`/api/progress/<paket-id>` des Vite-Servers (Dev und Preview) nimmt nur Anfragen von diesem Rechner an. In einem
leeren Browser lädt die App die Sicherung beim Start automatisch; ist die Datei neuer als der Browserstand, fragt
sie, welcher Stand gilt. Die Einstellungen zeigen die letzte Sicherung und Schreibfehler. Export und Import als
JSON-Datei gibt es dort weiterhin. Sicherungen enthalten den persönlichen Lernstand und gehören nicht ins Repo
(`.gitignore`, `npm run check:content`).

## Neues Lernpaket

Ablauf, Regeln und Datenformat: Skill [`.agents/skills/study-package/SKILL.md`](.agents/skills/study-package/SKILL.md).

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run ingest -- --source <ordner> --package <id>` | Hefte importieren, Bilder extrahieren, Paket bauen |
| `npm run validate -- --package <id> [--stage ingest]` | Paket prüfen (Aufgabenabgleich, Bilder, generierte Inhalte) |
| `npm run digest -- --package <id> --chapter <kapitel-id>` | Kapitel als Klartext für die Generierung |
| `npm run verify` | Content-Check, Typecheck, Vitest, Build, Playwright |
