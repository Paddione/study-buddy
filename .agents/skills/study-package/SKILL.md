---
name: study-package
description: Verarbeitet ein neues Lernpaket (Studienhefte als HTML oder PDF plus Klausurvorgaben) für study-buddy - Import, Validierung, Generierung von Erklärung, Merkkarten und Kapitelquiz je Kapitel, Abdeckungsprüfung und App-Start. Trigger auf neues Lernpaket, neues Modul, Studienhefte importieren, Klausurvorbereitung für Modul X, study-buddy Paket bauen.
---

# Lernpaket verarbeiten

Ein Lernpaket ist ein Ordner mit Studienheften eines Moduls und einer Vorgaben-Datei. Ergebnis ist ein
gebautes Paket unter `$STUDY_BUDDY_DATA/<paket-id>/` (Standard `/mnt/f/study-buddy-content/_built`), das die
App offline anzeigt. Alle Befehle laufen im Root eines study-buddy-Worktrees.

## Harte Regeln

- Studienmaterial ist urheberrechtlich geschützt und das Repo öffentlich. Quellordner, gebaute Pakete,
  generierte Kapiteldateien und Screenshots mit Originalinhalt kommen nie ins Repo. `npm run check:content`
  muss vor jedem Commit `ok` melden.
- Generierte Inhalte werden in eigenen Worten geschrieben. Keine Absätze aus dem Heft kopieren, keine
  Abbildungen übernehmen. Fachbegriffe, Definitionen in einem Satz und Zahlen aus dem Heft sind erlaubt.
- Jede Quizfrage muss mit dem Heft beantwortbar sein und auf den Abschnitt verweisen, in dem die Antwort steht.
  Erfundene Fakten sind ein Fehler, auch wenn sie fachlich stimmen.
- PDF-Ausgaben der Hefte tragen ein persönliches Wasserzeichen (`© <Kürzel>, <Datum>, <Name> (<Matrikel>)`).
  Der Import entfernt es; es darf in keiner generierten Datei auftauchen.

## Schritt 1: Quelle prüfen

```bash
ls -la <quelle>
```

Erwartet: je Heft eine Datei `<HEFT>_<Version>.html` und/oder `.pdf` sowie `Vorgaben.txt`
(alternativ `Klausurvorgaben.txt` oder `Pruefungsvorgaben.txt`). Liegen beide Formate vor, nimmt der Import
HTML. Fehlt die Vorgaben-Datei, den Eigner nach Kernthemen und Hilfsmitteln fragen und sie als
`Vorgaben.txt` in dieser Form anlegen:

```text
<MODUL> - <Modultitel>

o Prüfungsrelevantes Studienmaterial: <HEFT1>, <HEFT2>
o Kernthemen: <Thema>, <Thema>, ...

· Erlaubte Hilfsmittel: <Hilfsmittel>, ...
```

Paket-ID festlegen: Modulkürzel klein, nur `a-z0-9-` (Beispiel `srn2ps`).

## Schritt 2: Importieren

```bash
npm run ingest -- --source <quelle> --package <paket-id>
```

Optionen: `--format html|pdf` erzwingt ein Format, `--only <Basisname>,<Basisname>` beschränkt auf Hefte,
`--out <datenwurzel>` schreibt woanders hin. Ein erneuter Import ersetzt `chapters/`, `img/`,
`exercises.json` und `manifest.json`, behält aber `generated/`.

Die Ausgabe endet mit einer Tabelle je Heft und `GÜLTIG` oder `UNGÜLTIG`. Bei HTML muss die Spalte
„Aufgaben“ exakt der Spalte „Quelle“ entsprechen und jede Übung und Selbstüberprüfung eine Lösung haben.
Bei PDF müssen mindestens 90 % der Aufgaben mit Lösung erkannt sein.

## Schritt 3: Importfehler beheben

- `Aufgaben erfasst, Quelle hat …`: Im Quell-HTML die Aufgabenblöcke mit `p.verweis-aufg-lsg` suchen, die
  nicht in einem Kapitel (`h1.h1`) liegen oder eine neue Variante haben. Parser in `src/ingest/html.ts`
  erweitern, Variante als Fixture in `tests/fixtures/source/` nachbauen (eigener Text) und Test in
  `tests/unit/ingest-html.test.ts` ergänzen.
- `Kapitelanfang … nicht gefunden` (PDF): Überschrift bricht anders um oder weicht vom Inhaltsverzeichnis ab.
  Zeilen mit `npm run ingest -- … --format pdf --only <Heft>` erneut prüfen und `src/ingest/pdf.ts`
  anpassen, Fall in `tests/helpers/make-pdf.ts` nachbauen.
- `keine Kapitel erkannt`: Das Heft folgt nicht dem bekannten Aufbau. Den Eigner fragen, ob ein anderes
  Format vorliegt, bevor ein neuer Parser entsteht.

Nach jeder Parser-Änderung: `npm test` grün, Import wiederholen.

