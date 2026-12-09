# Goal: study-buddy-probeklausur

health_goals: [G-STUDY01]

## Objective
Eine Probeklausur simuliert die Prüfung: Fragen und Original-Übungen aus allen Heften, gewichtet nach den Kernthemen der Klausur, mit Zeitlimit. Am Ende zeigt die Auswertung je Kernthema, wo es noch hakt, und verlinkt direkt in die betroffenen Kapitel.

## Ist-Befunde
- B1 Kernthemen stehen in `manifest.json` (`coreTopics`), jedes Kapitel trägt seine zugeordneten Kernthemen (`chapters[].coreTopics`); SRN2PS: 6 Kernthemen, 4 Kapitel ohne Kernthema.
- B2 Quizfragen (`mc` mit `correct`-Indizes, `short` mit `accepted`) werden automatisch bewertet (`src/app/grading.ts`). Original-Übungen (`exercises.json`) haben Musterlösungen, werden aber nur per Selbstbewertung gegen die Lösung abgehakt.
- B3 Routing per Hash in `src/app/App.tsx`/`router.ts`; Hauptnavigation `NAV` in `App.tsx`.
- B4 Nach Goal `study-buddy-wiederholung` existiert ein Fehlerkorb; falsch beantwortete Probeklausurfragen sollen dort ebenfalls landen.

## Entscheidungen
- D1 (Eigner) Goal gewählt, Reihenfolge 2 von 4.
- D2 Aufbau: 70 % automatisch bewertbare Quizfragen, 30 % Original-Übungen mit Selbstbewertung (voll / teilweise / nicht gelöst) nach Ablauf. Anteil je Kernthema proportional zur Zahl der zugeordneten Kapitel, Kapitel ohne Kernthema mit geringem Restanteil.
- D3 Länge wählbar: kurz (30 min), normal (60 min), lang (90 min); Zeitlimit mit sichtbarem Countdown, Abgabe jederzeit möglich, bei Ablauf automatische Abgabe.
- D4 Zufallsauswahl mit festem Seed je Versuch, damit ein Versuch reproduzierbar ist; frühere Versuche bleiben einsehbar.
- D5 Falsch beantwortete Quizfragen wandern in den Fehlerkorb (aus `study-buddy-wiederholung`).
- D6 (2026-12-10) Der Zeitablauf wird im Playwright-Test per `page.clock` vorgespult statt mit verkürzter Dauer; so braucht die App keinen Test-Schalter. Kriterium 3 bleibt inhaltlich gleich. Nur beantwortete Fragen wandern bei der Abgabe in den Fehlerkorb, unbeantwortete zählen in der Auswertung als falsch.

## Erfolgskriterien
1. Zusammenstellung korrekt — Nachweis: Vitest-Suite `exam` grün (Gewichtung je Kernthema, 70/30-Mischung, keine Dubletten, Seed reproduzierbar, Länge passt zur gewählten Dauer).
2. Bewertung und Auswertung — Nachweis: Vitest prüft Punktzahl aus Auto- und Selbstbewertung sowie Ergebnis je Kernthema.
3. Ablauf in der App — Nachweis: Playwright mit Fixture-Paket: Probeklausur starten, Fragen beantworten, Übung selbst bewerten, abgeben → Auswertung je Kernthema mit Kapitellinks; falsche Frage erscheint im Fehlerkorb; Countdown-Ablauf löst Abgabe aus (mit verkürzter Zeit im Test).
4. Zugänglich — Nachweis: axe ohne `serious`/`critical` auf Start, Durchlauf und Auswertung, Desktop und Mobil; Countdown für Screenreader nicht im Sekundentakt angesagt.
5. Ausgeliefert — Nachweis: `npm run verify` grün, Content-Check 0, gelandet auf `origin/main`; Screenshots von Start, Frage und Auswertung mit echtem Paket unter `.artifacts/` (1440/390 px).

## Nicht-Ziele
- Automatische Bewertung freier Übungsantworten.
- Nachbildung echter Klausuraufgaben oder -formate der Hochschule.

## Abhängigkeiten
- `study-buddy-wiederholung` (Fehlerkorb).
- plan_refs: [.agents/plans/study-buddy-probeklausur/tasks.md]
