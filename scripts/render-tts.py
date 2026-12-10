#!/usr/bin/env python3
"""Rendert Prosa-Abschnitte eines study-buddy-Lernpakets mit Qwen3-TTS.

Backend-Priorität (`backend: "auto"`, Standard):
1. Natives C++ `audio.cpp` (`audiocpp_server` + Qwen3-TTS GGUF):
   - Gerätewahl bei `device: "auto"`: CUDA > Vulkan (z. B. Intel Iris Xe / Arc iGPU) > Metal > HIP > CPU (Multi-Thread).
   - Explizit: `cuda:0`, `vulkan:0`, `igpu` (bevorzugt Intel-Vulkan-Gerät), `metal:0`, `hip:0`, `cpu`.
   - Erreicht auf RTX 3060 Ti ~3,5x Echtzeit (~12x schneller als Python B=1).
2. Fallback: PyTorch `qwen_tts` mit Chunk-Batching (`batchSize=4` auf GPU, automatischer OOM-Fallback):
   - Gerätewahl bei `device: "auto"`: `cuda:0` > `xpu:0` (Intel Arc/iGPU via PyTorch XPU) > `mps` > `cpu`.

Existiert die Referenzstimme `<voicesDir>/<voice>/ref.wav` + `ref.txt` noch nicht, erzeugt das
Skript sie einmalig mit `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` (ruhige männliche Stimme `mann-ruhig`).
Ausgabe erfolgt komprimiert als OGG/Opus über `soundfile`.
"""
from __future__ import annotations

import argparse
import gc
import io
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from typing import Any

VOICE_PRESETS: dict[str, dict[str, str]] = {
    "mann-ruhig": {
        "instruct": (
            "Eine ruhige, warme, tiefe und angenehme männliche Stimme eines erfahrenen "
            "Hörbuchsprechers. Gleichmäßiges, entspanntes Tempo, klare deutsche Aussprache, "
            "freundlich und beruhigend, ohne Hektik."
        ),
        "ref_text": (
            "Willkommen im heutigen Kapitel. Wir betrachten die wichtigsten Zusammenhänge "
            "Schritt für Schritt, ruhig, verständlich und mit klaren Beispielen aus der Praxis."
        ),
    },
}

PYTORCH_MODELS = {
    "1.7b": "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
    "0.6b": "Qwen/Qwen3-TTS-12Hz-0.6B-Base",
}
DESIGN_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"

LANG_TO_ISO = {"german": "de", "de": "de", "english": "en", "en": "en"}
BACKEND_PRIORITY = ("cuda", "vulkan", "metal", "hip", "cpu")


