# Progress: study-buddy-uebung-mc

Prozent: 100 %

## Erledigt
- 2026-12-15: Kriterium 1 — Beleg: 581ef95, `tests/unit/exercise-choices.test.ts` (Schema, Fixture, Validator, CLI `--count-missing-choices` = 6 ohne Datei / 0 mit Datei); `npx vitest run` 19 Dateien, 98 Tests grün.
- 2026-12-15: Kriterium 2 — Beleg: 581ef95, `tests/e2e/exercise-mc.spec.ts` (falsch → rot + richtige Option markiert, „Nochmal", richtig → Status „Gelöst", Persistenz nach Reload, axe zweimal ohne Befund) desktop + mobile grün.
- 2026-12-15: Kriterium 3 — Beleg: `npm run validate -- --package rbwps` GÜLTIG, „Übungen mit MC: 393/393 (445 Fragen)", `--count-missing-choices` 0; `--package srn2ps` GÜLTIG, „169/169 (219 Fragen)", `--count-missing-choices` 0. Inhalte nur auf F: unter `_built/<pkg>/generated/exercises/`.
- 2026-12-15: Kriterium 4 — Beleg: Stichprobe 30 von 664 Fragen, LCG-Seed 20261215 (Skript im Session-Scratchpad `mc/sample.mjs`), gegen Musterlösung bzw. Heftabschnitt geprüft (u. a. BWI01 GK-Rentabilität 18,88 %, SRN03 Broadcast 192.168.20.255, SRN05 Logfile-Auswertung technisch-detektierend, SRN05 CT/Google): 0 mehrdeutig, 0 falsch.
- 2026-12-15: Kriterium 5 — Beleg: 581ef95, `.agents/skills/study-package/SKILL.md` Schritt 5b, Fixture `tests/fixtures/generated/exercises/DEMO01.json`.
- 2026-12-15: Kriterium 6 — Beleg: `npm run verify` grün (e2e 36 passed) nach c37fde5 (vorbestehender TTS-E2E-Race auf main behoben: 1-s-Audiofixture endete vor dem Pause-Klick), `check:content` „ok: kein Studienmaterial im Repo", Abschluss per `agent-workspace.py land`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
