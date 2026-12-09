---
title: Leitner-Merkkarten, Fehlerkorb und Wiederholungsrunde
status: in-progress
goal: study-buddy-wiederholung
branch: feat/wiederholung
created: 2026-12-09
---

# Plan: study-buddy-wiederholung

Pfad: feature. Repo-Vertrag: `main_branch: main`, `tickets: none`, `task_runner: none`, `land: ff`.

## Task 1: Reine Logik `src/review/review.ts` (Kriterium 1)
- `BOX_INTERVALS = [1, 2, 4, 8, 16]`, `ROUND_LIMIT = 20`, `MISTAKE_EXIT_STREAK = 2`.
- `reviewCard(prev, known, today)`: gewusst → Fach + 1 (max. 5), nicht gewusst → Fach 1; fällig nach Abstand des neuen Fachs.
- `dueCards({ chapters, opened, cards, today })`: neue Karten geöffneter Kapitel und Karten mit `due <= today`.
- `applyAnswer(prev, correct, ...)`: falsch → Fehlerkorb mit Serie 0; richtig → Serie + 1, ab 2 raus (`null`).
- `buildRound({ cards, questions, chapters, limit })`: Kernthemen-Kapitel zuerst, Karten und Fragen abwechselnd, höchstens 20.
- Test: `tests/unit/review.test.ts` (Suite `review`).

## Task 2: Store und Export (Kriterium 2)
- `src/app/store.ts`: Einträge `opened`, `card`, `mistake`; `snapshot(pkg)`, `markOpened`, `reviewCard`, `recordAnswers`; Export `version: 2`, Import nimmt `version: 1` und `2`.
- Test: `tests/unit/grading-store.test.ts` um Rundlauf mit Karten/Fehlerkorb und Import eines `version: 1`-Exports erweitern.

## Task 3: UI (Kriterium 3)
- `src/app/state.tsx`: `cards`, `mistakes`, `opened` im AppState.
- `src/app/review-data.ts`: Hook lädt generierte Kapitel (gecacht in `data.ts`) und liefert fällige Karten und Fehlerkorb-Fragen.
- `src/app/views/ReviewView.tsx` unter `#/wiederholung`, Eintrag in `NAV`; `QuizView` exportiert `Question` und bucht Ergebnisse in den Fehlerkorb; `ChapterView` markiert Kapitel als geöffnet.
- `Dashboard`: Abschnitt „Wiederholung“ mit fälligen Karten, Fehlerkorb und Startlink.
- Stil in `src/app/styles.css` (Karteikasten-Fächer im Stil der Lernroute).

## Task 4: E2E und Zugänglichkeit (Kriterien 3, 4)
- `tests/e2e/review.spec.ts`: Frage falsch → Fehlerkorb 1; Runde: Karte gewusst, Frage richtig; zweite Runde: Frage richtig → Fehlerkorb 0; Reload hält Stand; axe auf Wiederholungsansicht.

## Task 5: Abschluss (Kriterium 5)
- `npm run verify`, `node scripts/check-no-content.mjs --count`, Screenshots mit `srn2ps` nach `.artifacts/` und `~/study-buddy/.artifacts/study-buddy-wiederholung/`, PROGRESS, `land`.
