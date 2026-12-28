# Plan: study-buddy-darkmode

goal: study-buddy-darkmode
health_goals: [G-STUDY01]

## Zielbild
Hell/Dunkel/Automatisch über `html[data-theme]`, zweiter Token-Satz in `styles.css`, Sidebar-Umschalter + Einstellungen-Select, Persistenz in `localStorage` (`study-buddy:theme`), Init-Script gegen Aufblitzen. Details: `.agents/goals/study-buddy-darkmode/GOAL.md` D1–D5.

## Schritte

1. Logik zuerst (RED → GREEN)
   - `src/app/theme.ts`: `ThemeMode` (`auto|light|dark`), `resolveTheme(mode, systemDark)`, `normalizeThemeMode`, `loadThemeMode`/`saveThemeMode` (localStorage, try/catch wie `tts.ts`), `applyTheme`, Event `study-buddy:theme`, Hook `useTheme` (State + Theme-Event + Media-Listener im Auto-Modus).
   - `tests/unit/theme.test.ts`: Resolve-Matrix, Normalize-Fälle, Default.
2. Boot + Palette
   - `index.html`: Meta `color-scheme` → `light dark`; Inline-Script im Head setzt `data-theme` aus Speicher/System vor dem Rendern (Schlüssel mit `theme.ts` synchron halten).
   - `src/app/styles.css`: Block `:root[data-theme='dark']` mit dunklen Token-Werten (Papier, Tinte, Signal/Pass/Caution/Fail + Soft-Stufen) und `color-scheme: dark`; Overrides für Weiß-auf-Fill (`.btn-primary`, `.badge-toast`, `.keypoints li::before`, `.status-versucht`-Span, `.seq-num`/`.seq-arrow`, `.hop-bestanden .hop-dot` dunkler Text auf hellem Pass) und hartkodierte Hex-Texte (`.badge-hint`, `.q-ref`, XP-Grün `#0e5a30`, Amber `#7a5300`). Keine neuen Transitionen/Farben außerhalb der Tokens (Motion-Test bleibt grün, falls er Animations-Dauern prüft — Theme-Wechsel selbst ohne Animation).
3. Oberflächen
   - `src/app/components/ThemeToggle.tsx`: Button in der Sidebar unter dem HUD (Mond-/Sonne-SVG, `data-testid="theme-toggle"`, `aria-pressed`), schaltet explizit Hell↔Dunkel über `useTheme`.
   - `src/app/App.tsx`: `ThemeToggle` in der Rail; `useTheme`-Effekt auf Shell-Ebene, damit `data-theme` auch ohne Toggle-Sicht aktuell bleibt (Systemwechsel im Auto-Modus).
   - `src/app/views/SettingsView.tsx`: Abschnitt „Darstellung“ mit Select (Automatisch/Hell/Dunkel), Speichern-Button wie die anderen Formulare, Statusmeldung, Anzeige des aktuell aktiven Themes.
4. Tests + Belege
   - `tests/e2e/darkmode.spec.ts`: Describe dunkles System (Start dunkel, Toggle hell + Reload-Persistenz, Auto-Follow per `emulateMedia`), Describe helles System (Settings-Select dunkel + Reload, axe dunkel auf Übersicht/Kapitel/Quiz/Übungen/Einstellungen).
   - `.artifacts/shots-darkmode.mjs`: Screenshots Dunkel Übersicht + Quiz bei 1440/390 px nach `.artifacts/study-buddy-darkmode/` (Skript wie bei Gamification aus `$TMPDIR` starten, Preview-Zombie danach beenden).
5. Abschluss
   - `npm run verify` grün; `node scripts/check-no-content.mjs --count` = 0; `node ~/scripts/goal-lint.mjs --repo .` still; Commits `feat(theme): …` + `chore(goals): …`; `python3 ~/scripts/agent-workspace.py land`; `./sync-board.sh`; `PROGRESS.md` mit Belegen (Eigner-Kriterium bleibt bis zur Freigabe offen).

## Abnahme je Schritt
- Schritt 1: fokussierter Vitest-Lauf grün vor UI-Arbeit.
- Schritt 4: Specs rot sehen (ohne Theme-Code), dann grün.
- Schritt 5: volle `npm run verify` einmal nach letzter CSS-/Code-Änderung.
