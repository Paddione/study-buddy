# Goal: study-buddy-darkmode

health_goals: [G-STUDY01]
plan_refs: [.agents/plans/study-buddy-darkmode/tasks.md]

## Objective
study-buddy bekommt einen Dunkelmodus: Wer nachts oder in dunkler Umgebung lernt, sieht eine ruhige dunkle Oberfläche in denselben Farben und derselben Typografie — auf Wunsch automatisch nach dem System (Hell/Dunkel), sonst fest über einen Umschalter in der Sidebar oder die Auswahl in den Einstellungen. Die Wahl bleibt im Browser gespeichert und gilt für alle Lernpakete; der helle Modus bleibt unverändert der Standard ohne gespeicherte Wahl bei hellem System.

## Ist-Befunde
- B1 Es gibt kein Theme-System: `index.html` trägt `<meta name="color-scheme" content="light">`, kein `data-theme` und kein `prefers-color-scheme` im Code (grep über `src/app/` und `index.html` ohne Treffer). Alle Farben laufen über CSS-Variablen in `:root` (`src/app/styles.css` Zeilen 2–28: `--paper`, `--surface`, `--ink`, `--ink-soft`, `--line`, `--signal`/`--signal-soft`, `--pass`/`--pass-soft`, `--caution`/`--caution-line`/`--caution-soft`, `--fail`/`--fail-soft`) plus hartkodierte Hex-Werte an wenigen Stellen (`#0e5a30` XP-Texte, `#454c55` Hinweise, `#7a5300` Amber-Texte, Avatar-/Routenfarben, `#fff` auf Farbfills).
- B2 `--signal` dient doppelt: als Textfarbe (Links u. a. `styles.css:56`) und als Fill mit weißem Text (`.btn-primary` :285, Badge-Toast, `.keypoints li::before`, `.status-versucht`-Span, Sequenz-Nummern). Ein helleres Signal-Blau für Lesbarkeit auf Dunkel macht Weiß darauf unlesbar — Fills brauchen im Dunkelmodus eine eigene dunklere Stufe. Ebenso `.hop-bestanden .hop-dot` (weiß auf `--pass`).
- B3 Persistenz läuft geräteweit in `localStorage` (Paketwahl `study-buddy:paket` in `src/app/state.tsx:67`, TTS-Tempo in `src/app/tts.ts`, Backup-Zeitstempel in `src/app/backup.ts`) — ein Theme-Schlüssel nach demselben Muster, bewusst nicht im Paket-Fortschritt (IndexedDB/`progress.json`), weil das Design nicht zum Lernstand des Pakets gehört.
- B4 Verifikation wie in den Schwester-Goals: `npm run verify` (Content-Check `G-STUDY01`, Typecheck, Vitest inkl. CSS-Token-Test `tests/unit/motion-tokens.test.ts`, Build, Playwright desktop+mobil mit axe über `tests/e2e/a11y.ts`). E2E-Kontexte lassen sich per `colorScheme` und `reducedMotion` steuern (Muster `tests/e2e/motion.spec.ts`, `gamify.spec.ts`). Nach der Landung liefert `./sync-board.sh` den Build aufs Board.
- B5 Keine offenen Repo-Goals außer `study-buddy-gamification` (86 %, wartet nur auf die Eigner-Abnahme des Spiele-Gefühls — inhaltlich orthogonal zum Theme), keine Locks auf dem Repo.