def split_chunks(text: str, max_chars: int = 340) -> list[str]:
    """Teilt längeren Prosatext an Satzgrenzen in gleichmäßige Sprechblöcke."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    sentences = re.split(r"(?<=[.!?…])\s+", cleaned)
    chunks: list[str] = []
    buf = ""
    for sent in sentences:
        sent = sent.strip()
        if not sent:
            continue
        if len(sent) > max_chars:
            parts = re.split(r"(?<=[,;:])\s+", sent)
            for p in parts:
                if len(p) > max_chars:
                    words = p.split(" ")
                    sub = ""
                    for w in words:
                        if sub and len(sub) + 1 + len(w) > max_chars:
                            chunks.append(sub)
                            sub = w
                        else:
                            sub = f"{sub} {w}".strip()
                    if sub:
                        if buf and len(buf) + 1 + len(sub) <= max_chars:
                            buf = f"{buf} {sub}"
                        else:
                            if buf:
                                chunks.append(buf)
                            buf = sub
                elif buf and len(buf) + 1 + len(p) <= max_chars:
                    buf = f"{buf} {p}"
                else:
                    if buf:
                        chunks.append(buf)
                    buf = p
            continue
        if buf and len(buf) + 1 + len(sent) > max_chars:
            chunks.append(buf)
            buf = sent
        else:
            buf = f"{buf} {sent}".strip()
    if buf:
        chunks.append(buf)
    return chunks


def parse_audiocpp_devices(output: str) -> list[dict[str, Any]]:
    """Parst Zeilen wie `CUDA:0 \"RTX 3060 Ti\" [GPU]` oder `VULKAN:0 \"Intel(R) Iris(R) Xe\" [GPU]`."""
    devices: list[dict[str, Any]] = []
    pat = re.compile(r"^(CUDA|VULKAN|METAL|HIP|ROCM|CPU):(\d+)\s+\"([^\"]+)\"\s+\[([^\]]+)\]", re.IGNORECASE)
    for line in output.splitlines():
        m = pat.match(line.strip())
        if not m:
            continue
        backend = m.group(1).lower()
        if backend == "rocm":
            backend = "hip"
        devices.append({"backend": backend, "index": int(m.group(2)), "name": m.group(3), "kind": m.group(4).upper()})
    return devices


def select_audiocpp_device(devices: list[dict[str, Any]], requested: str) -> tuple[str, int, str]:
    """Wählt Backend + Index für `audiocpp_server` (inkl. Intel-iGPU-Unterstützung via Vulkan)."""
    req = (requested or "auto").strip().lower()
    if not devices:
        if req.startswith("vulkan"):
            idx = int(req.split(":")[1]) if ":" in req else 0
            return ("vulkan", idx, "Vulkan")
        if req.startswith("cuda"):
            idx = int(req.split(":")[1]) if ":" in req else 0
            return ("cuda", idx, "CUDA")
        return ("cpu", 0, "CPU")

    if req in ("igpu", "intel", "vulkan"):
        vulkans = [d for d in devices if d["backend"] == "vulkan"]
        if vulkans:
            intel = [d for d in vulkans if "intel" in d["name"].lower()]
            pick = intel[0] if intel else vulkans[0]
            return (pick["backend"], pick["index"], pick["name"])
        if req == "vulkan":
            raise RuntimeError("Vulkan-Backend angefordert, aber audiocpp_server listet kein Vulkan-Gerät.")
        # Bei `igpu`/`intel` ohne Vulkan auf beste verfügbare GPU/CPU zurückfallen
        req = "auto"

    if req != "auto":
        m = re.match(r"^(cuda|vulkan|metal|hip|rocm|cpu)(?::(\d+))?$", req)
        if m:
            b = "hip" if m.group(1) == "rocm" else m.group(1)
            idx = int(m.group(2)) if m.group(2) is not None else 0
            for d in devices:
                if d["backend"] == b and d["index"] == idx:
                    return (d["backend"], d["index"], d["name"])
            for d in devices:
                if d["backend"] == b:
                    return (d["backend"], d["index"], d["name"])

    for backend in BACKEND_PRIORITY:
        matches = [d for d in devices if d["backend"] == backend]
        if matches:
            return (matches[0]["backend"], matches[0]["index"], matches[0]["name"])
    return (devices[0]["backend"], devices[0]["index"], devices[0]["name"])


def find_audiocpp_bin() -> pathlib.Path | None:
    env_bin = os.environ.get("STUDY_BUDDY_AUDIOCPP_BIN")
    candidates: list[pathlib.Path] = []
    if env_bin:
        candidates.append(pathlib.Path(env_bin).expanduser())
    candidates.append(pathlib.Path.home() / ".unsloth" / "audio.cpp" / "audiocpp_server")
    candidates.append(pathlib.Path.home() / ".unsloth" / "audio.cpp" / "audiocpp_server.exe")
    which = shutil.which("audiocpp_server")
    if which:
        candidates.append(pathlib.Path(which))
    for c in candidates:
        if c.is_file():
            return c
    return None


def find_gguf_and_config(model_key: str) -> tuple[pathlib.Path, pathlib.Path] | None:
    """Sucht eine lokale Qwen3-TTS-Base-GGUF-Datei samt zugehörigem Konfig-/Tokenizer-Verzeichnis."""
    hf_home = pathlib.Path(os.environ.get("HF_HOME") or (pathlib.Path.home() / ".cache" / "huggingface"))
    env_gguf = os.environ.get("STUDY_BUDDY_TTS_GGUF")
    gguf_path: pathlib.Path | None = None

    if env_gguf and pathlib.Path(env_gguf).expanduser().is_file():
        gguf_path = pathlib.Path(env_gguf).expanduser()
    else:
        wanted = ["1.7b", "0.6b"] if model_key != "0.6b" else ["0.6b", "1.7b"]
        roots = [
            hf_home / "models--audio-cpp--audio.cpp-gguf" / "snapshots",
            hf_home / "hub" / "models--audio-cpp--audio.cpp-gguf" / "snapshots",
        ]
        for size in wanted:
            for r in roots:
                if not r.is_dir():
                    continue
                found = sorted(r.glob(f"*/Qwen3-TTS-12Hz-{size.upper()}-Base-GGUF/*.gguf"), reverse=True)
                if not found:
                    found = sorted(r.glob(f"**/*qwen3-tts*{size}*base*.gguf"), reverse=True)
                if found:
                    gguf_path = found[0]
                    break
            if gguf_path:
                break

    if not gguf_path:
        return None

    # Config/Tokenizer entweder direkt neben der GGUF-Datei oder im HF-Cache des Base-Modells
    if (gguf_path.parent / "config.json").is_file() and (gguf_path.parent / "speech_tokenizer" / "config.json").is_file():
        return (gguf_path, gguf_path.parent)

    size_hint = "0.6B" if "0.6b" in gguf_path.name.lower() else "1.7B"
    for repo_name in (f"models--Qwen--Qwen3-TTS-12Hz-{size_hint}-Base", "models--Qwen--Qwen3-TTS-12Hz-1.7B-Base", "models--Qwen--Qwen3-TTS-12Hz-0.6B-Base"):
        for sub in (hf_home / "hub" / repo_name / "snapshots", hf_home / repo_name / "snapshots"):
            if not sub.is_dir():
                continue
            for snap in sorted(sub.iterdir(), reverse=True):
                if (snap / "config.json").is_file() and (snap / "speech_tokenizer" / "config.json").is_file():
                    return (gguf_path, snap)
    return None


def link_or_copy(src: pathlib.Path, dst: pathlib.Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    real = src.resolve()
    try:
        os.link(real, dst)
    except OSError:
        shutil.copy2(real, dst)


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def detect_pytorch_device(requested: str) -> str:
    import torch

    req = (requested or "auto").strip().lower()
    if req in ("igpu", "intel", "xpu"):
        if hasattr(torch, "xpu") and torch.xpu.is_available():
            return "xpu:0"
        return "cpu"
    if req != "auto":
        if req.startswith("vulkan"):
            if hasattr(torch, "xpu") and torch.xpu.is_available():
                return "xpu:0"
            return "cuda:0" if torch.cuda.is_available() else "cpu"
        return req
    if torch.cuda.is_available():
        return "cuda:0"
    if hasattr(torch, "xpu") and torch.xpu.is_available():
        return "xpu:0"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def ensure_voice_reference(voice: str, voices_dir: pathlib.Path, requested_device: str, language: str) -> tuple[pathlib.Path, str]:
    vdir = voices_dir / voice
    ref_wav = vdir / "ref.wav"
    ref_txt = vdir / "ref.txt"
    if ref_wav.is_file() and ref_txt.is_file():
        return ref_wav, ref_txt.read_text(encoding="utf-8").strip()

    preset = VOICE_PRESETS.get(voice)
    if preset is None:
        raise SystemExit(
            f"Stimme '{voice}' existiert nicht unter {vdir} und hat kein VoiceDesign-Preset "
            f"(bekannt: {', '.join(sorted(VOICE_PRESETS))})."
        )

    import numpy as np
    import soundfile as sf
    import torch
    from qwen_tts import Qwen3TTSModel

    device = detect_pytorch_device(requested_device)
    print(f"[tts] Erzeuge Referenzstimme '{voice}' per VoiceDesign auf {device} …", flush=True)
    vdir.mkdir(parents=True, exist_ok=True)
    dtype = torch.bfloat16 if device != "cpu" else torch.float32
    design = Qwen3TTSModel.from_pretrained(
        DESIGN_MODEL,
        device_map=device,
        dtype=dtype,
        attn_implementation="sdpa",
    )
    torch.manual_seed(42)
    wavs, sr = design.generate_voice_design(
        text=preset["ref_text"],
        language=language,
        instruct=preset["instruct"],
    )
    audio = np.asarray(wavs[0], dtype=np.float32)
    sf.write(str(ref_wav), audio, sr, format="WAV")
    ref_txt.write_text(preset["ref_text"] + "\n", encoding="utf-8")
    dur = len(audio) / sr
    print(f"[tts] Referenzstimme gespeichert: {ref_wav} ({dur:.1f} s, {sr} Hz)", flush=True)

    del design
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return ref_wav, preset["ref_text"]


def write_compressed(out_path: pathlib.Path, audio: Any, sr: int) -> None:
    import numpy as np
    import soundfile as sf

    out_path.parent.mkdir(parents=True, exist_ok=True)
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > 0.0:
        audio = (audio / peak * 0.90).astype(np.float32)
    ext = out_path.suffix.lower()
    if ext == ".ogg":
        try:
            sf.write(str(out_path), audio, sr, format="OGG", subtype="OPUS")
        except Exception:
            sf.write(str(out_path), audio, sr, format="OGG", subtype="VORBIS")
    elif ext == ".mp3":
        sf.write(str(out_path), audio, sr, format="MP3")
    else:
        sf.write(str(out_path), audio, sr, format="WAV")


def render_with_audiocpp(
    bin_path: pathlib.Path,
    gguf_path: pathlib.Path,
    cfg_dir: pathlib.Path,
    ref_wav: pathlib.Path,
    ref_text: str,
    requested_device: str,
    language: str,
    items: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], str, str]:
    import numpy as np
    import soundfile as sf

    probe = subprocess.run([str(bin_path), "--list-devices"], capture_output=True, text=True, check=False)
    devices = parse_audiocpp_devices(probe.stdout + "\n" + probe.stderr)
    ac_backend, ac_idx, ac_name = select_audiocpp_device(devices, requested_device)
    threads = max(1, (os.cpu_count() or 4) // 2) if ac_backend == "cpu" else 2
    lang_iso = LANG_TO_ISO.get(language.lower(), "de")

    with tempfile.TemporaryDirectory(prefix="sb-audiocpp-") as td:
        td_path = pathlib.Path(td)
        mdir = td_path / "model"
        mdir.mkdir()
        # Hardlinks mit sauberer `.gguf`/`.json`-Endung, da audiocpp_server Symlinks auflöst
        link_or_copy(gguf_path, mdir / gguf_path.name)
        for rel in ("config.json", "generation_config.json", "tokenizer_config.json", "vocab.json", "merges.txt", "speech_tokenizer/config.json"):
            src = cfg_dir / rel
            if src.is_file():
                link_or_copy(src, mdir / rel)

        port = free_port()
        cfg_file = td_path / "server.json"
        cfg_file.write_text(
            json.dumps({"models": [{"id": "qwen3-tts", "family": "qwen3_tts", "path": str(mdir), "task": "clon", "preload": True}]}),
            encoding="utf-8",
        )
        cmd = [
            str(bin_path),
            "--config",
            str(cfg_file),
            "--no-ui",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--backend",
            ac_backend,
            "--device",
            str(ac_idx),
            "--threads",
            str(threads),
        ]
        print(f"[tts] Starte audio.cpp ({ac_backend}:{ac_idx} {ac_name}, {gguf_path.name}) …", flush=True)
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        try:
            ready = False
            for _ in range(120):
                if proc.poll() is not None:
                    out = proc.stdout.read() if proc.stdout else ""
                    raise RuntimeError(f"audiocpp_server beendet (Exit {proc.returncode}): {out[-600:]}")
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1) as r:
                        if r.status == 200:
                            ready = True
                            break
                except Exception:
                    time.sleep(0.25)
            if not ready:
                raise RuntimeError("audiocpp_server nicht rechtzeitig erreichbar")

            results: list[dict[str, Any]] = []
            for idx, item in enumerate(items, 1):
                key = str(item["key"])
                out_path = pathlib.Path(item["outPath"])
                text = str(item["text"])
                chunks = split_chunks(text)
                t0 = time.monotonic()
                print(f"[tts] ({idx}/{len(items)}) {key}: {len(text)} Zeichen, {len(chunks)} Blöcke (audio.cpp) …", flush=True)

                pieces: list[np.ndarray] = []
                sr_final = 24000
                for ci, chunk in enumerate(chunks, 1):
                    payload = {
                        "model": "qwen3-tts",
                        "input": chunk,
                        "language": lang_iso,
                        "voice_ref": str(ref_wav),
                        "reference_text": ref_text,
                        "seed": 100 + ci,
                    }
                    req = urllib.request.Request(
                        f"http://127.0.0.1:{port}/v1/audio/speech",
                        data=json.dumps(payload).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )
                    with urllib.request.urlopen(req, timeout=180) as r:
                        wav_bytes = r.read()
                    arr, sr = sf.read(io.BytesIO(wav_bytes), dtype="float32")
                    if arr.ndim > 1:
                        arr = arr.mean(axis=1)
                    sr_final = int(sr)
                    pieces.append(arr)
                    if ci < len(chunks):
                        pieces.append(np.zeros(int(sr_final * 0.28), dtype=np.float32))

                merged = np.concatenate(pieces) if pieces else np.zeros(int(sr_final * 0.5), dtype=np.float32)
                write_compressed(out_path, merged, sr_final)
                elapsed = time.monotonic() - t0
                duration = len(merged) / sr_final
                size_bytes = out_path.stat().st_size
                speed = duration / elapsed if elapsed > 0 else 0.0
                print(
                    f"[tts] Fertig: {out_path.name} ({duration:.1f} s Audio, {size_bytes / 1024:.1f} KiB, {elapsed:.1f} s Renderzeit, {speed:.2f}x Echtzeit)",
                    flush=True,
                )
                results.append(
                    {
                        "key": key,
                        "outPath": str(out_path),
                        "chunks": len(chunks),
                        "chars": len(text),
                        "durationSec": round(duration, 2),
                        "bytes": size_bytes,
                        "elapsedSec": round(elapsed, 2),
                        "speedRealtime": round(speed, 2),
                        "sampleRate": sr_final,
                    }
                )
            return results, f"audiocpp:{ac_backend}:{ac_idx}", gguf_path.name
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


def render_with_pytorch(
    ref_wav: pathlib.Path,
    ref_text: str,
    requested_device: str,
    model_key: str,
    language: str,
    batch_size: int,
    items: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], str, str]:
    import numpy as np
    import torch
    from qwen_tts import Qwen3TTSModel

    device = detect_pytorch_device(requested_device)
    model_id = PYTORCH_MODELS.get(model_key, model_key)
    dtype = torch.bfloat16 if device != "cpu" else torch.float32
    eff_bs = 1 if device == "cpu" else max(1, batch_size)
    print(f"[tts] Lade {model_id} (PyTorch, Batch={eff_bs}) auf {device} …", flush=True)
    model = Qwen3TTSModel.from_pretrained(
        model_id,
        device_map=device,
        dtype=dtype,
        attn_implementation="sdpa",
    )
    prompt = model.create_voice_clone_prompt(ref_audio=str(ref_wav), ref_text=ref_text)

    results: list[dict[str, Any]] = []
    for idx, item in enumerate(items, 1):
        key = str(item["key"])
        out_path = pathlib.Path(item["outPath"])
        text = str(item["text"])
        chunks = split_chunks(text)
        t0 = time.monotonic()
        print(f"[tts] ({idx}/{len(items)}) {key}: {len(text)} Zeichen, {len(chunks)} Blöcke (PyTorch B={eff_bs}) …", flush=True)

        pieces: list[np.ndarray] = []
        sr_final = 24000
        pos = 0
        cur_bs = eff_bs
        while pos < len(chunks):
            batch = chunks[pos : pos + cur_bs]
            try:
                torch.manual_seed(100 + pos)
                wavs, sr = model.generate_voice_clone(
                    text=batch,
                    language=[language] * len(batch),
                    voice_clone_prompt=prompt * len(batch),
                )
                sr_final = int(sr)
                for j, w in enumerate(wavs):
                    pieces.append(np.asarray(w, dtype=np.float32))
                    if pos + j + 1 < len(chunks):
                        pieces.append(np.zeros(int(sr_final * 0.28), dtype=np.float32))
                pos += len(batch)
            except torch.OutOfMemoryError:
                if cur_bs <= 1:
                    raise
                cur_bs = max(1, cur_bs // 2)
                print(f"[tts] VRAM-Grenze erreicht, reduziere Batch auf {cur_bs} …", flush=True)
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()

        merged = np.concatenate(pieces) if pieces else np.zeros(int(sr_final * 0.5), dtype=np.float32)
        write_compressed(out_path, merged, sr_final)
        elapsed = time.monotonic() - t0
        duration = len(merged) / sr_final
        size_bytes = out_path.stat().st_size
        speed = duration / elapsed if elapsed > 0 else 0.0
        print(
            f"[tts] Fertig: {out_path.name} ({duration:.1f} s Audio, {size_bytes / 1024:.1f} KiB, {elapsed:.1f} s Renderzeit, {speed:.2f}x Echtzeit)",
            flush=True,
        )
        results.append(
            {
                "key": key,
                "outPath": str(out_path),
                "chunks": len(chunks),
                "chars": len(text),
                "durationSec": round(duration, 2),
                "bytes": size_bytes,
                "elapsedSec": round(elapsed, 2),
                "speedRealtime": round(speed, 2),
                "sampleRate": sr_final,
            }
        )
    return results, f"pytorch:{device}", model_id


def main() -> int:
    parser = argparse.ArgumentParser(description="Qwen3-TTS Renderer für study-buddy (audio.cpp + PyTorch Fallback)")
    parser.add_argument("--job", required=True, help="Pfad zur JSON-Jobdatei")
    args = parser.parse_args()

    job: dict[str, Any] = json.loads(pathlib.Path(args.job).read_text(encoding="utf-8"))
    voice = str(job.get("voice") or "mann-ruhig")
    voices_dir = pathlib.Path(job.get("voicesDir") or os.path.expanduser("~/unsloth-boxes/voice-tts/voices"))
    device = str(job.get("device") or "auto")
    backend = str(job.get("backend") or "auto").lower()
    model_key = str(job.get("model") or "1.7b").lower()
    batch_size = int(job.get("batchSize") or 4)
    language = str(job.get("language") or "German")
    items: list[dict[str, Any]] = job.get("items") or []

    if not items:
        print(json.dumps({"rendered": [], "voice": voice, "device": device, "backend": backend}))
        return 0

    ref_wav, ref_text = ensure_voice_reference(voice, voices_dir, device, language)

    ac_bin = find_audiocpp_bin() if backend in ("auto", "audiocpp") else None
    ac_model = find_gguf_and_config(model_key) if ac_bin else None

    if backend == "audiocpp" and (not ac_bin or not ac_model):
        raise SystemExit("Backend 'audiocpp' angefordert, aber audiocpp_server oder Qwen3-TTS GGUF nicht gefunden.")

    if ac_bin and ac_model:
        results, used_device, used_model = render_with_audiocpp(
            ac_bin, ac_model[0], ac_model[1], ref_wav, ref_text, device, language, items
        )
    else:
        results, used_device, used_model = render_with_pytorch(
            ref_wav, ref_text, device, model_key, language, batch_size, items
        )

    print(
        "TTS_RESULT_JSON:"
        + json.dumps({"rendered": results, "voice": voice, "device": used_device, "model": used_model})
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
