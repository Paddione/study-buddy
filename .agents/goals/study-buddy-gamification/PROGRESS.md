# Progress: study-buddy-gamification

Prozent: 71 %

## Erledigt
- 2026-12-28: Goal angelegt (Fragerunde Eigner: Umfang Kern-Loop+Extras, Ton lebhaft-aber-ruhig ohne Sound, Modus anlegen+planen+umsetzen); alle 9 Repo-Goals bei 100 %, keine Locks, Worktree `feat/study-buddy-gamification` angelegt.
- 2026-12-28: Kriterium 1 — Beleg: `npx vitest run tests/unit/gamification.test.ts` → 10/10 grün (leer=0 XP/Level 1, Quiz nur Bestwert/Farm-Schutz, Bestanden-Bonus 120, Level-Grenzen 99/100/300 + Titel bis Großmeister, Serie heute/gestern/Lücke/Zukunft, Tages-XP nur datierte Ereignisse = 180 im Fall, alle 11 Badges einzeln an/aus, Combo ×1/×2/×3, Tagesziel-Default 100); in `npm run verify` Vitest gesamt 112/112.
- 2026-12-28: Kriterium 2 — Beleg: `npx playwright test tests/e2e/gamify.spec.ts` desktop + mobil grün: Q1 `+10 XP`, Combo-Chip ab Serie ×2, Q3 `+20 XP · Combo ×2`, Abschluss `+180 XP in dieser Abfrage` (Session) und `130 XP gesamt · Level 2 (Schüler)` persistent, `Neues Level: 2`, Badge-Toast „Erster Sieg“ sichtbar, Übung gelöst `+15 XP – Übung gelöst!` an Karte und HUD (145 XP), Review-Runde mit `review-xp` + Abschlusszeile `+15 XP in dieser Runde.`.
- 2026-12-28: Kriterium 3 — Beleg: derselbe Spec-Lauf prüft Sidebar-HUD (`hud-level/hud-xp/hud-streak/hud-daily` auf Übersicht, Übung und nach Tagesziel-Änderung), Dashboard-Hero (`hero-level/hero-xp/hero-daily` mit „geschafft!“), Badge-Regal (`badge-erster-sieg` unlocked, `badge-count` = 3 von 11 nach perfektem Quiz) und Lernreise-Karte (`.hop-avatar` auf erster nicht bestandener Station). Tagesziel-Formular in Einstellungen (50/100/200/300) im Spec auf 200 gestellt, HUD folgt.
- 2026-12-28: Kriterium 4 — Beleg: axe ohne `serious`/`critical` in `gamify.spec.ts` auf Übersicht (vor/nach Bestanden), Quiz (nach Settle) und Wiederholung; Reduced-Motion-Lauf desselben Spec: `feedback-xp` als Text sichtbar, `getAnimations().filter(running).length === 0`; `motion-tokens.test.ts` 4/4 grün (nur Token-Dauern, nur transform/opacity). Dabei Kontraste an `.badge-hint`, `.feedback-xp`/XP-Texten und `.q-ref` auf WCAG AA nachgedunkelt (vorher zu hell auf weichen Hintergründen).
- 2026-12-28: Kriterium 5 — Beleg: unter `.artifacts/study-buddy-gamification/` (gitignored): `hero-{1440,390}.png`, `karte-{1440,390}.png`, `quiz-combo-1440.png`, `quiz-abschluss-1440.png`, `badge-regal-390.png`, `uebersicht-{1440,390}.png`, Video `gamification-clip-1280.webm` (11,4 s per ffprobe, ≤ 30 s); Skript `.artifacts/shots-gamification.mjs` gegen Demo-Paket. Solo-Spieltest (D7): voller Fluss Quiz-Serie → Bestehen → Level-Up → Badge-Toast → Übersicht/Regal/Karte → Übung → Review → Tagesziel per E2E und Shots durchgespielt; ehrliche Schwächen: HUD/XP-Stand zählt Session-Punkte erst bei Abgabe (Combo-Chip zeigt sie live), Serie braucht echte Lerntage (Demo zeigt Tag 1).
- 2026-12-28: Kriterium 6 (Teil) — Beleg: `npm run verify` Exit 0 (Content-Check „ok: kein Studienmaterial im Repo“, `tsc -b`, Vitest 112/112, Build, Playwright 48/48 desktop+mobil); `node scripts/check-no-content.mjs --count` → `0`; `node ~/scripts/goal-lint.mjs --repo .` still; Landung per `agent-workspace.py land` auf `origin/main` (dieser Abschluss); Board-Sync per `./sync-board.sh` folgt direkt nach der Landung — Ausgabe wird als Phase-2-Beleg nachgetragen.

## Nächste Schritte
- Board-Sync ausführen und Beleg in Kriterium 6 nachtragen (Phase 2), dann Eigner-Abnahme (Kriterium 7) mit Screenshots/Video einholen.

## Offene Punkte
- Kriterium 6 offen bis Board-Sync-Beleg (nach Landung).
- Kriterium 7 offen: Eigner-Urteil „fühlt sich wie ein Spiel an“ zu Screenshots/Video aus Kriterium 5.
