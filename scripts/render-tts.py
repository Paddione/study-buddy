#!/usr/bin/env python3
"""Rendert Prosa-Abschnitte eines study-buddy-Lernpakets mit Qwen3-TTS auf der GPU.

Erwartet eine JSON-Jobdatei per `--job <pfad>`:
  {
    "voice": "mann-ruhig",
    "voicesDir": "/home/patrick/unsloth-boxes/voice-tts/voices",
    "device": "cuda:0",
    "model": "1.7b",
    "language": "German",
    "items": [{ "key": "...", "outPath": "/.../audio/....ogg", "text": "..." }]
  }

Existiert die Stimme `<voicesDir>/<voice>/ref.wav` + `ref.txt` noch nicht, erzeugt das Skript sie
einmalig mit `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` (ruhige, warme männliche Stimme bei `mann-ruhig`)
und nutzt danach `Qwen/Qwen3-TTS-12Hz-1.7B-Base` (oder `0.6B-Base`) per Voice-Clone für konsistente
Abschnitte. Ausgabe erfolgt komprimiert als OGG/Opus über `soundfile`.
"""
from __future__ import annotations

import argparse
import gc
import json
import os
import pathlib
import re
import sys
import time
from typing import Any

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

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

MODELS = {
    "1.7b": "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
    "0.6b": "Qwen/Qwen3-TTS-12Hz-0.6B-Base",
}
DESIGN_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"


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
            # Überlangen Satz an Komma/Semikolon/Doppelpunkt oder Wortgrenze teilen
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


def ensure_voice_reference(voice: str, voices_dir: pathlib.Path, device: str, language: str) -> tuple[pathlib.Path, str]:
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


def write_compressed(out_path: pathlib.Path, audio: np.ndarray, sr: int) -> None:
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


def main() -> int:
    parser = argparse.ArgumentParser(description="Qwen3-TTS GPU-Renderer für study-buddy")
    parser.add_argument("--job", required=True, help="Pfad zur JSON-Jobdatei")
    args = parser.parse_args()

    job: dict[str, Any] = json.loads(pathlib.Path(args.job).read_text(encoding="utf-8"))
    voice = str(job.get("voice") or "mann-ruhig")
    voices_dir = pathlib.Path(job.get("voicesDir") or os.path.expanduser("~/unsloth-boxes/voice-tts/voices"))
    device = str(job.get("device") or ("cuda:0" if torch.cuda.is_available() else "cpu"))
    model_key = str(job.get("model") or "1.7b").lower()
    language = str(job.get("language") or "German")
    items: list[dict[str, Any]] = job.get("items") or []

    if not items:
        print(json.dumps({"rendered": [], "voice": voice, "device": device}))
        return 0

    ref_wav, ref_text = ensure_voice_reference(voice, voices_dir, device, language)

    model_id = MODELS.get(model_key, model_key)
    dtype = torch.bfloat16 if device != "cpu" else torch.float32
    print(f"[tts] Lade {model_id} auf {device} …", flush=True)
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
        print(f"[tts] ({idx}/{len(items)}) {key}: {len(text)} Zeichen, {len(chunks)} Blöcke …", flush=True)

        pieces: list[np.ndarray] = []
        sr_final = 24000
        for ci, chunk in enumerate(chunks, 1):
            torch.manual_seed(100 + ci)
            wavs, sr = model.generate_voice_clone(text=chunk, language=language, voice_clone_prompt=prompt)
            sr_final = int(sr)
            pieces.append(np.asarray(wavs[0], dtype=np.float32))
            if ci < len(chunks):
                pieces.append(np.zeros(int(sr_final * 0.28), dtype=np.float32))

        merged = np.concatenate(pieces) if pieces else np.zeros(int(sr_final * 0.5), dtype=np.float32)
        write_compressed(out_path, merged, sr_final)
        elapsed = time.monotonic() - t0
        duration = len(merged) / sr_final
        size_bytes = out_path.stat().st_size
        print(
            f"[tts] Fertig: {out_path.name} ({duration:.1f} s Audio, {size_bytes / 1024:.1f} KiB, {elapsed:.1f} s Renderzeit)",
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
                "sampleRate": sr_final,
            }
        )

    print("TTS_RESULT_JSON:" + json.dumps({"rendered": results, "voice": voice, "device": device, "model": model_id}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
