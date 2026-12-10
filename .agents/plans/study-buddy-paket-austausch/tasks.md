---
health_goals: [G-STUDY01]
branch: feature/study-buddy-paket-austausch
---

# Plan: study-buddy-paket-austausch

Repo klonfertig für Dritte: ganze Lernpakete als eine Datei exportieren und importieren, Start ohne WSL und
ohne Laufwerk F:, eigene Hefte nach Anleitung verarbeiten. Kein eigenes Goal (Feature ohne Dauerziel; die
Paketdaten bleiben außerhalb des Repos, `G-STUDY01` sichert das).

## Entscheidungen

- D1 Austauschformat `<paket-id>.studybuddy.zip`: Marker `study-buddy-package.json` (Format, Version, ID, Titel)
  plus Paketordner. Fortschritt (`progress*.json`) nie enthalten.
- D2 ZIP selbst geschrieben auf `node:zlib` (Deflate, `crc32`), keine neue Abhängigkeit; Unix als
  Ersteller-System, damit Entpacker UTF-8-Namen korrekt lesen.
- D3 Import: Zwischenordner, Whitelist (`manifest.json`, `exercises.json`, `chapters/`, `generated/`, `img/`),
  `validatePackage` Stadium `full`, erst dann Übernahme; vorhandenes Paket nur mit `replace`, Fortschritt
  wird kopiert. Limits 512 MB Archiv, 1 GB entpackt, 20 000 Einträge. Endpunkte nur von Loopback.
- D4 Datenwurzel: `STUDY_BUDDY_DATA`, sonst F: (falls vorhanden), sonst `_built/` im Repo-Ordner; der Server
  legt eine leere `index.json` an, damit die App auf einem frischen Klon den Import anbietet.
- D5 Windows ohne WSL: `start-windows.cmd` im Repo-Root (prüft Node, `npm install` beim ersten Start, Vite,
  Browser). `*.zip` per `.gitignore` und `check-no-content` gesperrt.

## File Structure

| Datei | Änderung |
|---|---|
| `src/server/zip.ts`, `src/server/packages.ts`, `src/server/data-root.ts` (neu) | ZIP, Export/Import, Middleware, Datenwurzel |
| `src/ingest/package-index.ts` (neu), `src/ingest/build.ts` | Paketliste und `index.json` ausgelagert |
| `src/cli/package.ts` (neu), `package.json` | `npm run package -- list/export/import`, `engines` |
| `vite.config.ts` | Middleware, Datenwurzel |
| `src/app/packages-api.ts`, `src/app/components/PackageTransfer.tsx` (neu) | Client und Oberfläche |
| `src/app/views/SettingsView.tsx`, `src/app/App.tsx`, `src/app/views/HelpView.tsx`, `src/app/views/Dashboard.tsx`, `src/app/styles.css` | Einstellungen „Lernpakete“, Import auf dem Startbildschirm, Hilfe |
| `start-windows.cmd` (neu), `README.md`, `AGENTS.md`, `.agents/skills/study-package/SKILL.md`, `.gitignore`, `scripts/check-no-content.mjs` | Klon-Start, Doku, Sperren |
| `tests/unit/zip.test.ts`, `tests/unit/packages.test.ts`, `tests/e2e/packages.spec.ts` (neu), `tests/e2e/help.spec.ts` | Tests |

## Tasks

1. ZIP, Paketmodul, CLI; `npx vitest run tests/unit/zip.test.ts tests/unit/packages.test.ts` grün.
2. Oberfläche; `npx playwright test tests/e2e/packages.spec.ts tests/e2e/help.spec.ts` grün.
3. Rücklauf mit echtem Paket (Kopie): Export → Import in leere Datenwurzel, `diff -r` ohne Fortschritt identisch.
4. Verify: `npm run verify` Exit 0, `node scripts/check-no-content.mjs --count` → `0`, Landen.
5. Nach dem Landen: frischer Klon von GitHub auf dem Windows-Host, `start-windows.cmd`, Paket-Import; die zwei
   vorhandenen Pakete nach `F:\study-buddy-content\_export\` exportieren.
