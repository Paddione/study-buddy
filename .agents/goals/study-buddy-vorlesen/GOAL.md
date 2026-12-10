# Goal: study-buddy-vorlesen

health_goals: [G-STUDY01]
plan_refs: [.agents/plans/study-buddy-vorlesen/tasks.md]

## Objective
Längere Prosatexte in `study-buddy` lassen sich direkt im Browser anhören: Über jedem längeren Textblock in Kapitel-Erklärung, Studientext, Übungen und Hilfe erscheint ein kompakter Vorlese-Player. Liegt zum Abschnitt eine lokal vorgerenderte Qwen3-TTS-Audiodatei im Lernpaket vor, spielt der Player diese offline ab; andernfalls nutzt er automatisch die eingebaute Browser-Sprachausgabe (Web Speech API). Beim Ingest legt der Eigner fest, ob und welche Teile des Studienhefts vertont werden sollen; ein separater GPU-Render-Befehl erzeugt die komprimierten Audiodateien mit einer angenehmen, ruhigen männlichen Stimme und wird an einer vollen BWL-Seite nachgewiesen.

## Ist-Befunde
- B1 In `~/study-buddy` sind alle 8 bisherigen Goals auf `100 %`; es gibt keine Überschneidung.
- B2 Lange Prosatexte rendern in `src/app/views/ChapterView.tsx` (`Explanation`: `summary` + `explanation[]`, `studytext`: Blöcke je Überschrift `heading`), `src/app/components/ExerciseCard.tsx` (`contextHtml`, `questionHtml`, `solutionHtml`) sowie `src/app/views/HelpView.tsx` (Hilfe-Abschnitte).
- B3 `src/schema/package.ts`, `src/ingest/build.ts`, `src/cli/ingest.ts`, `src/ingest/validate.ts`, `vite.config.ts` (`dataMiddleware`) und `src/server/packages.ts` (`TOP_DIRS`) kennen noch keine TTS-Konfiguration und keinen `audio/`-Ordner im Lernpaket.
- B4 `scripts/check-no-content.mjs` (`G-STUDY01`) blockiert PDFs, Rasterbilder und Paket-JSONs im öffentlichen Repo, prüft aber noch keine Audiodateien (`.ogg`, `.opus`, `.mp3`, `.wav`, `.m4a`) und keinen `audio/`-Ordner.
- B5 Lokal vorhanden: `~/unsloth-boxes/voice-tts/.venv` mit `torch 2.11.0+cu128`, `qwen_tts`, `soundfile` (OGG/Opus & MP3 nativ); Hugging-Face-Cache enthält `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign`, `Qwen/Qwen3-TTS-12Hz-1.7B-Base` und `Qwen/Qwen3-TTS-12Hz-0.6B-Base`; GPU 0 (RTX 3060 Ti) hat ~8 GiB freies VRAM. Bisher existiert nur die weibliche Referenzstimme `frau-warm`.

## Entscheidungen
- D1 (Eigner) Prosa-Umfang: Alle längeren Prosatexte erhalten den Vorlese-Button — Kapitel-Erklärung (`summary` und `explanation[]`-Abschnitte), Studientext (je Abschnitt ab Schwellwert), Übungen (längere Ausgangssituationen `contextHtml` sowie Aufgaben-/Lösungstexte ab Schwellwert) und Hilfe-Abschnitte.
- D2 (Eigner) Ingest-Auswahl & Render-Workflow: Beim Ingest wird die Vertonungswahl per Flag (`--tts none|explanation|studytext|exercises|all` bzw. kommaseparierte Kombinationen, optional `--tts-chapters <ids>` und `--tts-voice <name>`) im Manifest (`manifest.tts`) gespeichert; die eigentliche GPU-Vertonung läuft getrennt über `npm run tts -- --package <id>` (inkl. Kapitel-/Abschnittsfilter). So bleibt Text-Ingest schnell und geräteunabhängig, und die Pakete bleiben vollständig offline-fähig.
- D3 (Eigner) Wiedergabe-Steuerung & Audioformat: Kompakter Player-Button über jedem Prosa-Block mit Play/Pause, Stop, Tempo (`0,8×`, `1,0×`, `1,25×`, `1,5×`) und Quellen-Anzeige (`Audio` vs. `Browser-Stimme`). Vorgerenderte Dateien liegen komprimiert als `audio/<slot>.ogg` (OGG/Opus, nativ über `soundfile`, Open-Source-Codec für alle Browser inkl. Chromium/Playwright) im Lernpaket; ohne passende Datei greift automatisch die Web Speech API (`de-DE`).
- D4 (Eigner) Stimme & GPU-Testlauf: Angenehme, ruhige männliche deutsche Stimme (`mann-ruhig`), einmalig per `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` als Referenz-Audio erstellt und für konsistente Chunk-Synthese per `Qwen/Qwen3-TTS-12Hz-1.7B-Base` auf `cuda:0` (RTX 3060 Ti) genutzt. Nachweis an einer vollen Textseite aus BWL (`rbwps`, Kapitel `BWI01-K2`).
- D5 `health_goals: [G-STUDY01]`: Vorgerendertes Audio enthält urheberrechtlich geschützten Lernstoff und darf wie Bilder nie ins öffentliche Repo. `scripts/check-no-content.mjs` wird um Audio-Endungen und `audio/` außerhalb `tests/fixtures/` erweitert.
- D6 Schwellwert für „längerer Prosatext“: 200 Zeichen Klartext (etwa 2–3 Sätze), damit kurze Einzeiler-Übungen oder Überschriften nicht mit Buttons überladen werden, während Zusammenfassungen, Erklärabschnitte, Studientext-Abschnitte, längere Ausgangssituationen/Aufgaben und Hilfe-Abschnitte den Player erhalten.

