---
health_goals: [G-STUDY01]
branch: feature/study-buddy-hilfe
---

# Plan: study-buddy-hilfe

Hilfeseite in der App: Einstieg, Lernfunktionen und Systembedienung (Start, Lernpakete, Sicherung). Kein eigenes Goal (kleines Feature, kein Überschnitt mit aktiven Goals).

## Entscheidungen

- D1 Hilfe als eigene Route `#/hilfe` mit Eintrag in der Hauptnavigation, Sprungmarken per `?abschnitt=<id>` (Router kennt nur Hash plus Query).
- D2 Zahlen und Planstufen kommen aus den App-Konstanten (`PASS_THRESHOLD`, `BOX_INTERVALS`, `MISTAKE_EXIT_STREAK`, `EXAM_LENGTHS`, `QUESTION_SHARE`, `SAVE_GAP_MS`, `TIER_INFO`), damit die Hilfe nicht veraltet.
- D3 Paketwechsel nur, wenn mehr als ein Paket im Index steht (Link `?paket=<id>`, den `state.tsx` schon auswertet).
- D4 Kein Studienmaterial in der Hilfe; nur Bedienung.

## File Structure

| Datei | Änderung |
|---|---|
| `src/app/views/HelpView.tsx` (neu) | 11 Abschnitte, Inhaltsverzeichnis, Fokus auf Sprungziel |
| `src/app/App.tsx` | Route und Navigationseintrag „Hilfe“ |
| `src/app/views/Dashboard.tsx` | Hinweis „Neu hier?“ ohne Klausurdatum |
| `src/app/styles.css` | Abschnitt „Hilfe“ |
| `tests/e2e/help.spec.ts` (neu) | Navigation, Inhalte aus Konstanten, Sprungmarke, axe |

## Tasks

1. HelpView, Route, Navigation, Stil; `npm run -s typecheck` ohne Fehler.
2. `npx playwright test tests/e2e/help.spec.ts` → 2 passed (desktop, mobile).
3. Sichtprüfung 1440/390 px gegen Paketkopie, Belege `.artifacts/study-buddy-hilfe/`.
4. Verify: `npm run verify` Exit 0, `node scripts/check-no-content.mjs --count` → `0`, dann `python3 ~/scripts/agent-workspace.py land`.
