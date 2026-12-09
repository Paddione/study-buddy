# Goal: study-buddy-mvp

health_probe: {"id":"G-STUDY01","title":"Urheberrechtlich geschütztes Studienmaterial im öffentlichen study-buddy-Repo","cmd":"cd ~/study-buddy && node scripts/check-no-content.mjs --count","target":0}

## Objective
Aus einem Lernpaket (Studienhefte als HTML oder PDF plus Klausurvorgaben) entsteht lokal eine Lern-App: sauber erfasste Kapitel, ein Lernplan bis zum Klausurtermin, anschauliche Kapitelerklärungen in einer ansprechenden Oberfläche, eine Wissensabfrage nach jedem Kapitel und alle Original-Übungen einzeln bearbeitbar mit gespeichertem Status. Das erste Paket ist SRN2PS (Sicherheit von Netzwerken: SRN03, SRN05, SRN14). Wie künftige Pakete verarbeitet werden, steht als Skill im Repo.

## Ist-Befunde
- B1 `Paddione/study-buddy` ist öffentlich und war leer (`gh repo view`: `isEmpty: true`, `isPrivate: false`), Remote im SHA-256-Format. Lokaler Checkout: `/home/patrick/study-buddy`, Default-Branch `main`.
- B2 Quelle `F:\study-buddy-content` = `/mnt/f/study-buddy-content`: `SRN03_0522A02`, `SRN05_0822A03`, `SRN14_1222N01` je als `.html` (11–13,5 MB) und `.pdf` (2–5,5 MB) sowie `Vorgaben.txt` (Modul SRN2PS, prüfungsrelevant SRN03/05/14, Kernthemen, erlaubte Hilfsmittel). Kein Klausurdatum in der Quelle.
- B3 Die HTML-Hefte stammen aus „HTML Tools 10.38, SEUME Publishing Services“ (© Wilhelm Büchner Hochschule) und sind semantisch ausgezeichnet: `h1` = Kapitel (SRN03: 7, SRN05: 6, SRN14: 5 nummerierte Kapitel, zusätzlich Titelseite/Inhaltsverzeichnis/Vorwort/Schlussbetrachtung/Anhang), `h2`/`h3` = Abschnitte, Klassen `aufgabe`/`aufgabetxt`/`lsg`/`lsgtitel` mit Querverweisen `verweis-aufg-lsg`/`verweis-lsg-aufg`, `bsp`, `hinweis`, `merksatz`, `bild`/`bildtitel`. Bilder sind als `data:image/jpeg` eingebettet (SRN03: 133).
- B4 Querverweise Aufgabe↔Lösung je Heft (`grep -c verweis-aufg-lsg`): SRN03 66, SRN05 50, SRN14 40 Zeilen; der Validator gleicht die tatsächliche Zahl der Aufgabenblöcke exakt ab.
- B5 Host: Node v24.23.0, npm 12.2.3, Playwright-Browser `chromium-1248` unter `~/.cache/ms-playwright`. Kein `pdftotext`/`pdfinfo` installiert, der PDF-Pfad braucht eine Node-Bibliothek.
- B6 Doktrin: eigene Repos tragen `AGENTS.md`, `repo.yaml` (`verify`, `land`, `deps`), Hooks (`agent-workspace.py install`) und Skill-Links; Registrierung in `~/worktrees.yaml:own_repos`, `~/skills.yaml:consumer_repos` und `~/repos.txt` (Vorlage `news-agent`). Lokale Skill-Verzeichnisse in `.agents/skills` toleriert `check-links` als „extra local dir“.

## Entscheidungen
- D1 (Eigner) Originalinhalte bleiben lokal. Das Repo enthält nur Code, Schemas, synthetische Test-Fixtures und den Skill. `scripts/check-no-content.mjs` zählt verbotene Dateien (`*.pdf`, Original-HTML, gebaute Pakete, WBH-Kennzeichen außerhalb der Fixtures) und läuft in `verify`. Dieselbe Prüfung ist `G-STUDY01`, weil die Gefahr dauerhaft besteht.
- D2 (Eigner) Code in `/home/patrick/study-buddy`, Datenquelle F:. Gebaute Pakete liegen unter `/mnt/f/study-buddy-content/_built/<paket-id>/`, überschreibbar per `STUDY_BUDDY_DATA`.
- D3 (Eigner) Lokale Web-App: Vite + React + TypeScript. Status in IndexedDB, dazu JSON-Export/-Import. Kein Server außer dem Vite-Dev-/Preview-Server, der das Paketverzeichnis ausliefert.
- D4 (Eigner) Erklärungen, Merkkarten und Kapitelquiz erzeugt der Agent beim Import nach Skill-Anleitung als JSON je Kapitel, schema-validiert (zod). Die App läuft danach offline ohne LLM.
- D5 (Eigner) Lernplan aus Klausurdatum und Stunden pro Woche, gewichtet nach Kapitelumfang und Kernthemen aus den Vorgaben, mit Wiederholungsblöcken vor der Klausur. Er plant beim Fortschritt neu.
- D6 Ingest als Node-CLI (`npm run ingest`): HTML-Parser (cheerio) als Hauptpfad, PDF-Pfad (pdfjs-dist) als Rückfall für Pakete ohne HTML. Bilder werden als Dateien extrahiert.
- D7 Kapitelabfrage: Ein Kapitel gilt ab 80 % im Kapitelquiz als bestanden. Original-Übungen haben den Status `offen`/`versucht`/`unsicher`/`gelöst`, Selbstbewertung gegen die Musterlösung, unabhängig vom Kapitelfluss über die Übungsliste erreichbar.
- D8 Skill-Ablage `.agents/skills/study-package/SKILL.md` (versioniert per `.gitignore`-Negation neben den unversionierten Doktrin-Links), für Claude Code zusätzlich `.claude/skills/study-package` als relativer Link.

