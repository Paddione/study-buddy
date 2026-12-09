---
title: Probeklausur nach Kernthemen mit Zeitlimit und Auswertung
status: in-progress
goal: study-buddy-probeklausur
branch: feat/probeklausur
created: 2026-12-10
---

# Plan: study-buddy-probeklausur

Pfad: feature. Repo-Vertrag: `main_branch: main`, `tickets: none`, `task_runner: none`, `land: ff`.

## Task 1: Zusammenstellung `src/exam/exam.ts` (Kriterium 1)
- `EXAM_LENGTHS` kurz/normal/lang = 30/60/90 min; `examSize(minutes)` aus 1,5 min je Frage und 6 min je Übung bei 70/30-Mischung (10/21/31 Elemente).
- `allocate(n, weights)` nach größtem Rest; Gewicht je Kernthema = Zahl seiner Kapitel, Kapitel ohne Kernthema als Restanteil 10 %.
- `buildExam({ minutes, seed, chapters, questions, exercises })`: Seed-RNG (mulberry32), keine Dubletten, Fehlmengen eines Themas aus dem Rest auffüllen. Übungen nur mit Musterlösung.
- Test: `tests/unit/exam.test.ts` (Suite `exam`).

## Task 2: Bewertung (Kriterium 2)
- `gradeExam(items, outcomes)`: Frage 1 Punkt, Übung 4 Punkte (voll 1, teilweise 0,5, nicht 0); Summe und Ergebnis je Kernthema mit Kapiteln, in denen Punkte fehlen.
- Test in `tests/unit/exam.test.ts`.

## Task 3: Store und UI (Kriterium 3)
- `src/app/store.ts`: Einträge `exam|<id>` (`ExamAttempt` mit Seed, Dauer, Elementen, Antworten, Selbstbewertung, Abgabeart); im Export enthalten.
- `src/app/views/ExamView.tsx` unter `#/probeklausur` (Start mit Länge und früheren Versuchen) und `#/probeklausur/<id>` (Durchlauf mit Countdown, Selbstbewertung, Auswertung je Kernthema mit Kapitellinks). `NAV`-Eintrag „Probeklausur“.
- Abgabe bucht beantwortete Fragen per `store.recordAnswers` in den Fehlerkorb.
- Countdown als `role="timer"` ohne Live-Ansage; eigene Live-Region nur bei 10, 5 und 1 Minute Restzeit.

## Task 4: E2E (Kriterien 3, 4)
- `tests/e2e/exam.spec.ts`: Ablauf mit Abgabe, Selbstbewertung, Auswertung, Fehlerkorb; zweiter Test mit `page.clock` für Zeitablauf; axe auf Start, Durchlauf, Selbstbewertung, Auswertung.

## Task 5: Abschluss (Kriterium 5)
- `npm run verify`, Content-Check, Screenshots (`srn2ps`) Start/Frage/Auswertung 1440/390 nach `~/study-buddy/.artifacts/study-buddy-probeklausur/`, PROGRESS, `land`.
