# Plan: study-buddy-gamification

goal: study-buddy-gamification
health_goals: [G-STUDY01]

## Zielbild
XP/Level, Tagesziel+Serie, Badges und Combo-Punkte aus vorhandenem Fortschritt abgeleitet; Sidebar-HUD, Dashboard-Hero, Badge-Regal, Lernreise-Karte mit Avatar; Quiz/Übungen/Review geben sofortige XP-Rückmeldung. Kein Sound, keine Migration (Details: `.agents/goals/study-buddy-gamification/GOAL.md` D1–D8).

## Schritte

1. Logik zuerst (RED → GREEN)
   - `src/app/gamification.ts`: reine Ableitung aus Snapshot-Teilen (quizzes, exercises-State, cards, mistakes egal, exams, opened-`at`) + `today`: `deriveGamification(input) → { xp, bySource, level, title, levelProgress, streakDays, activityDays, todayXp, todayBySource, badges }`; `levelForXp`, `comboMultiplier(streak)`, `BADGES`-Definitionen mit `test(state)`-Prädikaten.
   - `tests/unit/gamification.test.ts`: Grenzwert- und Farm-Fälle aus GOAL-Kriterium 1.
2. Store + State
   - `src/app/store.ts`: `GamifySettings { dailyXpGoal }` unter `${pkg}|gamify`, `getGamify/setGamify`, Snapshot-Feld `gamify`.
   - `src/app/state.tsx`: `gamify` (Ableitung + Tagesziel) im `AppState`; Export-Version bleibt 2.
3. Oberflächen
   - `src/app/components/GamifyHud.tsx`: Sidebar-HUD (Avatar-Emblem `AvatarMark`, Level+Titel, Serien-Flamme SVG, Tagesziel-Balken) + `BadgeWatcher`/Toast (`role=status`, `aria-live=polite`).
   - `src/app/views/Dashboard.tsx`: Hero-Sektion (Avatar, Level, XP-Balken, Serie, Tagesziel), Badge-Regal `BadgeShelf`; RouteTrace bleibt, bekommt Avatar-Marker.
   - `src/app/components/RouteTrace.tsx`: Avatar-Marker auf aktueller Station bzw. Klausur-Ziel bei allen bestanden; Status-Text unverändert.
   - `src/app/App.tsx`: HUD unter Brand, BadgeWatcher in Shell.
4. Juice an den Aktionsorten
   - `src/app/views/QuizView.tsx`: Combo-Zähler (Folge richtiger Antworten), XP-Pop je geprüfter Antwort (`comboMultiplier`: ×1, ab 3er-Serie ×2, ab 5 ×3; Basis 10), Abschluss-Sektion mit XP-Aufschlüsselung des Versuchs + Level-Fortschritt; Bestanden-Feier wie bisher plus XP-Zeile.
   - `src/app/components/ExerciseCard.tsx`: beim Wechsel nach `geloest` XP-Pop (+15) mit `role=status`.
   - `src/app/views/ReviewView.tsx`: Combo/XP-Pop je richtiger Antwort, Runden-Abschluss mit XP-Zeile (richtig ×5 Karten/Fragen) und Celebrate bei ≥ 80 % der Runde.
   - `src/app/views/SettingsView.tsx`: Formular Tagesziel (50/100/200/300) speichert via `store.setGamify`.
   - `src/app/styles.css`: nur Token-Dauern (`--motion-*`), Keyframes nur `transform`/`opacity` (Pops: `pop` vorhanden? sonst `xp-float`, `flame-flicker`); bestehender Reduced-Motion-Block deckt alles ab.
5. Tests + Belege
   - `tests/e2e/gamify.spec.ts`: Demo-Fluss aus Kriterium 2–4 (Quiz-Combo 8/8, Badge „Erster Sieg“, HUD/Hero/Regal/Karte, Übung gelöst, Review-Runde falls fällig, axe, Reduced-Motion-Lauf via `test.use({ reducedMotion })` oder zweites test-Objekt wie `motion.spec.ts`).
   - `.artifacts/shots-gamification.mjs`: Skript nach Muster der Motion-Shots gegen Dev-Server mit Demo-Daten; Screenshots 1440/390 + Video `.webm` ≤ 30 s nach `.artifacts/study-buddy-gamification/`.
6. Abschluss
   - `npm run verify` grün; `node scripts/check-no-content.mjs --count` = 0; `node ~/scripts/goal-lint.mjs --repo .` still; Commits `feat(gamification): …` + `chore(goals): …`; `python3 ~/scripts/agent-workspace.py land` im Worktree; danach `./sync-board.sh`; `PROGRESS.md` mit Belegen fortschreiben (Eigner-Kriterium 7 bleibt bis zur Freigabe offen).

## Abnahme je Schritt
- Schritt 1: fokussierter Vitest-Lauf grün, bevor UI gebaut wird.
- Schritte 3–4: `gamify.spec.ts` zuerst schreiben/rot sehen, dann implementieren (gleiche Specs wie Kriterium 2/3).
- Schritt 6: volle `npm run verify` einmal nach letzter Änderung; Board-Sync-Ausgabe in PROGRESS zitieren.
