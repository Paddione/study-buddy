# study-buddy

Lokale Lern-App für Studienhefte und Klausurvorgaben. Ein Lernpaket (Hefte als HTML oder PDF plus
`Vorgaben.txt`) wird importiert, je Kapitel um eine Erklärung, Merkkarten und eine Wissensabfrage ergänzt
und offline im Browser gelernt: Lernplan bis zum Klausurtermin, Kapitelansicht, Kapitelquiz (bestanden ab
80 %) und alle Original-Übungen einzeln mit Status.

Studienmaterial bleibt lokal. Dieses Repo enthält nur Code, Schemas, selbst geschriebene Test-Fixtures und
den Skill. `npm run check:content` verhindert, dass Hefte oder gebaute Pakete eingecheckt werden.

## Schnellstart auf einem neuen Rechner

Voraussetzungen: [Git](https://git-scm.com) und [Node.js](https://nodejs.org) ab 22.12 (LTS genügt).

```bash
git clone https://github.com/Paddione/study-buddy.git
cd study-buddy
```

- **Windows:** im Ordner `study-buddy` doppelt auf `start-windows.cmd` klicken. Beim ersten Start installiert
  das Skript die Abhängigkeiten (einige Minuten), dann öffnet sich `http://localhost:5181/`. Das Fenster
  „study-buddy“ hält den Server; schließen beendet ihn. Ist Port 5181 belegt, vorher in der Eingabeaufforderung
  `set STUDY_BUDDY_PORT=5191` setzen und das Skript von dort starten.
- **macOS, Linux, WSL:** `npm ci`, dann `npm run dev` und `http://localhost:5181/` öffnen. `npm ci` installiert
  exakt nach `package-lock.json` und verändert sie nicht, damit `git pull` später sauber durchläuft.

Danach gibt es zwei Wege zu einem Lernpaket:

1. **Fertiges Paket importieren:** Eine erhaltene `<paket>.studybuddy.zip` auf dem Startbildschirm
   („Noch kein Lernpaket“) oder unter Einstellungen → Lernpakete importieren. Per Kommandozeile:
   `npm run package -- import --file <datei>`.
2. **Eigene Hefte verarbeiten:** siehe [Eigene Hefte](#eigene-hefte).

Gebaute Pakete liegen in der Datenwurzel: `STUDY_BUDDY_DATA`, sonst `/mnt/f/study-buddy-content/_built`
(falls vorhanden), sonst `_built/` im Repo-Ordner. Einstellungen → Lernpakete und `npm run package -- list`
zeigen, welche gilt. `_built/` und `content/` sind per `.gitignore` ausgeschlossen.

## Start in der Umgebung des Eigners (WSL, Laufwerk F:)

Unter Windows: Doppelklick auf `study-buddy.cmd` (Kopie von [`scripts/windows/study-buddy.cmd`](scripts/windows/study-buddy.cmd)
auf dem Desktop). Das Skript startet per `wsl.exe -d k3d-dev` in `~/study-buddy` den Dev-Server mit
`STUDY_BUDDY_DATA=/mnt/f/study-buddy-content/_built`, wartet, bis `http://localhost:5181/` antwortet, und öffnet
den Browser. Läuft der Server schon, öffnet es nur den Browser. Distribution, Port und Datenpfad stehen oben im
Skript. `study-buddy.cmd --kein-browser` startet nur den Server. Nach Änderungen am Skript die Desktop-Kopie
erneuern.

## Lernpakete austauschen

Ein ganzes Modul wandert als eine Datei `<paket-id>.studybuddy.zip`: Marker `study-buddy-package.json` plus der
Paketordner (Manifest, Kapitel, generierte Inhalte, Übungen, Bilder). Persönlicher Fortschritt
(`progress*.json`) ist nie enthalten.

- App: Einstellungen → Lernpakete, je Paket „Exportieren“, dazu „Lernpaket importieren“. Ohne Paket bietet der
  Startbildschirm den Import an.
- CLI: `npm run package -- export --package <id> [--out <datei>]`, `npm run package -- import --file <datei> [--replace]`,
  `npm run package -- list`.

Der Import entpackt in einen Zwischenordner, prüft das Paket vollständig (`validatePackage`, Stadium `full`)
und übernimmt es erst dann. Ein vorhandenes Paket gleicher ID wird nur mit Bestätigung („Ersetzen“ bzw.
`--replace`) ausgetauscht; dessen Fortschrittsdateien bleiben. Abgelehnt werden fremde Dateien, Pfade außerhalb
des Pakets, neuere Formatversionen und Archive über 512 MB (1 GB entpackt). Die Endpunkte
`/api/packages[/<id>/export|/import]` nehmen nur Anfragen von diesem Rechner an.

Paketdateien enthalten urheberrechtlich geschütztes Studienmaterial: nur privat weitergeben, nie ins Repo oder
öffentlich hochladen. `.gitignore` und `npm run check:content` blockieren `*.zip`.

## Fortschritt und Sicherung

Der Fortschritt liegt in der IndexedDB des Browsers und wird automatisch als
`<STUDY_BUDDY_DATA>/<paket-id>/progress.json` gesichert (höchstens alle 10 s nach Änderungen und beim Verlassen
der Seite, atomar geschrieben, die letzten 5 Stände als `progress.<zeitstempel>.json`). Der Endpunkt
`/api/progress/<paket-id>` des Vite-Servers (Dev und Preview) nimmt nur Anfragen von diesem Rechner an. In einem
leeren Browser lädt die App die Sicherung beim Start automatisch; ist die Datei neuer als der Browserstand, fragt
sie, welcher Stand gilt. Die Einstellungen zeigen die letzte Sicherung und Schreibfehler. Export und Import als
JSON-Datei gibt es dort weiterhin. Sicherungen enthalten den persönlichen Lernstand und gehören nicht ins Repo
(`.gitignore`, `npm run check:content`).

## Eigene Hefte

1. Hefte als HTML oder PDF und die Klausurvorgaben als `Vorgaben.txt` in einen Ordner legen, z. B.
   `content/<modul>/` im Repo-Ordner (ignoriert, wird nie hochgeladen).
2. Rohpaket bauen und prüfen:

   ```bash
   npm run ingest -- --source content/<modul> --package <paket-id>
   npm run validate -- --package <paket-id> --stage ingest
   ```

3. Erklärungen, Grafiken, Merkkarten und Quiz je Kapitel erzeugt ein Coding-Agent. Mit
   [Claude Code](https://claude.com/claude-code) im Repo-Ordner: „Verarbeite das neue Lernpaket in
   content/<modul>“. Der Agent folgt dem Skill [`.agents/skills/study-package/SKILL.md`](.agents/skills/study-package/SKILL.md)
   (Ablauf, Regeln, Datenformat) und schließt mit `npm run validate -- --package <paket-id>` → `GÜLTIG` ab.
4. App neu laden. Das fertige Paket lässt sich wie oben exportieren und weitergeben.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run ingest -- --source <ordner> --package <id>` | Hefte importieren, Bilder extrahieren, Paket bauen |
| `npm run validate -- --package <id> [--stage ingest]` | Paket prüfen (Aufgabenabgleich, Bilder, generierte Inhalte) |
| `npm run digest -- --package <id> --chapter <kapitel-id>` | Kapitel als Klartext für die Generierung |
| `npm run package -- list \| export --package <id> \| import --file <datei> [--replace]` | Pakete anzeigen, als `.studybuddy.zip` exportieren, importieren |
| `npm run verify` | Content-Check, Typecheck, Vitest, Build, Playwright |
