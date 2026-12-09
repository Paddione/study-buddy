# Progress: study-buddy-wiederholung

Prozent: 100 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/review.test.ts` → 9/9 grün (Fachwechsel hoch/zurück in Fach 1, Abstände 1/2/4/8/16 Tage, Fälligkeit neuer Karten erst nach Öffnen des Kapitels, Fehlerkorb-Eintritt und Austritt nach zwei richtigen Antworten in Folge, Runde mit Obergrenze 20 und Kernthemen zuerst). Logik in `src/review/review.ts`, Commit `1527488`.
- 2026-12-10: Kriterium 2 — Beleg: `tests/unit/grading-store.test.ts` Suite „Fortschrittsspeicher: Wiederholung“ grün: Export `version: 2` mit Geöffnet-, Karten- und Fehlerkorb-Einträgen, Rundlauf stellt den Snapshot exakt wieder her; Import eines `version: 1`-Exports gelingt, `version: 3` wird abgewiesen. Commit `1527488`.
- 2026-12-10: Kriterium 3 — Beleg: Playwright `tests/e2e/review.spec.ts` (desktop + mobile) grün: Quizfrage q1 falsch → Übersicht „Fehlerkorb 1 Frage“, 5 Karten fällig; Runde 1 (Frage zuerst, dann 5 Karten), Frage richtig, Karten gewusst; Runde 2 Frage erneut richtig → „Im Fehlerkorb liegen 0 Fragen“; nach Reload Fehlerkorb 0, fällig 0, Fach 2 mit 4 Karten.
- 2026-12-10: Kriterium 4 — Beleg: axe (wcag2a/aa, wcag21a/aa) ohne `serious`/`critical` in `review.spec.ts` auf Wiederholung Frage, Karte, Rundenende und leerer Ansicht, Projekte desktop (1440) und mobile (390).
- 2026-12-10: Kriterium 5 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 29/29, Build, Playwright 4/4); `node scripts/check-no-content.mjs --count` → `0`; `python3 ~/scripts/agent-workspace.py check` still. Screenshots mit echtem Paket `srn2ps` (Übersicht, Frage, Rückmeldung, Karte; 1440 und 390 px) unter `~/study-buddy/.artifacts/study-buddy-wiederholung/` (gitignored); Sichtprüfung fand eine leere Restzelle im Karteikasten bei 390 px, behoben vor Commit `1527488`. Landung per `python3 ~/scripts/agent-workspace.py land` auf `origin/main`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
