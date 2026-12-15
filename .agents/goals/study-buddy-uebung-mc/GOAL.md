# Goal: study-buddy-uebung-mc

health_probe: {"id":"G-STUDY03","title":"Übungen ohne Multiple-Choice (rbwps + srn2ps)","cmd":"cd ~/study-buddy && echo $(( $(npm run --silent validate -- --package rbwps --count-missing-choices) + $(npm run --silent validate -- --package srn2ps --count-missing-choices) ))","target":0}

## Objective
Jede Übung in study-buddy bekommt Multiple-Choice-Fragen, je Teilaufgabe eine. Alle Optionen passen thematisch, aber nur eine ist richtig; die übrigen sind eindeutig falsch. Ein Klick wertet sofort aus: richtig wird bestätigt, falsch zeigt die richtige Option. Freitextfeld und Musterlösung bleiben erhalten.

## Ist-Befunde
- B1 `ExerciseSchema` (`src/schema/package.ts`) hat nur `questionHtml`/`solutionHtml`; `ExerciseCard.tsx` zeigt Freitextfeld, Musterlösung und Status-Schalter (`offen|versucht|unsicher|geloest`).
- B2 Gebaute Pakete auf `/mnt/f/study-buddy-content/_built`: `rbwps` 393 Übungen (180 inline, 161 selfcheck, 52 assignment), `srn2ps` 169 (78/75/16); zusammen 562, davon 68 Einsendeaufgaben ohne Musterlösung.
- B3 Ein Re-Ingest ersetzt `exercises.json`, behält aber `generated/` (`src/ingest/build.ts`). Kapitel-Inhalte liegen in `generated/<kapitel-id>.json`; Validator `src/ingest/validate.ts`, CLI `src/cli/validate.ts` (`--count`, `--count-missing-interactive`).
- B4 Quiz-MC existiert schon (`QuizQuestionField`, Klassen `mc-option right|wrong`), aber mit Prüfen-Button statt sofortiger Auswertung.

## Entscheidungen
- D1 (Eigner) Alle 562 Übungen inkl. Einsendeaufgaben. Bei Einsendeaufgaben ohne Musterlösung wird die richtige Option aus dem Heftstoff des zugehörigen Kapitels abgeleitet und per `sectionRef` belegt.
- D2 (Eigner) MC zusätzlich zum Freitext, sofortige Rückmeldung beim Klick.
- D3 (Eigner) Je Teilaufgabe eine MC-Frage.
- D4 Ablage `generated/exercises/<heftId>.json` (Map `exerciseId → [{part, question, options[4], correct, explanation, sectionRef?}]`), damit ein Re-Ingest sie behält. Genau 4 Optionen, genau eine richtig; Position der richtigen Option variiert.
- D5 Antwort wird gespeichert; nach einer Antwort ist die Frage gesperrt, „Nochmal" setzt sie zurück. Alle Teilfragen richtig setzt den Status auf `geloest`, sonst mindestens `versucht`.
- D6 Validator: Zod-Schema, unbekannte Übungs-IDs als Fehler, doppelte Optionen als Fehler, `--count-missing-choices` als Dauerprüfung `G-STUDY03`.

## Erfolgskriterien
1. Schema + Validator — Nachweis: Vitest für Schema (4 Optionen, 1 richtig, keine Duplikate) und `--count-missing-choices` grün.
2. UI mit Sofortauswertung — Nachweis: Playwright-Spec auf Fixture-Paket: richtige Option → „Richtig", falsche → rot plus richtige Option markiert, Status wechselt; axe ohne `serious`/`critical`.
3. Inhalte vollständig — Nachweis: `npm run validate -- --package rbwps` und `--package srn2ps` ohne Fehler, `--count-missing-choices` je `0`.
4. Distraktor-Qualität — Nachweis: Stichprobe 30 zufällige Fragen (Seed notiert) manuell gegen Musterlösung/Heft geprüft, 0 mehrdeutige Fragen; Ergebnis in `PROGRESS.md`.
5. Skill `study-package` beschreibt Schritt und Regeln, Fixture enthält Beispiel — Nachweis: Diff.
6. Gelandet ohne geschützte Inhalte — Nachweis: `npm run verify` grün, `check-no-content` ok, Commit auf `origin/main` via `land`.

## Nicht-Ziele
- MC für Kapitelquiz ändern; LLM-Aufrufe zur Laufzeit; Entfernen von Freitext oder Musterlösung.

## Abhängigkeiten
- Laufwerk F: unter `/mnt/f` eingehängt.
