# Goal: study-buddy-interaktive-visuals

health_probe: {"id":"G-STUDY02","title":"SRN2PS-Kapitel ohne interaktives Visual","cmd":"cd ~/study-buddy && npm run --silent validate -- --package srn2ps --count-missing-interactive","target":0}
plan_refs: [.agents/plans/study-buddy-interaktive-visuals/tasks.md]

## Objective
Der Stoff selbst wird lebendig: Jedes der 18 SRN2PS-Kapitel bekommt mindestens eine interaktive Grafik, die die lernende Person selbst bedient. Abläufe (z. B. ein Paket durch eine Firewall, der TLS-Handshake, IKEv2) laufen Schritt für Schritt mit Vor, Zurück und Abspielen; Aufbauten (z. B. Schichten, DMZ-Zonen, 802.1X-Rollen) lassen sich per Klick aufdecken. Künftige Pakete können dieselben Typen nutzen, und der Skill beschreibt, wie der Agent sie erzeugt.

## Ist-Befunde
- B1 `VisualSchema` in `src/schema/package.ts` kennt nur `mermaid` und `table`; `GeneratedChapterSchema.visuals` verlangt mindestens eins. Die App rendert sie statisch (`src/app/components/Mermaid.tsx`, Tabellen in `src/app/views/ChapterView.tsx`), das `i`-te Visual steht unter `explanation[i]` (`.agents/skills/study-package/SKILL.md` Zeile 121).
- B2 Gebaute Pakete unter `/mnt/f/study-buddy-content/_built/`: `srn2ps` mit 18 Dateien `generated/SRN03-K1.json` … `SRN14-K5.json` und `rbwps` mit 27 generierten Kapiteln (`_built/index.json`).
- B3 `src/cli/validate.ts` kennt `--count` (Zahl der Fehler) und meldet Abdeckung `generiert: n/m` über `src/ingest/validate.ts` (`validatePackage`, `formatReport`); Abschnittsverweise der Quizfragen werden gegen die Kapitelabschnitte geprüft (Zeile ~117).
- B4 Generierungsablauf je Kapitel: `npm run digest -- --package <id> --chapter <kapitel-id>` liefert den Kapitel-Klartext, der Agent schreibt das JSON nach Skill `study-package`. Beispiel-Ausgabe: `tests/fixtures/generated/DEMO01-K1.json`.
- B5 Der globale `prefers-reduced-motion`-Block in `src/app/styles.css` schaltet Animationen ab; Motion-Tokens liefert das Goal `study-buddy-motion`.

## Entscheidungen
- D1 (Eigner) Inhalte für alle 18 SRN2PS-Kapitel, nicht nur für Kernthemen-Kapitel.
- D2 (Eigner) Ton „ruhig-lebendig“ wie im Goal `study-buddy-motion`; Abnahme mit Screenshots, Video und gesondertem Eigner-Urteil.
- D3 Zwei neue Visual-Typen, rückwärtskompatibel ergänzt: `sequence` (Akteure plus nummerierte Schritte mit Nachricht, Richtung und Erklärung; Bedienung Vor, Zurück, Abspielen/Pause, Pfeiltasten, Fortschrittspunkte) und `reveal` (benannte Bereiche eines Aufbaus mit Kurztext, aufdeckbar per Klick, Enter oder Leertaste, „Alle aufdecken“). Jedes interaktive Visual trägt einen `sectionRef`, den der Validator wie bei Quizfragen gegen die Kapitelabschnitte prüft. Grund: Diese zwei Formen decken die Abläufe und Aufbauten in SRN2PS ab, ohne freie Grafik-Generierung, die sich schlecht validieren lässt.
- D4 Gerendert als eigenes SVG/HTML mit React, nicht als Mermaid, damit Schritte einzeln animiert und per Tastatur bedienbar sind.
- D5 Der Validator meldet fehlende interaktive Visuals als Warnung, damit `rbwps` und ältere Pakete gültig bleiben; `--count-missing-interactive` gibt nur die Zahl der Kapitel ohne interaktives Visual aus. Diese Zahl ist die neue Dauerprüfung `G-STUDY02` für SRN2PS (Gefahr: Neu-Ingest oder Neugenerierung verliert die Visuals).
- D6 Inhalte entstehen beim Import durch den Agenten aus dem Kapitel-Digest und bleiben wie alle Paketdaten auf F:; ins Repo kommen nur Schema, Renderer, Validator, Skill und ein selbst geschriebenes Fixture.

## Erfolgskriterien
1. Schema kennt `sequence` und `reveal` und bleibt rückwärtskompatibel — Nachweis: Vitest-Suite für `VisualSchema` grün (gültige und ungültige Beispiele, `sectionRef` Pflicht); `npm run validate -- --package rbwps` bleibt ohne Fehler.
2. Renderer sind bedienbar und zugänglich — Nachweis: Playwright `tests/e2e/visuals.spec.ts` (desktop + mobile) auf dem Fixture-Paket grün: Sequenz per Klick und Pfeiltasten durchschalten, Abspielen läuft bis zum letzten Schritt, Aufdecken per Klick und Tastatur, „Alle aufdecken“; mit `reducedMotion: 'reduce'` sind alle Zustände ohne laufende Animation erreichbar; axe ohne `serious`/`critical`.
3. Validator und Skill — Nachweis: Unit-Test für `--count-missing-interactive` und die `sectionRef`-Prüfung grün; `.agents/skills/study-package/SKILL.md` beschreibt beide Typen mit Regeln und Beispiel, `tests/fixtures/generated/DEMO01-K1.json` enthält je ein Beispiel.
4. Alle 18 SRN2PS-Kapitel haben mindestens ein interaktives Visual zum Kapitelstoff — Nachweis: `npm run validate -- --package srn2ps` ohne Fehler und `npm run --silent validate -- --package srn2ps --count-missing-interactive` → `0`.
5. Belege mit echtem Paket — Nachweis: Screenshots von drei Kapiteln (je eins aus SRN03, SRN05, SRN14) mit Sequenz in einem mittleren Schritt und aufgedecktem Reveal bei 1440 px und 390 px sowie ein Playwright-Video (`.webm`, ≤ 30 s) mit Sequenz-Abspielen und Aufdecken unter `.artifacts/study-buddy-interaktive-visuals/`.
6. Nichts Geschütztes im Repo, gelandet — Nachweis: `npm run verify` grün, `node scripts/check-no-content.mjs --count` → `0`, Commit auf `origin/main` per `python3 ~/scripts/agent-workspace.py land`.
7. Eigner-Abnahme: Der Eigner sieht Screenshots und Video und bestätigt Verständlichkeit und Ton oder nennt Änderungen — Nachweis: Eigner-Aussage mit Datum in `PROGRESS.md`.

## Nicht-Ziele
- Interaktive Visuals für `rbwps` oder andere Pakete (Folge-Goal).
- Freie Grafik- oder Bild-Generierung, LLM-Aufrufe zur Laufzeit.
- Änderungen an Mikro-Interaktionen außerhalb der Visuals (Goal `study-buddy-motion`).

## Abhängigkeiten
- Goal `study-buddy-motion` (Motion-Tokens und Bewegungsregeln) zuerst gelandet.
- Laufwerk F: unter `/mnt/f` eingehängt (Generierung, Validierung, Screenshots).
