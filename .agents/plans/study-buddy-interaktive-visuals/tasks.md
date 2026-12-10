---
goal: study-buddy-interaktive-visuals
health_goals: [G-STUDY02]
branch: feature/study-buddy-interaktive-visuals
---

# Plan: study-buddy-interaktive-visuals

Zwei bedienbare Visual-Typen und Inhalte für alle 18 SRN2PS-Kapitel (Goal `.agents/goals/study-buddy-interaktive-visuals/GOAL.md`).

## File Structure

| Datei | Änderung |
|---|---|
| `src/schema/package.ts` | `sequence` und `reveal` im `VisualSchema`, Akteur-Index-Prüfung, `isInteractiveVisual` |
| `src/ingest/validate.ts`, `src/cli/validate.ts` | `sectionRef`-Prüfung, Warnung ohne interaktives Visual, `stats.missingInteractive`, Flag `--count-missing-interactive` |
| `src/app/components/SequenceVisual.tsx`, `RevealVisual.tsx` (neu) | Renderer mit Tastatur, Live-Region, Motion-Tokens |
| `src/app/views/ChapterView.tsx`, `src/app/styles.css` | Einbindung und Stil |
| `tests/fixtures/generated/DEMO01-K1.json` | je ein Beispiel |
| `tests/unit/visuals-schema.test.ts` (neu), `tests/unit/build-validate.test.ts` | Kriterien 1 und 3 |
| `tests/e2e/visuals.spec.ts` (neu) | Kriterium 2 |
| `.agents/skills/study-package/SKILL.md` | Regeln für beide Typen |

## Tasks

1. Schema erweitern, rückwärtskompatibel; `npx vitest run tests/unit/visuals-schema.test.ts` grün, `npm run validate -- --package rbwps` gültig.
2. Validator und CLI-Flag; `tests/unit/build-validate.test.ts` grün.
3. Renderer und Stil; `npx playwright test tests/e2e/visuals.spec.ts` grün (desktop + mobile, reduzierte Bewegung, axe).
4. Skill und Fixture ergänzen.
5. Inhalte: je Kapitel ein Visual aus Kapitelstruktur, Kernaussagen und Digest schreiben (Patch im Scratchpad, Original-Sicherung vorher), anwenden, `npm run --silent validate -- --package srn2ps --count-missing-interactive` → `0`.
6. Durchsicht aller 18 Visuals bei 390 px, Belege nach `.artifacts/study-buddy-interaktive-visuals/`.
7. Verify: `npm run verify` grün, `node scripts/check-no-content.mjs --count` → `0`, `python3 ~/scripts/agent-workspace.py land`.
