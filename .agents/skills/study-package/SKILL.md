---
name: study-package
description: Verarbeitet ein neues Lernpaket (Studienhefte als HTML oder PDF plus Klausurvorgaben) für study-buddy - Import, Validierung, Generierung von Erklärung, Merkkarten und Kapitelquiz je Kapitel, Abdeckungsprüfung und App-Start. Trigger auf neues Lernpaket, neues Modul, Studienhefte importieren, Klausurvorbereitung für Modul X, study-buddy Paket bauen.
---

# Lernpaket verarbeiten

Ein Lernpaket ist ein Ordner mit Studienheften eines Moduls und einer Vorgaben-Datei. Ergebnis ist ein
gebautes Paket unter `<datenwurzel>/<paket-id>/`, das die App offline anzeigt. Die Datenwurzel ist
`STUDY_BUDDY_DATA`, sonst `/mnt/f/study-buddy-content/_built` (falls vorhanden), sonst `_built/` im Repo;
`npm run -s package -- list` zeigt sie in der ersten Zeile. Unten steht `$DATA` dafür
(`DATA=$(npm run -s package -- list | head -1 | cut -d' ' -f2-)`). Alle Befehle laufen im Root des
`study-buddy`-Repos. In der Umgebung des Repo-Eigners ist ein Worktree
(`python3 ~/scripts/agent-workspace.py create --repo ~/study-buddy <branch>`) nötig, wenn Parser-, Schema-
oder App-Code geändert wird; auf anderen Rechnern direkt im Klon arbeiten.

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

Erwartet: je Heft eine Datei `<HEFT>_<Version>.html` und/oder `.pdf` direkt auf oberster Ebene von `<quelle>`
(Unterordner werden nicht durchsucht) sowie `Vorgaben.txt` (alternativ `Klausurvorgaben.txt` oder
`Pruefungsvorgaben.txt`). Liegen HTML und PDF mit gleichem Basisnamen vor, nimmt der Import HTML; bei
abweichenden Basisnamen für dasselbe Heft `--format html` oder `--only` nutzen, sonst wird das Heft doppelt
importiert.

Formatunterschiede:
- **HTML** (bevorzugt): Erwartet WBH-/SEUME-Klassen (`h1.h1`, `div.lsg[id]`, `p.verweis-aufg-lsg`,
  `div.aufgabeha`) und eingebettete `data:image/...;base64`-Bilder (externe Bild-Links werden mit Warnung
  übersprungen).
- **PDF** (Rückfall): Text-only (`imageCount: 0`, `Abb.`/`Tab.`-Unterschriften bleiben als Text erhalten).
  Struktur kommt aus `Inhaltsverzeichnis` mit Punktlinien (`1 Titel ... 5`) und den Anhängen
  `A. Lösungen der Übungen` / `B. Lösungen der Aufgaben`.

Fehlt die Vorgaben-Datei, den Eigner nach Kernthemen und Hilfsmitteln fragen und sie als `Vorgaben.txt` in
dieser Form anlegen:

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
`--out <datenwurzel>` schreibt woanders hin. Mit `--tts none|explanation|studytext|exercises|both|all`
(optional `--tts-chapters <ID1,ID2>` und `--tts-voice mann-ruhig`) wird im Manifest festgehalten, welche
Prosateile des Pakets lokal per Qwen3-TTS vertont werden sollen. Ein erneuter Import ersetzt `chapters/`,
`img/`, `exercises.json` und `manifest.json`, behält aber `generated/`, `audio/` und bestehende
TTS-Einträge.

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
node -e 'const m=require(process.argv[1]); for (const c of m.chapters) console.log(c.id, c.title, JSON.stringify(c.coreTopics))' "$DATA/<paket-id>/manifest.json"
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