## Entscheidungen
- D1 (Eigner-Auftrag) Dunkelmodus als App-Feature: Modus `Automatisch` (System folgt,/live bei Systemwechsel), `Hell`, `Dunkel`. Standard ohne gespeicherte Wahl: `Automatisch`. Umschalter direkt in der Sidebar (zeigt Zustand, schaltet Hell↔Dunkel als explizite Wahl) und vollständige Auswahl in den Einstellungen.
- D2 Gespeichert wird nur der Modus (`localStorage`-Schlüssel `study-buddy:theme`) geräte-/browserweit — nicht je Paket, nicht im Fortschritts-Export. Ein Inline-Script in `index.html` setzt `html[data-theme]` vor dem ersten Rendern (kein Aufblitzen in der falschen Farbe); `<meta name="color-scheme">` wird `light dark`, im Dunkelmodus zusätzlich `color-scheme: dark` für native Widgets (Datumseingaben, Scrollbalken).
- D3 Dunkel-Palette als zweiter Satz derselben Tokens: tiefes Blaugrau als Papier, aufgehellte Tinte, Signal/Pass/Caution/Fail als lesbare Stufen auf Dunkel; Weiß-auf-Fill-Stellen (Primär-Buttons, Toast, Status-Chips, Hop-Punkte) bekommen dunkle Fill-Stufen bzw. dunklen Text auf hellem Fill. Generierte Inhalte (Mermaid-Diagramme, Bilder, Hefte) behalten ihre eigenen Farben.
- D4 Bewegung bleibt unangetastet: Theme-Wechsel ohne neue Animationen (sofortiges Umschalten), Motion-Tokens und Reduced-Motion-Verhalten gelten in beiden Themes gleich.
- D5 `health_goals: [G-STUDY01]` wie bei den Schwester-Goals (Screenshots nur unter `.artifacts/`, Content-Check als Dauerprüfung).

## Erfolgskriterien
1. Theme-Logik ist getestet — Nachweis: `npx vitest run tests/unit/theme.test.ts` grün: `Automatisch` folgt dem System (hell/dunkel), explizite Wahl gewinnt gegen das System, ungültige Werte fallen auf `Automatisch`, Default ohne Speicher ist `Automatisch`.
2. Umschalten, System-Folge und Persistenz funktionieren — Nachweis: Playwright `tests/e2e/darkmode.spec.ts` (desktop + mobil) grün: dunkles System ohne Speicher startet dunkel; Sidebar-Umschalter stellt hell und bleibt nach Reload trotz dunklem System hell; Einstellungen-Select auf Dunkel bleibt nach Reload dunkel; Modus `Automatisch` folgt einem `emulateMedia`-Wechsel live.
3. Dunkel ist lesbar und zugänglich — Nachweis: axe in `darkmode.spec.ts` ohne `serious`/`critical` im Dunkelmodus auf Übersicht, Kapitel, Quiz, Übungen und Einstellungen; Screenshots Dunkel (Übersicht, Quiz) bei 1440 px und 390 px unter `.artifacts/study-buddy-darkmode/`.
4. Nichts anderes bricht — Nachweis: `npm run verify` Exit 0 mit allen Specs (heller Standard, Motion, Gamification, Visuals) in beiden Viewports.
5. Geliefert — Nachweis: `node scripts/check-no-content.mjs --count` → `0`, `node ~/scripts/goal-lint.mjs --repo .` still, Landung per `agent-workspace.py land` auf `origin/main`, danach `./sync-board.sh` ohne Fehler (synchronisiertes Bundle enthält Theme-Umschalter/`data-theme`, `progress*.json` bleiben).
6. Eigner-Abnahme Dunkelmodus (Geschmack, Eigner-Kriterium) — Nachweis: Screenshots aus Kriterium 3 im Chat vorgelegt, Freigabe oder Änderungswünsche werden in `PROGRESS.md` vermerkt.

## Nicht-Ziele
- Kein drittes Theme und keine Farbwahl/Branding-Einstellungen darüber hinaus.
- Keine Theme-Speicherung je Lernpaket und keine Aufnahme in Fortschritts-Exporte oder `progress.json`.
- Keine Umfärbung generierter Diagramme, Bilder oder Heft-Inhalte; keine Motion-Änderungen.
- Kein Deploy außer `sync-board.sh` nach der Landung auf `main`.

## Abhängigkeiten
- Keine. Das offene Eigner-Kriterium des Goals `study-buddy-gamification` (86 %) ist unabhängig; beide Abnahmen können im selben Chat erfolgen.
