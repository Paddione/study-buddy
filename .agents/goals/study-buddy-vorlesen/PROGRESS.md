# Progress: study-buddy-vorlesen

Prozent: 100 %

## Erledigt
- 2026-12-10: Kriterium 1 — Beleg: `npx vitest run tests/unit/tts.test.ts tests/unit/build-validate.test.ts tests/unit/packages.test.ts` → 19/19 grün (`parseTtsScopes`, `htmlToSpeechText`/`markdownToSpeechText`, `collectTtsSlots`, `manifest.tts` beim Ingest, Erhalt von `audio/` beim Re-Ingest, Validierung fehlender Audiodateien, `.studybuddy.zip`-Roundtrip mit `audio/`, `check-no-content.mjs` lehnt Audiodateien außerhalb `tests/fixtures/` ab); `npm run validate -- --package rbwps` (`Audio: 1`) und `--package srn2ps` beide `GÜLTIG`.
- 2026-12-10: Kriterium 2 — Beleg: `npx playwright test tests/e2e/tts.spec.ts` → 2/2 grün (desktop + mobile): `ReadAloud` über Prosa in Kapitel-Erklärung, Studientext, Übungs-Ausgangssituation und Hilfe; Audio-Priorität (`data-tts-source="audio"` mit `exp-DEMO01-K1-summary.ogg`) und Web-Speech-API-Fallback (`data-tts-source="browser"`, `de-DE`, Tempo `1,25×`, Pause/Weiter/Stopp); automatischer Stopp des vorherigen Players beim Umschalten; axe ohne `serious`/`critical`-Verstöße.
- 2026-12-10: Kriterium 3 — Beleg: `npm run tts -- --package rbwps --chapter BWI01-K2 --section 2.4 --voice mann-ruhig --device cuda:0 --model 1.7b` auf GPU 0 (RTX 3060 Ti) erfolgreich: Referenzstimme `mann-ruhig` per `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` erzeugt (`/home/patrick/unsloth-boxes/voice-tts/voices/mann-ruhig/ref.wav`, `12,7 s`, `24 kHz`), volle BWL-Seite `2.4 Betrieb, Unternehmung, Firma` (`3.222` Zeichen, 12 Chunks) per `Qwen/Qwen3-TTS-12Hz-1.7B-Base` als `/mnt/f/study-buddy-content/_built/rbwps/audio/text-BWI01-K2-TIT18.ogg` (`212,6 s`, `918,4 KiB`, `827,7 s` Renderzeit) gerendert; Chromium-Wiedergabetest (`HTTP 206`, `audio/ogg`, `duration=212.6s`, `is-active`) grün; Screenshots unter `.artifacts/study-buddy-vorlesen/rbwps-bwi01-k2-2-4-audio-{1440,390}.png` und `rbwps-bwi01-k2-erklaerung-browser-1440.png` visuell geprüft.
- 2026-12-10: Kriterium 4 — Beleg: `.agents/skills/study-package/SKILL.md` dokumentiert `--tts` beim Ingest und `npm run tts`; `npm run verify` komplett grün (`check:content` ok, `tsc -b`, 89/89 Vitest, `vite build`, 32/32 Playwright); `node scripts/check-no-content.mjs --count` → `0`; `node ~/scripts/goal-lint.mjs` still (grün); Landing per `python3 ~/scripts/agent-workspace.py land`.

## Nächste Schritte
- Keine.

## Offene Punkte
- Keine.