2. Datei `$DATA/<paket-id>/generated/<kapitel-id>.json` schreiben
   (Schema `GeneratedChapterSchema` in `src/schema/package.ts`, vollständiges Beispiel in
   `tests/fixtures/generated/DEMO01-K1.json`):

   | Feld | Inhalt |
   |---|---|
   | `chapterId` | exakt die Kapitel-ID |
   | `summary` | 2 bis 4 Sätze (≥ 40 Zeichen): worum es geht und warum es für die Klausur zählt |
   | `keyPoints` | 3 bis 8 Kernaussagen, je ein eigenständiger Satz |
   | `explanation` | mindestens 2 Abschnitte `{heading, body}` (bei langen Kapiteln 3 bis 6). `body` (≥ 40 Zeichen) erklärt in eigenen Worten mit Praxisbeispiel |
   | `visuals` | mindestens 1 (`mermaid`, `table`, `sequence` oder `reveal`), davon mindestens 1 interaktives (`sequence` oder `reveal`, sonst Validator-Warnung und `--count-missing-interactive` > 0). Das `i`-te Visual erscheint direkt unter `explanation[i]`, weitere danach — Reihenfolge gezielt auf die Erklärungsabschnitte abstimmen |
   | `flashcards` | mindestens 5 `{front, back}` (Empfehlung: 6–10, bei Kernthema 10–14): ein Konzept/Begriff/Unterschied pro Karte, knappe 1–2-Satz-Antwort. Speisen die Leitner-Wiederholung (`BOX_INTERVALS = [1, 2, 4, 8, 16]` Tage, Index-Schlüssel `chapterId#i`) |
   | `quiz` | mindestens 8 Fragen (bei Kernthema mindestens 10), beide Typen (`mc` und `short`), eindeutige `id` je Kapitel (`q1`, `q2`, …). Speisen Kapitelquiz (bestanden ab 80 %), Fehlerkorb und Probeklausur |
   | `examTips` | konkrete Klausurfallen, Rechenwege, Abgrenzungen oder Hilfsmittel-Hinweise (keine allgemeinen Lerntipps) |

   **Format- und Bewertungsregeln der App (zwingend beachten):**
   - **RichText (`explanation[].body`, siehe `src/app/components/RichText.tsx`)**: Nur Absätze (durch Leerzeile
     `\n\n` getrennt), `- `-Listen, `1. `-Listen, `**fett**` und `` `code` `` werden gerendert. Listen müssen in
     einem eigenen, durch Leerzeilen getrennten Block stehen (jede Zeile des Blocks muss mit `- ` bzw. `1. `
     beginnen, sonst wird der Block als einzelner Absatz mit rohen Bindestrichen gerendert). Kein `*kursiv*`,
     keine `# Überschriften`, keine `[Links](url)`, keine Markdown-Tabellen und keine ` ``` `-Codeblöcke.
   - **Mermaid (`visuals`, siehe `src/app/components/Mermaid.tsx`)**: Mermaid v12 mit `securityLevel: 'strict'`.
     Verlässliche Typen: `flowchart TD`/`LR`, `sequenceDiagram`, `stateDiagram-v2`. Knoten-Labels mit Klammern,
     Doppelpunkten, Schrägstrichen oder Sonderzeichen immer in Anführungszeichen setzen (`A["HTTP (Port 80)"]`).
     Keine HTML-Tags (`<br>`, `<b>`). Kompakt halten (5–10 Knoten). Achtung: `npm run validate` prüft keine
     Mermaid-Syntax — Rendering in Schritt 7 im Browser prüfen.
   - **Tabellen (`visuals` Typ `table`)**: Jede Zeile in `rows` muss exakt so viele Zellen haben wie `columns`;
     die erste Spalte rendert als Zeilenkopf (`<th scope="row">`).
   - **Interaktive Visuals (`sequence`, `reveal`, siehe `src/app/components/SequenceVisual.tsx` und
     `RevealVisual.tsx`)**: Jedes Kapitel bekommt mindestens eins, passend zum Stoff. Beide brauchen `sectionRef`
     (Regeln wie bei Quizfragen; der Validator prüft ihn).
     - `sequence` für **Abläufe** (Handshake, Paketweg durch eine Firewall, Angriff Schritt für Schritt,
       Schlüsselaustausch): `actors` 2–5 kurze Namen (≤ 30 Zeichen, besser ≤ 12, sonst wird es bei 390 px eng),
       `steps` 2–12 mit `from`/`to` als 0-basiertem Akteur-Index (`from === to` = Aktion am Ort, z. B. „prüft
       Regel“), `label` ≤ 40 Zeichen (Empfehlung ≤ 24) als Pfeilbeschriftung, `detail` ein bis zwei Sätze, was in
       diesem Schritt passiert und warum.
     - `reveal` für **Aufbauten** (Schichtenmodell, Zonen einer DMZ, Rollen bei 802.1X, Bestandteile eines
       Zertifikats): `layout` `stack` (übereinanderliegende Schichten, Reihenfolge von oben nach unten) oder `grid`
       (gleichrangige Bereiche), optional `intro` (ein Satz), `parts` 2–8 mit `label` ≤ 40 Zeichen und `detail`
       (ein bis zwei Sätze). Lernende raten erst und decken dann auf, also `label` ohne die Lösung formulieren.
     - Beispiel für beide: `tests/fixtures/generated/DEMO01-K1.json`. Prüfen:
       `npm run --silent validate -- --package <id> --count-missing-interactive` gibt `0` aus.
   - **MC-Fragen (`quiz` Typ `mc`)**: 3 bis 5 plausible `options` ähnlicher Länge/Spezifität, `correct` als
     0-basierte Indexliste. Bei mehreren richtigen Antworten zeigt die App automatisch Checkboxen und Hinweis.
   - **Kurzantworten (`quiz` Typ `short`, siehe `src/app/grading.ts`)**: Bewertung prüft Ganzwort-Teilstring
     nach Normalisierung (`ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`, Sonderzeichen → Leerzeichen). Nur einsetzen, wo ein
     eindeutiger Begriff/Wert erwartet wird. Alle gängigen Schreibvarianten in `accepted` aufnehmen:
     Zusammenschreibung vs. Bindestrich (z. B. `["Routingtabelle", "Routing-Tabelle"]`), Abkürzung und
     Langform (`["TLS", "Transport Layer Security"]`), ggf. Singular/Plural.
   - **`sectionRef` und `explanation` (`quiz`)**: `sectionRef` muss exakt `String(chapter.number)` oder einer
     Abschnittsnummer aus `chapter.sections[].number` entsprechen (unnummerierte Abschnitte wie
     `Zusammenfassung` haben keine Nummer — dort die Kapitelnummer verwenden). `explanation` begründet, warum
     die Lösung stimmt (und ggf. warum typische Fehlannahmen nicht gelten).
   - **Qualität & Abdeckung (`quiz`)**: Alle Hauptabschnitte abdecken; mindestens ein Drittel prüft Verständnis,
     Abgrenzung oder Anwendung auf ein Szenario statt reinem Wortwissen.

3. Sofort prüfen:

   ```bash
   npm run validate -- --package <paket-id> --stage ingest
   ```

   Meldet der Validator `generated/<kapitel-id>.json: …`, die Datei korrigieren, bevor das nächste Kapitel
   beginnt.

## Schritt 5b: Selbsttest zu den Übungen

Jede Übung (inline, selfcheck und Einsendeaufgabe) bekommt interaktive Fragen. Die App zeigt sie als
„Selbsttest“ über dem Freitextfeld und wertet jede Antwort sofort aus. Je Heft eine Datei
`$DATA/<paket-id>/generated/exercises/<heftId>.json` (Schema `ExerciseChoicesFileSchema`, Beispiel
`tests/fixtures/generated/exercises/DEMO01.json`):

```json
{ "heftId": "<HEFT>", "exercises": { "<übungs-id>": [ { "part": "a", "question": "…", "options": ["…", "…", "…", "…"], "correct": 2, "explanation": "…", "sectionRef": "3.2" },
  { "type": "match", "part": "b", "question": "…", "options": ["…", "…"], "items": [ { "label": "…", "answer": 1 } ], "explanation": "…" },
  { "type": "numeric", "part": "c", "context": "…", "question": "…", "answer": 18.88, "tolerance": 0.01, "unit": "%", "explanation": "…" } ] } }