## Schritt 4: Kernthemen-Zuordnung prüfen

```bash
node -e 'const m=require(process.argv[1]); for (const c of m.chapters) console.log(c.id, c.title, JSON.stringify(c.coreTopics))' "$STUDY_BUDDY_DATA/<paket-id>/manifest.json"
```

Die Zuordnung kommt aus Wortstämmen der Kernthemen in Kapitel- und Abschnittsüberschriften. Fehlt ein
offensichtliches Kapitel, ist das ein Hinweis, kein Fehler: Lernplan und Dashboard gewichten dann nur
anders. Nicht von Hand im Manifest ändern, ein erneuter Import überschreibt es.

## Schritt 5: Je Kapitel Lerninhalte generieren

Für jedes Kapitel aus dem Manifest, in Heft- und Kapitelreihenfolge:

1. Kapitel lesen:

   ```bash
   npm run --silent digest -- --package <paket-id> --chapter <kapitel-id>
   ```

   Bei sehr langen Kapiteln zuerst mit `--max-words 25` einen Überblick holen und einzelne Abschnitte
   vollständig nachlesen, wenn eine Frage Details braucht.

2. Datei `$STUDY_BUDDY_DATA/<paket-id>/generated/<kapitel-id>.json` schreiben (Schema
   `GeneratedChapterSchema` in `src/schema/package.ts`):

   | Feld | Inhalt |
   |---|---|
   | `chapterId` | exakt die Kapitel-ID |
   | `summary` | 2 bis 4 Sätze: worum es geht und warum es für die Klausur zählt |
   | `keyPoints` | 3 bis 8 Kernaussagen, je ein Satz |
   | `explanation` | mindestens 2 Abschnitte `{heading, body}`. `body` erklärt in eigenen Worten, mit Beispiel aus der Praxis. Erlaubt: Absätze (Leerzeile), `- ` Listen, `1. ` Listen, `**fett**`, `` `code` `` |
   | `visuals` | mindestens 1. `mermaid` für Abläufe, Architekturen, Schichten (gültige Mermaid-Syntax, `flowchart`, `sequenceDiagram`); `table` für Vergleiche (`columns`, `rows`, erste Spalte = Zeilenkopf). Das n-te Visual erscheint unter dem n-ten Erklärungsabschnitt |
   | `flashcards` | mindestens 5 `{front, back}`: Begriff oder Frage vorne, knappe Antwort hinten |
   | `quiz` | mindestens 8 Fragen, beide Typen. `mc`: 3 bis 5 `options`, `correct` als Indexliste (mehrere erlaubt). `short`: `accepted` mit Schlüsselbegriffen und Schreibvarianten (die Antwort zählt als richtig, wenn sie einen davon als ganzes Wort enthält). Jede Frage mit `explanation` und `sectionRef` (Abschnittsnummer wie `3.2.1` oder die Kapitelnummer) |
   | `examTips` | optional: typische Klausurfallen, Rechenwege, Abgrenzungen |

   Quizregeln: Fragen decken alle Hauptabschnitte ab, mindestens ein Drittel prüft Verständnis statt
   Wortwissen (Abgrenzung, Anwendung auf ein Szenario). Distraktoren sind plausibel. Kurzantworten nur dort,
   wo ein eindeutiger Begriff erwartet wird. Kapitel mit Kernthema bekommen mindestens 10 Fragen.

3. Sofort prüfen:

   ```bash
   npm run validate -- --package <paket-id> --stage ingest
   ```

   Meldet der Validator `generated/<kapitel-id>.json: …`, die Datei korrigieren, bevor das nächste Kapitel
   beginnt.

## Schritt 6: Abdeckung prüfen

```bash
npm run validate -- --package <paket-id>
```

Erwartet: `generiert: N/N` und `GÜLTIG`. Das Stadium `full` (Standard) verlangt für jedes Kapitel eine
gültige generierte Datei und prüft jeden `sectionRef` gegen die Abschnitte des Kapitels.

## Schritt 7: App starten und Stichprobe ansehen

```bash
STUDY_BUDDY_DATA=/mnt/f/study-buddy-content/_built npm run dev
```

`http://localhost:5181/` öffnen. Bei mehreren Paketen wählt `?paket=<paket-id>` das Paket. Stichprobe:
ein Kapitel mit Kernthema öffnen, Diagramme rendern (kein roher Mermaid-Text), Studientext zeigt Bilder,
Quiz lässt sich abschließen, Übungsliste zeigt alle Aufgaben des Pakets.

## Schritt 8: Abschluss

- Im Repo landen nur Parser-, Schema- oder App-Änderungen mit Tests, nie Paketdaten. Vor dem Commit
  `npm run verify` (Content-Check, Typecheck, Vitest, Build, Playwright).
- Dem Eigner melden: Paket-ID, Tabelle aus Schritt 6, Startbefehl aus Schritt 7, offene Hinweise aus
  Schritt 3 und 4.
