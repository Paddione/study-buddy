# Goal: study-buddy-motion

health_goals: [G-STUDY01]
plan_refs: [.agents/plans/study-buddy-motion/tasks.md]

## Objective
study-buddy reagiert spürbar auf das, was die lernende Person tut: Merkkarten drehen sich, Quizantworten bekommen eine sichtbare Rückmeldung, ein bestandenes Kapitel wird dezent gefeiert, Fortschrittszahlen und die Lernroute füllen sich animiert. Der Ton ist ruhig-lebendig: kurze, weiche Bewegungen ohne Ton, die beim Lesen nicht ablenken. Wer reduzierte Bewegung eingestellt hat, bekommt dieselben Zustände ohne Animation.

## Ist-Befunde
- B1 Bewegung gibt es nur an einer Stelle: einmaliger `ping` auf der aktuellen Station der Lernroute (`src/app/styles.css` Zeile ~496, `@keyframes ping`). Kapitelmerkkarten (`src/app/views/ChapterView.tsx:139`) und Wiederholungskarten (`src/app/views/ReviewView.tsx:54`) wechseln per Klasse `flipped` den Text ohne Drehung (`.flashcard.flipped`, `styles.css:1089`).
- B2 Das Kapitelquiz (`src/app/views/QuizView.tsx`, Ergebnisüberschrift `Kapitel bestanden`/`Noch nicht bestanden` in Zeile 60) und die Einzelfrage (`src/app/components/QuizQuestion.tsx`) zeigen richtig/falsch nur als statischen Text- und Farbwechsel.
- B3 Ein globaler `@media (prefers-reduced-motion: reduce)`-Block (`styles.css` ~2150) setzt `animation`/`transition` auf `none !important`. Es gibt keine Motion-Tokens (Dauer, Easing) in `:root`.
- B4 Übersicht (`src/app/views/Dashboard.tsx`) zeigt Kennzahlen „Kapitel bestanden“, „Übungen gelöst“, „Quiz-Bestwert“ als statische Zahlen; die Lernroute ist `src/app/components/RouteTrace.tsx`.
- B5 Verifikation: `npm run verify` (Content-Check, `tsc -b`, Vitest, Build, Playwright desktop + mobile mit axe über `tests/e2e/a11y.ts`). Bestehende Screenshot-Skripte liegen unter `.artifacts/shots-*.mjs` (gitignored).

## Entscheidungen
- D1 (Eigner) Ton „ruhig-lebendig“: Animationsdauern 150–400 ms, weiche Easings, dezente Feier nur bei Meilensteinen (Kapitel bestanden, Probeklausur abgegeben), keine Töne, kein Konfetti-Regen über den ganzen Bildschirm.
- D2 (Eigner) Abnahme: Agent belegt Technik per Tests, Screenshots und kurzer Bildschirmaufnahme; das Geschmacksurteil des Eigners ist ein eigenes, als Eigner-Abnahme markiertes Kriterium.
- D3 Motion-Tokens (`--motion-fast`, `--motion-base`, `--motion-slow`, `--ease-out`, `--ease-spring`) in `:root`; alle neuen Animationen nutzen nur `transform` und `opacity`, damit kein Layout springt. Ein Vitest-Test liest `styles.css` und erzwingt beides.
- D4 Reduzierte Bewegung bleibt über den bestehenden globalen Block abgedeckt; Zustände (gedreht, richtig/falsch, gefeiert) müssen ohne Animation genauso sichtbar und per `aria-live` angesagt sein.
- D5 Keine neue Animationsbibliothek: CSS plus Web Animations API reichen und halten das Bundle klein.
- D6 `health_goals: [G-STUDY01]`, weil Screenshots und Clip mit echtem Paketinhalt entstehen und nur unter `.artifacts/` (gitignored) liegen dürfen; der Content-Check bleibt die dauerhafte Prüfung.

## Erfolgskriterien
1. Motion-Tokens und Bewegungsregeln sind zentral und erzwungen — Nachweis: `npx vitest run tests/unit/motion-tokens.test.ts` grün; der Test prüft, dass jede `transition`/`animation` in `src/app/styles.css` eine Dauer aus den Tokens (150–400 ms, Ausnahme nur die Feier ≤ 900 ms) nutzt und nur `transform`/`opacity` animiert.
2. Merkkarten in Kapitel und Wiederholung drehen sich in 3D, Quizantworten bekommen eine animierte Richtig-/Falsch-Rückmeldung, ein bestandenes Kapitelquiz zeigt eine dezente Feier, Kennzahlen der Übersicht zählen hoch, bestandene Stationen der Lernroute füllen sich animiert — Nachweis: Playwright `tests/e2e/motion.spec.ts` (desktop + mobile) grün; prüft je Element den Zustand und per `element.getAnimations()` bzw. berechnetem Stil, dass eine Animation läuft.
3. Reduzierte Bewegung — Nachweis: derselbe Spec-Lauf mit `reducedMotion: 'reduce'` grün: keine laufenden Animationen (`document.getAnimations().length === 0` nach jeder Interaktion), alle Zustände sichtbar und Rückmeldungen per `aria-live` vorhanden.
4. Zugänglichkeit bleibt sauber — Nachweis: axe im Playwright-Lauf ohne `serious`/`critical` auf Übersicht, Kapitel, Quiz, Wiederholung und Probeklausur.
5. Belege mit echtem Paket — Nachweis: Screenshots von Übersicht, Kapitel (Karte gedreht), Quiz (Rückmeldung) und Quiz-Ergebnis (Feier) bei 1440 px und 390 px sowie ein Playwright-Video (`.webm`, ≤ 30 s) mit Kartenflip, Quizrückmeldung und Feier unter `.artifacts/study-buddy-motion/`.
6. Nichts Geschütztes im Repo, gelandet — Nachweis: `npm run verify` grün, `node scripts/check-no-content.mjs --count` → `0`, Commit auf `origin/main` per `python3 ~/scripts/agent-workspace.py land`.
7. Eigner-Abnahme: Der Eigner sieht Screenshots und Video und bestätigt den Ton oder nennt Änderungen — Nachweis: Eigner-Aussage mit Datum in `PROGRESS.md`.

## Nicht-Ziele
- Neue interaktive Kapitel-Visuals (eigenes Goal `study-buddy-interaktive-visuals`).
- Lernserie, Tagesziel, Abzeichen, Lern-Begleiter-Figur.
- Töne, Haptik, Theme-Wechsel (Dunkelmodus).
- Behebung der Planwarnung „Zeitbudget reicht nicht“.

## Abhängigkeiten
- Laufwerk F: unter `/mnt/f` eingehängt (nur für Screenshots und Video mit echtem Paket).
