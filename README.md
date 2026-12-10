# study-buddy

Lokale Lern-App für Studienhefte und Klausurvorgaben. Ein Lernpaket (Hefte als HTML oder PDF plus
`Vorgaben.txt`) wird importiert, je Kapitel um eine Erklärung, Merkkarten und eine Wissensabfrage ergänzt
und offline im Browser gelernt: Lernplan bis zum Klausurtermin, Kapitelansicht, Vorlese-Player über allen
längeren Prosatexten, Kapitelquiz (bestanden ab 80 %) und alle Original-Übungen einzeln mit Status.

Studienmaterial bleibt lokal. Dieses Repo enthält nur Code, Schemas, selbst geschriebene Test-Fixtures und
den Skill. `npm run check:content` verhindert, dass Hefte oder gebaute Pakete eingecheckt werden.

## Schnellstart auf einem neuen Rechner

Voraussetzungen: [Git](https://git-scm.com) und [Node.js](https://nodejs.org) ab 22.12 (LTS genügt).

```bash
git clone https://github.com/Paddione/study-buddy.git
cd study-buddy
```

- **Windows:** im Ordner `study-buddy` doppelt auf `start-windows.cmd` klicken. Beim ersten Start installiert
  das Skript die Abhängigkeiten (einige Minuten), dann öffnet sich `http://localhost:5181/`. Das Fenster
  „study-buddy“ hält den Server; schließen beendet ihn. Ist Port 5181 belegt, vorher in der Eingabeaufforderung
  `set STUDY_BUDDY_PORT=5191` setzen und das Skript von dort starten.
- **macOS, Linux, WSL:** `npm ci`, dann `npm run dev` und `http://localhost:5181/` öffnen. `npm ci` installiert
  exakt nach `package-lock.json` und verändert sie nicht, damit `git pull` später sauber durchläuft.

Danach gibt es zwei Wege zu einem Lernpaket:

1. **Fertiges Paket importieren:** Eine erhaltene `<paket>.studybuddy.zip` auf dem Startbildschirm
   („Noch kein Lernpaket“) oder unter Einstellungen → Lernpakete importieren. Per Kommandozeile:
   `npm run package -- import --file <datei>`.
2. **Eigene Hefte verarbeiten:** siehe [Eigene Hefte](#eigene-hefte).

Gebaute Pakete liegen in der Datenwurzel: `STUDY_BUDDY_DATA`, sonst `/mnt/f/study-buddy-content/_built`
(falls vorhanden), sonst `_built/` im Repo-Ordner. Einstellungen → Lernpakete und `npm run package -- list`
zeigen, welche gilt. `_built/` und `content/` sind per `.gitignore` ausgeschlossen.

## Start in der Umgebung des Eigners (WSL, Laufwerk F:)

Unter Windows: Doppelklick auf `study-buddy.cmd` (Kopie von [`scripts/windows/study-buddy.cmd`](scripts/windows/study-buddy.cmd)
auf dem Desktop). Das Skript startet per `wsl.exe -d k3d-dev` in `~/study-buddy` den Dev-Server mit
`STUDY_BUDDY_DATA=/mnt/f/study-buddy-content/_built`, wartet, bis `http://localhost:5181/` antwortet, und öffnet
den Browser. Läuft der Server schon, öffnet es nur den Browser. Distribution, Port und Datenpfad stehen oben im
Skript. `study-buddy.cmd --kein-browser` startet nur den Server. Nach Änderungen am Skript die Desktop-Kopie
erneuern.

## Lernpakete austauschen

Ein ganzes Modul wandert als eine Datei `<paket-id>.studybuddy.zip`: Marker `study-buddy-package.json` plus der
Paketordner (Manifest, Kapitel, generierte Inhalte, Übungen, Bilder und optionale `audio/`-Dateien). Persönlicher
Fortschritt (`progress*.json`) ist nie enthalten.

- App: Einstellungen → Lernpakete, je Paket „Exportieren“, dazu „Lernpaket importieren“. Ohne Paket bietet der
  Startbildschirm den Import an.
- CLI: `npm run package -- export --package <id> [--out <datei>]`, `npm run package -- import --file <datei> [--replace]`,
  `npm run package -- list`.

Der Import entpackt in einen Zwischenordner, prüft das Paket vollständig (`validatePackage`, Stadium `full`)
und übernimmt es erst dann. Ein vorhandenes Paket gleicher ID wird nur mit Bestätigung („Ersetzen“ bzw.
`--replace`) ausgetauscht; dessen Fortschrittsdateien bleiben. Abgelehnt werden fremde Dateien, Pfade außerhalb
des Pakets, neuere Formatversionen und Archive über 512 MB (1 GB entpackt). Die Endpunkte
`/api/packages[/<id>/export|/import]` nehmen nur Anfragen von diesem Rechner an.

Paketdateien enthalten urheberrechtlich geschütztes Studienmaterial: nur privat weitergeben, nie ins Repo oder
öffentlich hochladen. `.gitignore` und `npm run check:content` blockieren `*.zip`.

## Fortschritt und Sicherung

Der Fortschritt liegt in der IndexedDB des Browsers und wird automatisch als
`<STUDY_BUDDY_DATA>/<paket-id>/progress.json` gesichert (höchstens alle 10 s nach Änderungen und beim Verlassen
der Seite, atomar geschrieben, die letzten 5 Stände als `progress.<zeitstempel>.json`). Der Endpunkt
`/api/progress/<paket-id>` des Vite-Servers (Dev und Preview) nimmt nur Anfragen von diesem Rechner an. In einem
leeren Browser lädt die App die Sicherung beim Start automatisch; ist die Datei neuer als der Browserstand, fragt
sie, welcher Stand gilt. Die Einstellungen zeigen die letzte Sicherung und Schreibfehler. Export und Import als
JSON-Datei gibt es dort weiterhin. Sicherungen enthalten den persönlichen Lernstand und gehören nicht ins Repo
(`.gitignore`, `npm run check:content`).

## Eigene Hefte

1. Hefte als HTML oder PDF und die Klausurvorgaben als `Vorgaben.txt` in einen Ordner legen, z. B.
   `content/<modul>/` im Repo-Ordner (ignoriert, wird nie hochgeladen).
2. Rohpaket bauen und prüfen (optional mit `--tts`, um im Manifest festzulegen, welche Prosateile
   später lokal vertont werden sollen):

   ```bash
   npm run ingest -- --source content/<modul> --package <paket-id> [--tts none|explanation|studytext|exercises|both|all] [--tts-voice mann-ruhig]
   npm run validate -- --package <paket-id> --stage ingest
   ```

3. Erklärungen, Grafiken, Merkkarten und Quiz je Kapitel erzeugt ein Coding-Agent. Mit
   [Claude Code](https://claude.com/claude-code) im Repo-Ordner: „Verarbeite das neue Lernpaket in
   content/<modul>“. Der Agent folgt dem Skill [`.agents/skills/study-package/SKILL.md`](.agents/skills/study-package/SKILL.md)
   (Ablauf, Regeln, Datenformat) und schließt mit `npm run validate -- --package <paket-id>` → `GÜLTIG` ab.
4. Optional gewünschte Kapitel oder Abschnitte lokal per Qwen3-TTS vertonen (siehe [Vorlesen und lokale Vertonung](#vorlesen-und-lokale-vertonung-qwen3-tts)).
5. App neu laden. Das fertige Paket lässt sich wie oben exportieren und weitergeben.

## Vorlesen und lokale Vertonung (Qwen3-TTS)

Über jedem längeren Prosatext (ab 200 Zeichen in Kapitel-Erklärung, Studientext, Übungs-Ausgangssituationen,
längeren Aufgaben/Musterlösungen und Hilfe) zeigt die App einen kompakten Player (`Vorlesen`/`Pause`/`Stopp`,
Tempo `0,8×`–`1,5×`):

- **Vorgerendertes Audio (`Audio`):** Liegt für den Abschnitt eine Audiodatei unter `audio/<slot>.ogg` im
  Lernpaket und ist in `manifest.json` (`audio`-Map) eingetragen, spielt die App sie offline ab.
- **Browser-Fallback (`Browser-Stimme`):** Ohne Audiodatei liest automatisch die eingebaute Sprachausgabe
  des Browsers (`window.speechSynthesis`, `de-DE`) vor – ohne zusätzliche Installation.

### Abschnitte lokal rendern

```bash
# Zuerst prüfen, welche Abschnitte gerendert würden (ohne GPU):
npm run tts -- --package <paket-id> --chapter <kapitel-id> --scope explanation,studytext --dry-run

# Auf der GPU rendern (komprimiertes OGG/Opus nach <datenwurzel>/<paket-id>/audio/):
npm run tts -- --package <paket-id> --chapter <kapitel-id> [--section 2.4] [--scope explanation|studytext|exercises|both|all] [--voice mann-ruhig]
```

Backend- und Gerätewahl (`scripts/render-tts.py`):

- **`--backend auto` (Standard):** Nutzt zuerst das native C++-Backend **`audio.cpp`** (`audiocpp_server` /
  `audiocpp_server.exe` + Qwen3-TTS-GGUF) und wählt bei `--device auto` in dieser Reihenfolge:
  `CUDA` → `Vulkan` (Intel iGPU/Arc, AMD) → `Metal` → `HIP` → `CPU` (Multi-Thread).
- **Fallback `--backend pytorch`:** Nutzt `qwen_tts` mit Chunk-Batching (`--batch-size 4`, automatische
  Batch-Halbierung bei VRAM-Grenze) und erkennt `cuda` → `xpu` (Intel Arc/iGPU) → `mps` → `cpu`.
- **Hardware-Empfehlung:**
  - **NVIDIA-GPU (CUDA):** `--model 1.7b` mit `Qwen3-TTS-12Hz-1.7B-Base-GGUF` (`Q8_0_V2`, ~2,7 GB) über
    `audio.cpp` (~2,7–3,5× Echtzeit auf einer RTX 3060 Ti).
  - **Intel-iGPU / Intel Arc (z. B. Core Ultra mit Arc 140T und 16 GB System-RAM):** Vulkan-Build von
    `audiocpp_server.exe` mit `--device igpu --model 0.6b` (`Qwen3-TTS-12Hz-0.6B-Base-GGUF`, ~2 GB
    Gesamtbedarf, schont den geteilten Arbeitsspeicher).

### Hinweise für Coding-Agenten (Einrichtung auf einem neuen Rechner)

Soll ein Coding-Agent (z. B. Claude Code, Codex, OpenCode) auf einem neuen Windows-/Linux-Rechner die
lokale Vertonung für dieses Repo einrichten oder ausführen, gilt dieser Aufbau:

1. **Ohne PyTorch auskommen (`audio.cpp` + fertige Stimm-Referenz):**
   - `audiocpp_server` / `audiocpp_server.exe` (auf Intel-iGPU-Notebooks zwingend den **Vulkan**-Build
     nutzen; prüfbar per `audiocpp_server --list-devices` → muss `VULKAN:… "Intel(R) Arc/Iris …" [GPU]`
     ausgeben) im `PATH` ablegen oder per `STUDY_BUDDY_AUDIOCPP_BIN` angeben.
   - Stimm-Referenzordner `<voicesDir>/<voice>/` mit genau zwei Dateien (`ref.wav` und `ref.txt`, z. B.
     die mitgegebene ruhige männliche Stimme `mann-ruhig`) ablegen (Standardpfad:
     `~/unsloth-boxes/voice-tts/voices/mann-ruhig/`, überschreibbar per `STUDY_BUDDY_TTS_VOICES`).
     Solange `ref.wav` + `ref.txt` vorhanden sind, wird weder `VoiceDesign` noch PyTorch benötigt.
   - Python 3 mit nur `numpy` und `soundfile` (für OGG/Opus-Export; Interpreter per `STUDY_BUDDY_TTS_PYTHON`
     setzbar, falls nicht das Standard-`python3`).
   - GGUF-Gewichte (`audio-cpp/audio.cpp-gguf`: `Qwen3-TTS-12Hz-0.6B-Base-GGUF` oder `1.7B-Base-GGUF`,
     Pfad per `STUDY_BUDDY_TTS_GGUF` oder im Hugging-Face-Cache `HF_HOME`) sowie die zugehörigen
     JSON-/Tokenizer-Dateien (`config.json`, `generation_config.json`, `tokenizer_config.json`, `vocab.json`,
     `merges.txt`, `speech_tokenizer/config.json` aus `Qwen/Qwen3-TTS-12Hz-{0.6B,1.7B}-Base`) im selben
     Ordner oder im Hugging-Face-Cache ablegen.
2. **Umgebungsvariablen im Überblick:**

   | Variable | Zweck |
   |---|---|
   | `STUDY_BUDDY_DATA` | Datenwurzel für gebaute Pakete (Standard auf fremden Rechnern: `_built/` im Repo) |
   | `STUDY_BUDDY_AUDIOCPP_BIN` | Pfad zu `audiocpp_server` / `audiocpp_server.exe` |
   | `STUDY_BUDDY_TTS_GGUF` | Direkter Pfad zur `.gguf`-Datei (überschreibt HF-Cache-Suche) |
   | `STUDY_BUDDY_TTS_VOICES` | Ordner mit Stimm-Referenzen (`<voice>/ref.wav` + `ref.txt`) |
   | `STUDY_BUDDY_TTS_PYTHON` | Python-Interpreter für `scripts/render-tts.py` |

3. **Rauchtest und Prüfung für den Agenten:**
   - `audiocpp_server --list-devices` prüfen (erwartet GPU-Gerät unter `CUDA:` oder `VULKAN:`).
   - `npm run tts -- --package <id> --chapter <kapitel-id> --dry-run` listet passende Slots und Zielpfade.
   - Einzelnen Abschnitt rendern (`--section <nr> --device igpu --model 0.6b` bzw. `--device auto`),
     anschließend `npm run validate -- --package <id>` → `GÜLTIG` mit `Audio: N`.
   - **Urheberrecht:** Gerenderte Audiodateien gehören ausschließlich in `<STUDY_BUDDY_DATA>/<paket-id>/audio/`
     (bzw. privat ins `.studybuddy.zip`), niemals ins Git-Repo (`npm run check:content` blockiert `.ogg`,
     `.opus`, `.mp3`, `.wav` und `audio/` außerhalb `tests/fixtures/`).

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run ingest -- --source <ordner> --package <id> [--tts ...]` | Hefte importieren, Bilder extrahieren, optional TTS-Umfang vormerken |
| `npm run validate -- --package <id> [--stage ingest]` | Paket prüfen (Aufgabenabgleich, Bilder, generierte Inhalte, Audio) |
| `npm run digest -- --package <id> --chapter <kapitel-id>` | Kapitel als Klartext für die Generierung |
| `npm run tts -- --package <id> [--scope ...] [--chapter ...] [--device auto\|igpu]` | Prosatexte lokal per Qwen3-TTS (`audio.cpp` / PyTorch) als OGG/Opus rendern |
| `npm run package -- list \| export --package <id> \| import --file <datei> [--replace]` | Pakete anzeigen, als `.studybuddy.zip` exportieren, importieren |
| `npm run verify` | Content-Check, Typecheck, Vitest, Build, Playwright |