## Erfolgskriterien
1. Schema, Ingest-Auswahl, Validator, ZIP-Austausch und Content-Check unterstützen TTS — Nachweis: `npx vitest run tests/unit/tts.test.ts tests/unit/build-validate.test.ts tests/unit/packages.test.ts` grün (inkl. Rückwärtskompatibilität ohne `tts`-Feld, `manifest.tts` beim Ingest, Validierung fehlender/kaputter `audio/`-Referenzen, `.studybuddy.zip` Export/Import mit `audio/`, und `check-no-content.mjs` lehnt Audiodateien außerhalb `tests/fixtures/` ab); `npm run validate -- --package rbwps` und `--package srn2ps` bleiben `GÜLTIG`.
2. Kompakter Vorlese-Player mit Audio-Priorität und Browser-TTS-Fallback funktioniert in allen Prosa-Bereichen — Nachweis: `npx playwright test tests/e2e/tts.spec.ts` (desktop + mobile) grün: Button erscheint über Prosa in Kapitel-Erklärung, Studientext, Übungen und Hilfe; bei vorhandener Fixture-Audiodatei (`audio/*.ogg`) nutzt der Player HTMLAudioElement (`Audio`, Play/Pause/Stop/Tempo); ohne Audiodatei nutzt er `window.speechSynthesis` (`Browser-Stimme`, Play/Pause/Stop/Tempo); beim Start eines zweiten Players stoppt der erste; axe meldet keine `serious`/`critical`-Verstöße.
3. GPU-Render-Pipeline (`scripts/render-tts.py` + `npm run tts`) erzeugt ruhige männliche Stimme und besteht den Praxistest für eine volle BWL-Seite — Nachweis: `npm run tts -- --package rbwps --chapter BWI01-K2 --section 2.1 --voice mann-ruhig` (bzw. volle Seite aus `BWI01-K2` ≥ 250 Wörter) läuft auf `cuda:0` (RTX 3060 Ti) ohne Fehler durch, erzeugt eine abspielbare `.ogg`-Datei (`duration > 30 s`, komprimiert < 2 MiB) plus Referenzstimme `mann-ruhig`, und Playwright verifiziert im echten `rbwps`-Paket, dass der Button für diesen Abschnitt `Audio` lädt und abspielt (Screenshot unter `.artifacts/study-buddy-vorlesen/`).
4. Skill-Dokumentation & Repo-Qualität — Nachweis: `.agents/skills/study-package/SKILL.md` dokumentiert `--tts` beim Ingest und `npm run tts`; `npm run verify` komplett grün; `node scripts/check-no-content.mjs --count` → `0`; Commit per `python3 ~/scripts/agent-workspace.py land` auf `origin/main` gelandet.

## Nicht-Ziele
- Vollständige Vertonung aller 27 BWL- und 18 SRN2PS-Kapitel in diesem Goal (nur GPU-Testlauf für eine volle BWL-Seite; Massenvertonung nach Bedarf per `npm run tts`).
- Live-Streaming oder Cloud-TTS-APIs (App bleibt 100 % offline-fähig).
- Wort-für-Wort-Synchronisation/Karaoke-Highlighting.

## Abhängigkeiten
- Lokale GPU 0 (`cuda:0`, RTX 3060 Ti) sowie `~/unsloth-boxes/voice-tts/.venv` und lokale Qwen3-TTS-Modelle im Hugging-Face-Cache.
- Laufwerk F: (`/mnt/f/study-buddy-content/_built/rbwps`) eingehängt für Validierung und BWL-GPU-Testlauf.
