# Goal: study-buddy-plan-stufen

health_goals: [G-STUDY01]

## Objective
Der Lernplan rechnet mit dem eigenen Lerntempo statt mit einer starren Annahme und zeigt drei farblich klar unterschiedene Stufen: Mindestplan, ausreichender Plan und vollumfänglicher Plan. Man sieht sofort, welche Stufe das eigene Zeitbudget bis zur Klausur trägt und wie viele Stunden pro Woche für die nächste Stufe fehlen.

## Ist-Befunde
- B1 `src/planner/planner.ts` schätzt Aufwand starr: `WORDS_PER_HOUR = 1000`, `HOURS_PER_EXERCISE = 0.15`, `QUIZ_HOURS = 0.25`, `CORE_TOPIC_FACTOR = 1.3`, `REVIEW_SHARE = 0.2`. Für SRN2PS ergab das 156,16 h; bei 6 h/Woche und 42 Tagen meldet die App nur „Zeitbudget reicht nicht“ (Screenshot `~/study-buddy/.artifacts/dashboard-1440.png`).
- B2 `PlanSettings` kennt nur `examDate`, `hoursPerWeek`, `studyDays`. Lernzeit wird nirgends gemessen.
- B3 Vitest `tests/unit/planner.test.ts` (6 Tests) deckt den heutigen Planer ab; Farbpalette in `src/app/styles.css` (`--pass #17794c`, `--caution #C98A0B`, `--signal #2457D6`).

## Entscheidungen
- D1 (Eigner) Goal gewählt, Reihenfolge 3 von 4. Eigner-Vorgabe: Mindestplan, ausreichender Plan und vollumfänglicher Plan klar abgrenzen und farblich kodieren.
- D2 Stufendefinition:
  - **Mindestplan**: nur Kapitel mit Kernthema; je Kapitel Erklärung, Merkkarten und Kapitelquiz, Selbstüberprüfungsaufgaben; kurzer Wiederholungsblock.
  - **Ausreichender Plan**: alle Kapitel mit Erklärung und Quiz; Studientext für Kernthemen-Kapitel; alle Selbstüberprüfungsaufgaben; Wiederholungsblock.
  - **Vollumfänglicher Plan**: alle Kapitel mit Studientext, alle Original-Übungen, Probeklausur (falls vorhanden) und voller Wiederholungsblock.
- D3 Farbkodierung als Ampel mit Text und Symbol, nie Farbe allein: Mindestplan rot, ausreichend gelb/amber, vollumfänglich grün; Kontrast mindestens WCAG AA.
- D4 Kalibrierung: Lesetempo in den Einstellungen (Standard 1000 Wörter/h). Die App misst die aktive Zeit in Kapitel-, Quiz- und Übungsansicht (nur sichtbarer Tab, Leerlauf über 5 min zählt nicht). Ab zwei abgeschlossenen Kapiteln ersetzt das gemessene Tempo die Annahme; die Einstellungen zeigen beide Werte.
- D5 Der Planer wählt die höchste Stufe, die ins Budget passt, und plant sie; die anderen Stufen werden mit ihrem Stundenbedarf und den nötigen Stunden pro Woche daneben angezeigt.
- D6 (2026-12-10) Umsetzungsparameter: Erklärung und Merkkarten 0,5 h je Kapitel, Probeklausur 1,5 h (60 min plus Selbstbewertung), Wiederholungsanteil 10 / 15 / 20 % je Stufe, Kernthemenfaktor 1,3 in allen Stufen. Leerlauf: Zeit zählt bis 5 min nach der letzten Bedienung, darüber nicht. Messwert gilt ab zwei bestandenen Kapiteln mit je mindestens 60 s Kapitelzeit, begrenzt auf 150 bis 6000 Wörter/h. Das Feld „Stunden pro Woche“ nimmt 0,1-h-Schritte an (vorher 0,5), damit jede Stufe einstellbar ist.

## Erfolgskriterien
1. Stufen und Kalibrierung im Planer — Nachweis: Vitest `planner` erweitert und grün (Aufwand je Stufe streng steigend, Mindestplan enthält nur Kernthemen-Kapitel, gewählte Stufe = höchste passende, Fehlermeldung nur wenn selbst der Mindestplan nicht passt, gemessenes Tempo ersetzt Annahme ab zwei Kapiteln, bestehende 6 Tests weiter grün).
2. Zeitmessung — Nachweis: Vitest für die Messlogik (Leerlaufgrenze, nur sichtbarer Tab, Summierung je Kapitel) mit gefälschten Timern.
3. Anzeige — Nachweis: Playwright mit Fixture-Paket: drei Stufen mit Farbe, Text und Stundenbedarf auf Lernplan und Dashboard; Budget verändern wechselt die gewählte Stufe.
4. Zugänglich — Nachweis: axe ohne `serious`/`critical` auf Lernplan und Dashboard, Desktop und Mobil; Stufe ist ohne Farbe am Text erkennbar.
5. Ausgeliefert — Nachweis: `npm run verify` grün, Content-Check 0, gelandet auf `origin/main`; Screenshots Lernplan und Dashboard mit echtem SRN2PS-Paket bei 6 h/Woche und 42 Tagen unter `.artifacts/` (1440/390 px), dazu die drei Stundenbedarfe für SRN2PS im PROGRESS-Beleg.

## Nicht-Ziele
- Kalender-Export oder Erinnerungen.
- Inhaltliche Änderung der generierten Kapitel.

## Abhängigkeiten
- `study-buddy-probeklausur` (Probeklausur als Bestandteil des vollumfänglichen Plans).
- plan_refs: [.agents/plans/study-buddy-plan-stufen/tasks.md]
