# Goal: study-buddy-wiederholung

health_goals: [G-STUDY01]

## Objective
Gelerntes bleibt hängen: Merkkarten werden nach Wiederholungsabständen (Leitner-Kasten) abgefragt, und falsch beantwortete Quizfragen landen in einem Fehlerkorb, bis sie zweimal hintereinander richtig beantwortet sind. Das Dashboard zeigt, was heute fällig ist, und führt mit einem Klick in eine gemischte Wiederholungsrunde.

## Ist-Befunde
- B1 `src/app/store.ts` speichert nur `ExerciseState` (`status`, `answer`, `updatedAt`), `QuizState` (`attempts` mit `score/correct/total`, `best`) und `PlanSettings`. Für Merkkarten gibt es keinen Zustand, für Quizfragen keinen Einzelstand.
- B2 Merkkarten (`generated/<kapitel>.json` → `flashcards[]` mit `front`/`back`) und Quizfragen (`quiz[]` mit stabiler `id`) sind je Kapitel vorhanden; SRN2PS hat 18 Kapitel mit 8–10 Karten und 10–17 Fragen.
- B3 Export/Import (`ExportFile`, `format: 'study-buddy-progress'`, `version: 1`, `entries`) sichert alle Store-Einträge eines Pakets; neue Store-Einträge müssen dort mitlaufen.
- B4 Bestehende Tests: Vitest unter `tests/unit/` (u. a. `grading-store.test.ts`), Playwright `tests/e2e/flow.spec.ts` mit axe auf sechs Ansichten, Fixture-Paket `demo` aus `tests/fixtures/`.

## Entscheidungen
- D1 (Eigner) Goal gewählt, Reihenfolge 1 von 4 („Nutzen zuerst“).
- D2 Leitner mit 5 Fächern und Abständen 1, 2, 4, 8, 16 Tage. „Gewusst“ schiebt ein Fach höher, „nicht gewusst“ zurück in Fach 1. Neue Karten eines Kapitels werden fällig, sobald das Kapitel geöffnet wurde.
- D3 Fehlerkorb: Jede falsch beantwortete Quizfrage kommt hinein und verlässt ihn nach zwei richtigen Antworten in Folge (in Wiederholungsrunde oder Kapitelquiz).
- D4 Wiederholungsrunde mischt fällige Karten und Fehlerkorb-Fragen, höchstens 20 Elemente pro Runde, Kernthemen-Kapitel zuerst.
- D5 Store-Schema-Version steigt; Export/Import nimmt die neuen Einträge mit, ältere Exporte (`version: 1`) bleiben importierbar.

## Erfolgskriterien
1. Leitner- und Fehlerkorb-Logik als reine Funktionen — Nachweis: Vitest-Suite `review` grün (Fachwechsel, Fälligkeit nach Abständen, Fehlerkorb-Ein- und Austritt nach zwei richtigen Antworten, Rundenzusammenstellung mit Obergrenze 20 und Kernthemen zuerst).
2. Zustand bleibt erhalten und wandert mit — Nachweis: Vitest prüft Export/Import-Rundlauf inklusive Karten- und Fehlerkorbstand sowie Import eines `version: 1`-Exports.
3. Dashboard zeigt fällige Karten und Fehlerkorb-Größe, Wiederholungsrunde ist bedienbar — Nachweis: Playwright-Test mit Fixture-Paket: Quizfrage falsch beantworten → Fehlerkorb 1 auf dem Dashboard; Runde starten, Karte als gewusst markieren, Frage zweimal richtig → Fehlerkorb 0; Reload hält den Stand.
4. Zugänglich — Nachweis: axe (wcag2a/aa, wcag21a/aa) ohne `serious`/`critical` auf der Wiederholungsansicht, Desktop und Mobil.
5. Ausgeliefert — Nachweis: `npm run verify` grün, `node scripts/check-no-content.mjs --count` = 0, gelandet auf `origin/main`; Screenshots der Wiederholungsansicht mit echtem Paket unter `.artifacts/` (1440/390 px).

## Nicht-Ziele
- SM-2 oder andere adaptive Algorithmen.
- Neue generierte Inhalte; es werden nur vorhandene Karten und Fragen genutzt.

## Abhängigkeiten
- Keine.
- plan_refs: [.agents/plans/study-buddy-wiederholung/tasks.md]
