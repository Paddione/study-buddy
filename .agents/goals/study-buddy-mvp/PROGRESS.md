# Progress: study-buddy-mvp

Prozent: 100 %

## Erledigt
- 2026-12-09: Kriterium 1 — Beleg: dotfiles-`master` Commit `9d5b5131` (Einträge in `worktrees.yaml`, `skills.yaml`, `repos.txt`); `python3 ~/scripts/agent-resources.py check-doctrine` → `0 repo(s) with doctrine findings`.
- 2026-12-09: Kriterium 2 — Beleg: `npm run ingest -- --source /mnt/f/study-buddy-content --package srn2ps` und `npm run validate -- --package srn2ps` → GÜLTIG. SRN03 html 7 Kapitel/69 Aufgaben/65 mit Lösung/Quelle 69/40 Bilder, SRN05 6/52/49/52/32, SRN14 5/48/39/48/39; 18 Kapitel, Abweichung Aufgaben zu Quelle 0; Kernthemen (6) und Hilfsmittel (2) aus `Vorgaben.txt`. Commit `d18311b`.
- 2026-12-09: Kriterium 3 — Beleg: `npm run ingest -- --source /mnt/f/study-buddy-content --package srn14pdf --format pdf --only SRN14_1222N01 --out <scratch>` → SRN14 pdf 5 Kapitel, 48 Aufgaben, 39 mit Lösung (40 verknüpfte Aufgaben im Quell-HTML, Schwelle 36), Validierung GÜLTIG; Vitest `ingest-pdf.test.ts` grün.
- 2026-12-09: Kriterium 4 — Beleg: `npm run validate -- --package srn2ps` → `generiert: 18/18`, GÜLTIG (Schema erzwingt Kernaussagen, ≥ 1 Diagramm/Tabelle, ≥ 5 Merkkarten, ≥ 8 Quizfragen mit Begründung und gültigem Abschnittsverweis). Render-Stichprobe aller 18 Kapitel im Dev-Server: jede Abbildung als SVG oder Tabelle, keine Konsolenfehler.
- 2026-12-09: Kriterium 5 — Beleg: Vitest `planner.test.ts` 6/6 grün (alle Kapitel vor Klausur, Kernthemen-Gewichtung, Wiederholungsblock, Neuplanung, zu kleines Zeitbudget, Lerntage).
- 2026-12-09: Kriterium 6 — Beleg: `npx playwright test` 2/2 grün (desktop 1440, mobile 390: Plan anlegen, Kapitel, Quiz 8/8, Übung DEMO01-IDS21 einzeln gelöst, Reload hält Status, Export/Import-Rundlauf). Screenshots mit echtem Paket unter `.artifacts/` (gitignored): `dashboard-`, `plan-`, `kapitel-`, `quiz-`, `uebungen-` je `1440.png` und `390.png`. Sichtprüfung fand abgeschnittene Klausur-Station der Lernroute bei 1440 px, behoben in `5de0202`.
- 2026-12-09: Kriterium 7 — Beleg: axe-core (wcag2a/aa, wcag21a/aa) im Playwright-Lauf ohne `serious`/`critical` auf Übersicht, Lernplan, Kapitel, Quiz, Übungsliste und Übung, beide Viewports.
- 2026-12-09: Kriterium 8 — Beleg: `.agents/skills/study-package/SKILL.md` (Commit `658394c`). Probelauf nach Skill mit `tests/fixtures/source` in Scratch-Datenwurzel: Ingest GÜLTIG, Kernthemen je Kapitel zugeordnet, Digest und Generierung je Kapitel mit Zwischenvalidierung, `npm run validate -- --package demo` → `generiert: 2/2`, GÜLTIG, Exit 0.
- 2026-12-09: Kriterium 9 — Beleg: `node scripts/check-no-content.mjs --count` → `0`; `npm run verify` Exit 0 (Content-Check ok, Typecheck, Vitest 18/18, Build, Playwright 2/2); Landung auf `origin/main` per `python3 ~/scripts/agent-workspace.py land`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
