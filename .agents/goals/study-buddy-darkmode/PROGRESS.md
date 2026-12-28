# Progress: study-buddy-darkmode

Prozent: 83 %

## Erledigt
- 2026-12-28: Goal angelegt (Eigner-Auftrag „darkmode feature“); Ist-Zustand erhoben (kein Theme-System, Token-Architektur, Signal-Doppelrolle Text/Fill), Worktree `feat/study-buddy-darkmode` angelegt.
- 2026-12-28: Kriterium 1 — Beleg: `npx vitest run tests/unit/theme.test.ts` → 4/4 grün (Automatisch folgt System hell/dunkel, explizite Wahl gewinnt, Normalize ungültig → Automatisch, Default ohne Speicher); in `npm run verify` Vitest gesamt 116/116.
- 2026-12-28: Kriterium 2 — Beleg: `npx playwright test tests/e2e/darkmode.spec.ts` desktop + mobil grün: dunkles System startet dunkel (`data-theme=dark`, Papier `rgb(17, 22, 30)`, Toggle `aria-pressed=true`), Sidebar-Umschalter stellt hell und bleibt nach Reload trotz dunklem System hell, Einstellungen-Select `dark` bleibt nach Reload dunkel, Modus Automatisch folgt `emulateMedia`-Wechsel live (Anzeige „Hell“).
- 2026-12-28: Kriterium 3 — Beleg: axe ohne `serious`/`critical` im Dunkelmodus auf Einstellungen, Übersicht, Kapitel, Quiz (nach Animation-Settle), Übungsliste und Lernplan (derselbe Spec-Lauf); Screenshots unter `~/study-buddy/.artifacts/study-buddy-darkmode/` (Hauptcheckout, gitignored): `uebersicht-dark-{1440,390}.png`, `quiz-dark-{1440,390}.png`, `einstellungen-dark-1440.png`, Skript `.artifacts/shots-darkmode.mjs`. Dabei behoben: neue Tokens `--raised` (20 hartkodierte `#fff`-Flächen: Karten/Formulare) und `--ink-fill` (12 `--ink`-Fills mit Weiß-Text: Nav, Tabs, Routen-Panel, Karteikarten-Rückseite u. a.), dunkle Overrides für Primär-Fills (Buttons/Toast/Status/Sequenz/Hop) und hartkodierte Amber-/XP-Texte (`.tag-core`, Combo, Hinweise).
- 2026-12-28: Kriterium 4 — Beleg: `npm run verify` Exit 0 (Content-Check „ok: kein Studienmaterial im Repo“, `tsc -b`, Vitest 116/116, Build, Playwright 52/52 desktop+mobil inkl. Motion-/Gamification-/Visuals-Regression im hellen Standard).
- 2026-12-28: Kriterium 5 — Beleg: `node scripts/check-no-content.mjs --count` → `0`, `node ~/scripts/goal-lint.mjs --repo .` still; Landung per `agent-workspace.py land` ff auf `origin/main` (`f4eb7f7`, darin Feat `c7ef77d`); danach `./sync-board.sh` ohne Fehler: „Cluster synchronisiert: agent-board-564f8b94d5-hx4pl:/app/data/study-buddy -> https://agent-board.devmesh.korczewski.de/study-buddy“ und „lokal synchronisiert nach /home/patrick/apps/agent-board/data/study-buddy“; synchronisiertes Bundle enthält `theme-toggle`/`data-theme` (grep auf JS/CSS), `progress*.json` bleiben erhalten.

## Nächste Schritte
- Eigner-Abnahme (Kriterium 6): Dunkel-Screenshots aus Kriterium 3 beurteilen, Freigabe oder Änderungswünsche im Chat; danach PROGRESS auf 100 % setzen.

## Offene Punkte
- Kriterium 6 offen: Eigner-Urteil zum Dunkelmodus anhand der Screenshots aus Kriterium 3 (Geschmackskriterium, im Chat einzuholen).