```

Übungen lesen: `node -e` über `$DATA/<paket-id>/exercises.json` (`questionHtml`, `solutionHtml`, `chapterId`).

Regeln:
- Je Teilaufgabe (a, b, c …) eine Frage mit `part`; ohne Teilaufgaben eine Frage mit `part: null`.
- Einfachauswahl: genau 4 Optionen, genau eine richtig (`correct` 0–3). Position der richtigen Option über die Fragen streuen.
- Die richtige Option folgt aus der Musterlösung. Bei Einsendeaufgaben ohne Musterlösung aus dem Kapitelstoff
  ableiten und `sectionRef` (Abschnitt des Hefts) setzen; der Validator verlangt ihn dort.
- Distraktoren passen thematisch (Begriffe, Größen, Geräte aus demselben Stoff), sind aber nach Heft eindeutig
  falsch: keine Teilwahrheiten, kein „auch richtig, nur unvollständig“, keine Synonyme der richtigen Option,
  keine „alle/keine der genannten“. Ähnliche Länge und Form wie die richtige Option.
- Form nach Aufgabe wählen (`type`, fehlt = Einfachauswahl):
  - Zuordnen/Einordnen/Richtig-Falsch-Listen → `"type": "match"` mit `options` (2–10 Kategorien) und
    `items: [{ "label": "…", "answer": <Kategorie-Index> }]` (2–12). Je Element eine Auswahlliste.
  - Rechenaufgaben → `"type": "numeric"` mit `answer`, `tolerance` (Rundung, z. B. 0.01) und optional `unit`.
  - Kurze exakte Antworten (IP-Adresse, Maske) → `"type": "text"` mit `accept` (alle gültigen Schreibweisen).
- Die Frage muss allein beantwortbar sein. Setzt sie ein Fallbeispiel, eine Abbildung, eine Tabelle oder einen
  Vorgängerfall voraus, steht der nötige Sachverhalt in eigenen Worten in `context`. Keine Formulierungen wie
  „laut Lösung“, „im Heft“, „Abb. 3.4“ ohne `context`; der Validator meldet sie als Fehler.
- `explanation` begründet in eigenen Worten, warum die richtige Option stimmt.

Prüfen: `npm run --silent validate -- --package <paket-id> --count-missing-choices` → `0` (Dauerprüfung
`G-STUDY03`).

## Schritt 6: Abdeckung prüfen (und optional vertonen)

```bash
npm run validate -- --package <paket-id>
```

Erwartet: `generiert: N/N` und `GÜLTIG`. Das Stadium `full` (Standard) verlangt für jedes Kapitel eine
gültige generierte Datei und prüft jeden `sectionRef` gegen die Abschnitte des Kapitels.

Sollen Abschnitte zusätzlich mit lokaler Qwen3-TTS-Stimme (Standard: `mann-ruhig`) vertont werden,
erzeugt der Render-Befehl komprimierte OGG/Opus-Dateien unter `audio/` und trägt sie ins Manifest ein
(für alle anderen Abschnitte nutzt die App automatisch die Browser-Sprachausgabe). Standardmäßig wählt
das Skript automatisch das schnellste verfügbare Backend: natives C++ `audio.cpp` (CUDA, Vulkan für
Intel-iGPU/Arc, Metal, HIP oder Multi-Thread-CPU) mit GGUF, sonst PyTorch `qwen_tts` mit Batching
(`cuda`/`xpu`/`mps`/`cpu`). Für Intel-iGPU-Laptops empfiehlt sich `--device igpu --model 0.6b` mit der
Vulkan-Version von `audio.cpp`:

```bash
npm run tts -- --package <paket-id> [--scope explanation,studytext,exercises|both|all] [--chapter <ID>] [--section <Nr>] [--voice mann-ruhig] [--backend auto|audiocpp|pytorch] [--device auto|cuda:0|vulkan:0|igpu|cpu] [--model 1.7b|0.6b] [--dry-run]
```

## Schritt 7: App starten und Stichprobe ansehen

```bash
npm run dev
```

`http://localhost:5181/` öffnen (unter Windows ohne WSL: `start-windows.cmd`). Bei mehreren Paketen wählt `?paket=<paket-id>` das Paket. Stichprobe:
ein Kapitel mit Kernthema öffnen, Diagramme rendern (kein roher Mermaid-Text), Studientext zeigt Bilder,
Quiz lässt sich abschließen, Übungsliste zeigt alle Aufgaben des Pakets.

## Schritt 8: Abschluss

- Im Repo landen nur Parser-, Schema- oder App-Änderungen mit Tests, nie Paketdaten. Vor dem Commit
  `npm run verify` (Content-Check, Typecheck, Vitest, Build, Playwright).
- Dem Eigner melden: Paket-ID, Tabelle aus Schritt 6, Startbefehl aus Schritt 7, offene Hinweise aus
  Schritt 3 und 4.
