---
goal: study-buddy-vorlesen
health_goals: [G-STUDY01]
branch: feature/study-buddy-vorlesen
---

# Plan: study-buddy-vorlesen

Vorlese-Button (Qwen3-TTS-Audio oder Browser-TTS-Fallback) über jedem längeren Prosatext in Erklärung, Studientext, Übungen und Hilfe, wählbare Vertonung beim Ingest und getesteter GPU-Render-Job mit ruhiger männlicher Stimme für eine volle BWL-Seite (Goal `.agents/goals/study-buddy-vorlesen/GOAL.md`).

## File Structure

| Datei | Änderung |
|---|---|
| `src/schema/package.ts` | Optionale `TtsConfigSchema` (`scopes`, `chapters`, `voice`) und `AudioMapSchema` (`audio?: Record<string, string>`) im `ManifestSchema` (rückwärtskompatibel) |
| `src/ingest/tts.ts` (neu) | Prosa-Extraktion & Slot-Key-Berechnung (`exp:<ch>:summary`, `exp:<ch>:s<i>`, `text:<ch>:<sectionId>`, `ex:<id>:context`, `ex:<id>:question`, `ex:<id>:solution`), Schwellwert `MIN_TTS_CHARS = 200`, Scope-Parser (`none|explanation|studytext|exercises|all`) |
| `src/ingest/build.ts`, `src/cli/ingest.ts` | CLI-Flags `--tts`, `--tts-chapters`, `--tts-voice`; `manifest.tts` speichern; bestehenden `audio/`-Ordner und vorhandene `audio`-Einträge beim Re-Ingest erhalten |
| `src/ingest/validate.ts`, `src/server/packages.ts`, `vite.config.ts` | `audio/`-Dateien validieren, in `.studybuddy.zip` erlauben, MIME-Typen `.ogg`/`.opus`/`.mp3`/`.wav` ausliefern |
| `scripts/check-no-content.mjs` | Audiodateien (`.ogg`, `.opus`, `.mp3`, `.wav`, `.m4a`) und `audio/` außerhalb `tests/fixtures/` sperren (`G-STUDY01`) |
| `scripts/render-tts.py` (neu), `src/cli/tts.ts` (neu), `package.json` | Qwen3-TTS GPU-Renderer (VoiceDesign → Referenzstimme `mann-ruhig` + 1.7B-Base Clone, satzweise Chunking, OGG/Opus-Export) + CLI `npm run tts` |
| `src/app/tts.ts` (neu), `src/app/components/ReadAloud.tsx` (neu) | Einzel-Playback-Koordinator (Audio-First + Web-Speech-API-Fallback `de-DE`, Play/Pause/Stop, Tempo `0.8x`–`1.5x`, Quellen-Badge) |
| `src/app/views/ChapterView.tsx`, `src/app/components/ExerciseCard.tsx`, `src/app/views/HelpView.tsx`, `src/app/styles.css` | `ReadAloud` über allen längeren Prosatexten einbinden und ruhig-kompakt stylen |
| `tests/fixtures/...`, `tests/unit/tts.test.ts` (neu), `tests/e2e/tts.spec.ts` (neu) | Synthetische OGG-Fixture + Unit- & E2E-Tests (desktop + mobile, Audio + Browser-TTS-Fallback + axe) |
| `.agents/skills/study-package/SKILL.md` | `--tts`-Optionen und `npm run tts` dokumentieren |

## Tasks

1. Schema, `src/ingest/tts.ts`, Ingest-Flags, Validator, Vite-MIME, ZIP-Support und `check-no-content.mjs` umsetzen; Unit-Tests (`tests/unit/tts.test.ts`, `build-validate.test.ts`, `packages.test.ts`) grün.
2. `scripts/render-tts.py` und `src/cli/tts.ts` (`npm run tts`) für Qwen3-TTS GPU-Rendering (VoiceDesign `mann-ruhig` + Base-Clone, OGG/Opus) umsetzen.
3. `src/app/tts.ts`, `src/app/components/ReadAloud.tsx` und Stil bauen; in `ChapterView.tsx`, `ExerciseCard.tsx` und `HelpView.tsx` einbinden.
4. Synthetisches Audio-Fixture + Playwright-E2E (`tests/e2e/tts.spec.ts`, desktop + mobile, Audio + Fallback + axe) schreiben und grün laufen lassen.
5. `.agents/skills/study-package/SKILL.md` aktualisieren.
6. GPU-Testlauf auf einer vollen BWL-Textseite (`rbwps`, `BWI01-K2`) mit `mann-ruhig` auf `cuda:0` ausführen, Audio-Dauer/-Größe messen und Wiedergabe im Browser (Playwright + Screenshot unter `.artifacts/study-buddy-vorlesen/`) verifizieren.
7. `npm run verify` komplett grün, `node scripts/check-no-content.mjs --count` → `0`, `PROGRESS.md` auf `100 %`, `node ~/scripts/goal-lint.mjs` grün, per `python3 ~/scripts/agent-workspace.py land` auf `main` landen.
