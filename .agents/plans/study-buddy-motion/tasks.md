---
goal: study-buddy-motion
health_goals: [G-STUDY01]
branch: feature/study-buddy-motion
---

# Plan: study-buddy-motion

Ruhig-lebendige Bewegung für study-buddy (Goal `.agents/goals/study-buddy-motion/GOAL.md`). Nur CSS plus
ein kleiner Zähl-Hook, keine Bibliothek. Alle Animationen nutzen Tokens und animieren nur `transform`,
`opacity` (und diskret `visibility` für die Kartenseiten).

## File Structure

| Datei | Änderung |
|---|---|
| `src/app/styles.css` | Motion-Tokens in `:root`, Keyframes `rise-in`, `pop`, `nudge`, `burst`, `fill-x`, `hop-fill`, Seiten-Einblendung, 3D-Karten, Quiz-Rückmeldung, Feier, Zählwerte, Button-Druck; `ping` auf Token |
| `src/app/components/Flashcard.tsx` (neu) | Karte mit Vorder- und Rückseite, 3D-Drehung, inaktive Seite `aria-hidden` |
| `src/app/components/Celebrate.tsx` (neu) | dekorativer Funkenkranz, `aria-hidden` |
| `src/app/components/CountUp.tsx` (neu) | zählt Zahlen hoch, sofortiger Endwert bei reduzierter Bewegung |
| `src/app/views/ChapterView.tsx`, `ReviewView.tsx` | Merkkarten über `Flashcard` |
| `src/app/views/QuizView.tsx`, `ExamView.tsx` | Feier bei bestandenem Kapitel bzw. Auswertung; Balken füllt sich |
| `src/app/views/Dashboard.tsx` | Kennzahlen über `CountUp` |
| `src/app/components/RouteTrace.tsx` | Stagger-Index `--i` für bestandene Stationen |
| `tests/unit/motion-tokens.test.ts` (neu) | Kriterium 1 |
| `tests/e2e/motion.spec.ts` (neu) | Kriterien 2–4 |

## Tasks

1. RED: `tests/unit/motion-tokens.test.ts` und `tests/e2e/motion.spec.ts` schreiben; `npx vitest run tests/unit/motion-tokens.test.ts` schlägt fehl (keine Tokens).
2. Tokens und Regeln in `styles.css`, `ping` auf `--motion-celebrate`; Unit-Test grün.
3. `Flashcard` bauen, Kapitel- und Wiederholungskarten umstellen; `flow.spec.ts` und `review.spec.ts` bleiben grün.
4. Quiz-Rückmeldung (`rise-in` für `.feedback`, `pop` für richtige Option und Fortschrittspunkt, `nudge` für falsche), Feier und Balkenfüllung im Quiz- und Probeklausur-Ergebnis.
5. `CountUp` auf der Übersicht, Füll-Animation bestandener Stationen mit Stagger, Seiten-Einblendung `.page`.
6. `npx playwright test tests/e2e/motion.spec.ts` grün (desktop + mobile, auch `reducedMotion: 'reduce'`).
7. Verify: `npm run verify` grün, `node scripts/check-no-content.mjs --count` → `0`.
8. Belege: Screenshots und Video mit echtem Paket nach `.artifacts/study-buddy-motion/` (Skript `.artifacts/shots-motion.mjs`, gitignored); `PROGRESS.md` fortschreiben; `python3 ~/scripts/agent-workspace.py land`.
