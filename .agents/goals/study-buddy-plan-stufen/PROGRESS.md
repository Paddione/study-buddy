# Progress: study-buddy-plan-stufen

Prozent: 100 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/planner.test.ts` → 13/13 grün: bestehende 6 Tests unverändert grün, neu Aufwand je Stufe streng steigend (gesamt, je Kapitel, h/Woche), Mindestplan nur Kernthemen-Kapitel ohne Probeklausur, gewählte Stufe = höchste passende (voll/ausreichend/mindest je nach Budget), Fehler nur wenn selbst der Mindestplan nicht passt, Probeklausur-Termin vor der Wiederholung, gemessenes Tempo ersetzt die Annahme ab zwei Kapiteln. Commit `08e96e9`.
- 2026-12-10: Kriterium 2 — Beleg: `npx vitest run tests/unit/activity.test.ts` → 3/3 grün mit `vi.useFakeTimers`: Leerlauf zählt nur bis 5 min nach der letzten Bedienung, verborgener Tab zählt nicht, Summierung je Kapitel und Art über periodische Abgleiche (K1 kapitel 240 s, quiz 60 s; K2 kapitel 60 s). Commit `08e96e9`.
- 2026-12-10: Kriterium 3 — Beleg: Playwright `tests/e2e/plan-tiers.spec.ts` (desktop + mobile) grün: drei Stufen mit Name, Balkensymbol, Stundenbedarf und h/Woche auf Lernplan und Übersicht; Budget aus dem Planer je Stufe gewählt, Speichern wechselt die gewählte Stufe voll → mindest → ausreichend; vollumfänglich zeigt Probeklausur-Termin, Mindestplan nicht; Einstellungen zeigen angenommenes (1.000) und gemessenes Tempo, Änderung auf 2.000 Wörter/h greift.
- 2026-12-10: Kriterium 4 — Beleg: axe (wcag2a/aa, wcag21a/aa) ohne `serious`/`critical` auf Lernplan, Übersicht und Einstellungen, desktop und mobile; Stufe steht als Text („Mindestplan“, „Ausreichender Plan“, „Vollumfänglicher Plan“, „Dein Plan“) neben Farbe und Symbol. Ein Kontrastbefund des Bernstein-Namens auf hellem Grund wurde vor Commit `08e96e9` behoben (`#7a5300`).
- 2026-12-10: Kriterium 5 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 47/47, Build, Playwright 10/10); `node scripts/check-no-content.mjs --count` → `0`; `python3 ~/scripts/agent-workspace.py check` still. Screenshots mit `srn2ps` bei 6 h/Woche, Klausur in 42 Tagen, Lerntage Mo–Sa: `~/study-buddy/.artifacts/study-buddy-plan-stufen/plan-stufen-lernplan-{1440,390}.png` und `plan-stufen-dashboard-{1440,390}.png` (gitignored). Stundenbedarf SRN2PS bei 1000 Wörtern/h: Mindestplan 29,85 h (5,0 h/Woche, 15 Kapitel, gewählt), ausreichender Plan 137,31 h (22,9 h/Woche), vollumfänglicher Plan 171,16 h (28,6 h/Woche). Landung per `python3 ~/scripts/agent-workspace.py land` auf `origin/main`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
