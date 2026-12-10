# Progress: study-buddy-interaktive-visuals

Prozent: 86 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/visuals-schema.test.ts` → 3/3 grün (sequence/reveal gültig, `sectionRef` Pflicht, Akteur-Index geprüft, Mindestumfang, Label ≤ 40 Zeichen, ältere Kapitel ohne interaktive Visuals gültig); `npm run validate -- --package rbwps` → `GÜLTIG` (27 Warnungen „kein interaktives Visual“, keine Fehler). Commit `cfab483`.
- 2026-12-10: Kriterium 2 — Beleg: `npx playwright test tests/e2e/visuals.spec.ts` desktop + mobile 6/6 grün: Sequenz per Klick, Pfeiltasten, Pos1/Ende und Schrittpunkten, Abspielen bis Schritt 5 per `page.clock`, Aufdecken per Klick, Enter und Leertaste, „Alle aufdecken“; Animationen `fade-rise`/`fill-x` geprüft; mit `reducedMotion: 'reduce'` keine laufende Animation; axe ohne `serious`/`critical`.
- 2026-12-10: Kriterium 3 — Beleg: `tests/unit/build-validate.test.ts` grün (`missingInteractive` 2 ohne, 1 mit Inhalten, Warnung für DEMO01-K2, Fehler bei unbekanntem `sectionRef` 7.7); Skill `.agents/skills/study-package/SKILL.md` beschreibt `sequence` und `reveal` mit Regeln und Prüfbefehl; `tests/fixtures/generated/DEMO01-K1.json` enthält je ein Beispiel.
- 2026-12-10: Kriterium 4 — Beleg: 18 Visuals (10 `sequence`, 8 `reveal`) in `/mnt/f/study-buddy-content/_built/srn2ps/generated/*.json` eingefügt, übrige Inhalte je Datei unverändert (Vergleich gegen Sicherung); `npm run validate -- --package srn2ps` → `generiert: 18/18, interaktiv: 18/18`, `GÜLTIG`; `npm run --silent validate -- --package srn2ps --count-missing-interactive` → `0`.
- 2026-12-10: Kriterium 5 — Beleg: unter `.artifacts/study-buddy-interaktive-visuals/`: `SRN03-K6-reveal-{1440,390}.png`, `SRN05-K3-seq-{1440,390}.png`, `SRN05-K6-seq-{1440,390}.png`, `SRN14-K3-reveal-{1440,390}.png` (Sequenz im mittleren Schritt, Reveal teilweise aufgedeckt), Video `visuals-clip-1280.webm` (22,5 s: Abspielen 802.1X, Aufdecken Analyseansätze), dazu `alle-390-<kapitel>.png` für alle 18 Kapitel. Dabei behoben: Akteursnamen brachen mitten im Wort, mehrzeilige Pfeilbeschriftungen überlappten die Kopfzeile, Visuals in Erklärungsabschnitten erbten die Serifenschrift.
- 2026-12-10: Kriterium 6 — Beleg: `npm run verify` Exit 0 (Content-Check ok, `tsc -b`, Vitest 60/60, Build, Playwright 24/24); `node scripts/check-no-content.mjs --count` → `0`; Abschluss per `python3 ~/scripts/agent-workspace.py land` (ff auf `origin/main`).

## Nächste Schritte
- Eigner sieht `.artifacts/study-buddy-interaktive-visuals/` (Screenshots und `visuals-clip-1280.webm`) und bestätigt Verständlichkeit und Ton oder nennt Änderungen; danach Kriterium 7 eintragen und auf 100 % setzen.

## Offene Punkte
- Kriterium 7 (Eigner-Abnahme) wartet auf das Urteil des Eigners.