## Erfolgskriterien
1. Repo trägt den Doktrin-Vertrag und ist registriert — Nachweis: `python3 ~/scripts/agent-resources.py check-doctrine` ohne Befund für `study-buddy`; Einträge in `~/worktrees.yaml`, `~/skills.yaml` und `~/repos.txt` auf dotfiles-`master` gelandet.
2. HTML-Ingest erfasst SRN2PS vollständig — Nachweis: `npm run ingest -- --source /mnt/f/study-buddy-content --package srn2ps` und `npm run validate -- --package srn2ps` grün. Bericht: 3 Hefte, 18 nummerierte Kapitel, jede Aufgabe mit verknüpfter Musterlösung, Aufgabenzahl je Heft gleich der Zahl der Aufgabenblöcke im Quell-HTML (Abweichung 0), alle Bilder als Dateien, Kernthemen und Hilfsmittel aus `Vorgaben.txt`.
3. PDF-Rückfall funktioniert — Nachweis: Ingest nur aus `SRN14_1222N01.pdf` ergibt 5 Kapitel und mindestens 90 % der Aufgaben (≥ 36 von 40) mit Lösung. Unit-Test auf synthetischem PDF-Fixture grün.
4. Jedes der 18 Kapitel hat generierte Inhalte — Nachweis: `npm run validate` meldet Abdeckung 18/18 mit je Erklärung (Kernaussagen, mindestens ein Diagramm oder eine Tabelle), ≥ 5 Merkkarten und ≥ 8 Quizfragen (MC und Kurzantwort, jede mit Begründung und Abschnittsverweis).
5. Lernplan — Nachweis: Vitest-Suite `planner` grün (alle Kapitel vor dem Klausurdatum eingeplant, Kernthemen-Gewichtung wirkt, Wiederholungsblock vorhanden, Neuplanung nach erledigten Kapiteln, Fehler bei zu kleinem Zeitbudget).
6. GUI-Fluss Ende-zu-Ende — Nachweis: Playwright-Test gegen den Preview-Server mit synthetischem Fixture-Paket: Lernplan anlegen, Kapitel öffnen, Kapitelquiz abschließen, Übung einzeln über die Übungsliste als gelöst markieren, Neuladen → Status bleibt; JSON-Export/-Import-Rundlauf. Screenshots von Dashboard, Kapitel, Quiz und Übungsliste mit dem echten Paket unter `.artifacts/` (gitignored) bei 1440 px und 390 px.
7. Oberfläche ist zugänglich — Nachweis: axe-core im Playwright-Lauf ohne `serious`/`critical`-Verstöße auf allen vier Ansichten.
8. Skill beschreibt die Paketverarbeitung exakt — Nachweis: `.agents/skills/study-package/SKILL.md` mit den Schritten Quelle prüfen → Ingest → Validierung → Generierung je Kapitel → Abdeckungsprüfung → App-Start. Ein Probelauf nach Skill mit dem synthetischen Fixture-Paket endet mit `npm run validate` grün.
9. Nichts Geschütztes im Repo — Nachweis: `node scripts/check-no-content.mjs --count` gibt `0` aus, `npm run verify` (Typecheck, Vitest, Build, Playwright, Content-Check) grün, gepusht auf `origin/main`.

## Nicht-Ziele
- Hosting, Deploy im devmesh, Mehrgeräte-Synchronisation.
- LLM-Aufrufe zur Laufzeit der App.
- Weitere Module außer SRN2PS.
- Geschmacks-Abnahme der Optik durch den Eigner (Feedback wird ein Folge-Goal).

## Abhängigkeiten
- Laufwerk F: unter `/mnt/f` eingehängt (nur für Ingest, Generierung und Screenshots mit echtem Paket).
