---
title: Planstufen (Mindest, ausreichend, vollumfänglich) mit Lernzeitmessung und Lesetempo
status: completed
goal: study-buddy-plan-stufen
branch: feat/plan-stufen
created: 2026-12-10
---

# Plan: study-buddy-plan-stufen

Pfad: feature. Repo-Vertrag: `main_branch: main`, `tickets: none`, `task_runner: none`, `land: ff`.

## Task 1: Planer-Stufen `src/planner/planner.ts` (Kriterium 1)
- `PlanTier`, `TIERS`, `chapterEffort(c, tier, wordsPerHour)`, `tierChapters`, `TIER_REVIEW_SHARE` (10/15/20 %), `EXPLANATION_HOURS = 0.5`, `EXAM_HOURS = 1.5` (nur vollumfänglich, Termin `kind: 'exam'` zu Beginn der Wiederholung).
- `buildPlan` nimmt `tier`, `wordsPerHour`, `hasExam`; ohne Angaben bisheriges Verhalten (vollumfänglich, 1000 Wörter/h), bestehende 6 Tests unverändert.
- `tierNeed`, `planTiers`: höchste passende Stufe, `PlanError` nur wenn der Mindestplan nicht passt.
- `readingTempo`: ab 2 abgeschlossenen Kapiteln mit ≥ 60 s Kapitelzeit ersetzt das gemessene Tempo die Annahme.
- Test: `tests/unit/planner.test.ts` (Suiten `Planstufen`, `Lesetempo`).

## Task 2: Zeitmessung `src/planner/activity.ts` (Kriterium 2)
- `ActiveTimer` (nur sichtbarer Tab, Zeit zählt bis 5 min nach der letzten Bedienung), `startFlushing` (15 s), `sumByChapter`.
- Test: `tests/unit/activity.test.ts` mit `vi.useFakeTimers`.

## Task 3: App (Kriterium 3)
- `src/app/activity.ts`: Hooks `useActivityTracking` (Ereignisse, Sichtbarkeit, Speichern) und `useActiveTime` in Kapitel-, Quiz- und Übungsansicht.
- `src/app/store.ts`: Einträge `time|<kapitel>` und `tempo`; `src/app/state.tsx`: `tempo`, `tiers`, `tierOptions`.
- `src/app/components/TierLadder.tsx`: Ampel rot/gelb/grün mit Name, Balkensymbol, Stundenbedarf, h/Woche, gewählter Stufe; auf Lernplan und Übersicht.
- `SettingsView`: Abschnitt „Lerntempo“ mit Annahme, Messwert und verwendetem Wert.

## Task 4: E2E (Kriterien 3, 4)
- `tests/e2e/plan-tiers.spec.ts`: Budget je Stufe aus dem Planer bestimmt, Stufenwechsel auf Lernplan, Übersicht zeigt dieselbe Stufe, Lesetempo in den Einstellungen, axe auf Lernplan, Übersicht, Einstellungen.

## Task 5: Abschluss (Kriterium 5)
- `npm run verify`, Content-Check, Screenshots `srn2ps` bei 6 h/Woche und 42 Tagen, Stundenbedarf je Stufe, PROGRESS, `land`.
