# Progress: study-buddy-motion

Prozent: 86 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/motion-tokens.test.ts` → 4/4 grün (Tokens `--motion-fast` 150 ms, `--motion-base` 250 ms, `--motion-slow` 400 ms, `--motion-celebrate` 900 ms in `:root`; jede `transition`/`animation` nutzt Tokens; Übergänge nur `transform`/`opacity`/`visibility`; Keyframes nur `transform`/`opacity`). Commit `e5c82b2`.
- 2026-12-10: Kriterium 2 — Beleg: `npx playwright test tests/e2e/motion.spec.ts` desktop + mobile grün; Test „Bewegung“ prüft 3D-Drehung der Kapitel- und Wiederholungskarte (`transition-property: transform`, 0.4s, Endmatrix `rotateY(180deg)`), `fade-rise` der Rückmeldung, `nudge` der falschen und `pop` der richtigen Option und Fortschrittspunkte, Feier (12 Funken `burst`, Balken `fill-x`, Überschrift `pop`), Zählwerte `rise` mit Endwert `1` und `88 %`, Station `hop-fill`. Commits `e5c82b2`, `b5a674c`.
- 2026-12-10: Kriterium 3 — Beleg: Test „Reduzierte Bewegung“ (`reducedMotion: 'reduce'`) desktop + mobile grün: nach Kartenflip, jeder Quizrückmeldung, Ergebnis und Übersicht `document.getAnimations()` ohne laufende Animation, Funken `animation-name: none`, Rückmeldung per `role="status"`, Zählwerte stehen sofort auf dem Endwert.
- 2026-12-10: Kriterium 4 — Beleg: axe (WCAG 2.0/2.1 A+AA) ohne `serious`/`critical` nach Abklingen der Animationen auf Kapitel (Karte gedreht), Quiz (Rückmeldung), Quiz-Ergebnis (Feier), Übersicht, Wiederholung (Karte) und Probeklausur, dazu reduziert auf der Übersicht. Dabei behoben: `label-content-name-mismatch` an der Kartenschaltfläche (aria-label ersetzt durch sichtbaren Text plus Hinweis `umdrehen für Antwort`).
- 2026-12-10: Kriterium 5 — Beleg: echtes Paket SRN2PS (Kopie im Scratchpad, damit keine Sicherung nach F: geschrieben wird), Skript `.artifacts/shots-motion.mjs`; unter `.artifacts/study-buddy-motion/`: `karte-dreht-1440.png`, `karte-gedreht-{1440,390}.png`, `quiz-falsch-{1440,390}.png`, `quiz-richtig-{1440,390}.png`, `quiz-feier-{1440,390}.png`, `uebersicht-zaehlt-{1440,390}.png`, `uebersicht-{1440,390}.png`, Video `motion-clip-1440.webm` (13,3 s). Dabei behoben: gewählte Antwort blieb nach dem Prüfen im Auswahl-Blau statt rot/grün (Spezifität von `.mc-option:has(input:checked)`), Test prüft jetzt die rote Randfarbe.
- 2026-12-10: Kriterium 6 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 57/57, Build, Playwright 18/18); `node scripts/check-no-content.mjs --count` → `0`; Abschluss per `python3 ~/scripts/agent-workspace.py land` (ff auf `origin/main`).

## Nächste Schritte
- Eigner sieht `.artifacts/study-buddy-motion/` (Screenshots und `motion-clip-1440.webm`) und bestätigt den Ton oder nennt Änderungen; danach Kriterium 7 eintragen und auf 100 % setzen.

## Offene Punkte
- Kriterium 7 (Eigner-Abnahme des Tons) wartet auf das Urteil des Eigners.
