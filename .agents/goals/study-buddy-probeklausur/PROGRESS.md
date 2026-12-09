# Progress: study-buddy-probeklausur

Prozent: 100 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/exam.test.ts` → 8/8 grün; Suite `exam: Zusammenstellung` prüft Länge je Dauer (30/60/90 min → 10/21/31 Elemente, geschätzte Zeit ≤ Dauer), 70/30-Mischung, Gewichtung nach Kapitelzahl je Kernthema mit 10 % Restanteil (Zuteilung 15/5/2), keine Dubletten, Auffüllen knapper Themen, Seed-Reproduzierbarkeit. Logik `src/exam/exam.ts`, Commit `0b8fe62`.
- 2026-12-10: Kriterium 2 — Beleg: Suite `exam: Bewertung` grün: Frage 1 Punkt, Übung 4 Punkte (voll/teilweise/nicht = 1/0,5/0), Summe 8 von 16, Ergebnis je Kernthema schwächstes zuerst mit Kapiteln der verlorenen Punkte. Commit `0b8fe62`.
- 2026-12-10: Kriterium 3 — Beleg: Playwright `tests/e2e/exam.spec.ts` (desktop + mobile) grün: kurze Probeklausur mit 10 Aufgaben (7 Fragen, 3 Übungen), eine Frage falsch, Reload hält Antworten, Abgabe, Selbstbewertung voll/teilweise/nicht → „12 von 19 Punkten (63 %)“, Ergebnis je Kernthema mit Kapitellink (öffnet das Kapitel), Übersicht zeigt Fehlerkorb „1 Frage“, Versuch unter „Frühere Versuche“ einsehbar; zweiter Test: Countdown per `page.clock` vorgespult (D6) → automatische Abgabe mit „Die Zeit ist abgelaufen“.
- 2026-12-10: Kriterium 4 — Beleg: axe (wcag2a/aa, wcag21a/aa) ohne `serious`/`critical` auf Start, Durchlauf (Frage und Übung), Selbstbewertung und Auswertung, desktop und mobile; Countdown als `role="timer"` ohne `aria-live`, separate Live-Region sagt nur „Noch 10 Minuten.“ an und bleibt 5 s später unverändert (Test 2).
- 2026-12-10: Kriterium 5 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 37/37, Build, Playwright 8/8); `node scripts/check-no-content.mjs --count` → `0`; `python3 ~/scripts/agent-workspace.py check` still. Screenshots mit `srn2ps` (Start, Frage, Übung, Selbstbewertung, Auswertung; 1440 und 390 px) unter `~/study-buddy/.artifacts/study-buddy-probeklausur/` (gitignored). Landung per `python3 ~/scripts/agent-workspace.py land` auf `origin/main`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
