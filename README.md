# study-buddy

Lokale Lern-App für Studienhefte und Klausurvorgaben. Ein Lernpaket (Hefte als HTML oder PDF plus
`Vorgaben.txt`) wird importiert, je Kapitel um eine Erklärung, Merkkarten und eine Wissensabfrage ergänzt
und offline im Browser gelernt: Lernplan bis zum Klausurtermin, Kapitelansicht, Kapitelquiz (bestanden ab
80 %) und alle Original-Übungen einzeln mit Status.

Studienmaterial bleibt lokal. Dieses Repo enthält nur Code, Schemas, selbst geschriebene Test-Fixtures und
den Skill. `npm run check:content` verhindert, dass Hefte oder gebaute Pakete eingecheckt werden.

## Start

```bash
npm install
npm run ingest -- --source /mnt/f/study-buddy-content --package srn2ps
npm run validate -- --package srn2ps
npm run dev            # http://localhost:5181/
```

Gebaute Pakete liegen unter `/mnt/f/study-buddy-content/_built/<paket-id>/` (`STUDY_BUDDY_DATA`
überschreibt den Pfad). Der Fortschritt liegt in IndexedDB des Browsers. Unter „Einstellungen“ lässt er
sich als JSON exportieren und wieder importieren.

## Neues Lernpaket

Ablauf, Regeln und Datenformat: Skill [`.agents/skills/study-package/SKILL.md`](.agents/skills/study-package/SKILL.md).

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run ingest -- --source <ordner> --package <id>` | Hefte importieren, Bilder extrahieren, Paket bauen |
| `npm run validate -- --package <id> [--stage ingest]` | Paket prüfen (Aufgabenabgleich, Bilder, generierte Inhalte) |
| `npm run digest -- --package <id> --chapter <kapitel-id>` | Kapitel als Klartext für die Generierung |
| `npm run verify` | Content-Check, Typecheck, Vitest, Build, Playwright |
