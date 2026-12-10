/**
 * Zentraler Vorlese-Dienst für study-buddy: spielt genau eine Quelle gleichzeitig ab.
 * Bevorzugt vorgerenderte Audiodateien aus dem Lernpaket (`HTMLAudioElement`); fehlt eine
 * Datei, greift automatisch die eingebaute Browser-Sprachausgabe (`window.speechSynthesis`).
 */

export type TtsSource = 'audio' | 'browser';
export type TtsStatus = 'idle' | 'playing' | 'paused';

export const TTS_RATES = [0.8, 1, 1.25, 1.5] as const;
export type TtsRate = (typeof TTS_RATES)[number];

export interface TtsPlaybackState {
  activeId: string | null;
  status: TtsStatus;
  source: TtsSource | null;
  rate: TtsRate;
  error: string | null;
}

type Listener = (state: TtsPlaybackState) => void;

const RATE_STORAGE_KEY = 'study-buddy:tts-rate';

function loadRate(): TtsRate {
  try {
    const raw = Number(localStorage.getItem(RATE_STORAGE_KEY));
    if ((TTS_RATES as readonly number[]).includes(raw)) return raw as TtsRate;
  } catch {
    // kein localStorage verfügbar
  }
  return 1;
}

function saveRate(rate: TtsRate): void {
  try {
    localStorage.setItem(RATE_STORAGE_KEY, String(rate));
  } catch {
    // ignorieren
  }
}

/** Teilt langen Text an Satzgrenzen für stabile Web-Speech-API-Wiedergabe ohne Abbruch. */
export function splitSpeechSentences(text: string, maxChars = 320): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if (!s) continue;
    if (s.length > maxChars) {
      if (buf) {
        out.push(buf);
        buf = '';
      }
      const words = s.split(' ');
      let sub = '';
      for (const w of words) {
        if (sub && sub.length + 1 + w.length > maxChars) {
          out.push(sub);
          sub = w;
        } else {
          sub = sub ? `${sub} ${w}` : w;
        }
      }
      if (sub) out.push(sub);
      continue;
    }
    if (buf && buf.length + 1 + s.length > maxChars) {
      out.push(buf);
      buf = s;
    } else {
      buf = buf ? `${buf} ${s}` : s;
    }
  }
  if (buf) out.push(buf);
  return out;
}

export function hasBrowserSpeech(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function pickGermanVoice(): SpeechSynthesisVoice | null {
  if (!hasBrowserSpeech()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const de = voices.filter((v) => v.lang.toLowerCase().startsWith('de'));
  if (!de.length) return null;
  return de.find((v) => v.localService) ?? de[0];
}

class TtsController {
  private state: TtsPlaybackState = { activeId: null, status: 'idle', source: null, rate: loadRate(), error: null };
  private listeners = new Set<Listener>();
  private audio: HTMLAudioElement | null = null;
  private speechRun = 0;
  private speechChunks: string[] = [];
  private speechIndex = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', () => this.stop());
      window.addEventListener('pagehide', () => this.stop());
    }
  }

  getState(): TtsPlaybackState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(next: Partial<TtsPlaybackState>): void {
    this.state = { ...this.state, ...next };
    for (const fn of this.listeners) fn(this.state);
  }

  private clearBackend(): void {
    this.speechRun++;
    this.speechChunks = [];
    this.speechIndex = 0;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio = null;
    }
    if (hasBrowserSpeech()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignorieren
      }
    }
  }

  stop(): void {
    this.clearBackend();
    if (this.state.activeId !== null || this.state.status !== 'idle' || this.state.error !== null) {
      this.emit({ activeId: null, status: 'idle', source: null, error: null });
    }
  }

  setRate(rate: TtsRate): void {
    saveRate(rate);
    if (this.audio) this.audio.playbackRate = rate;
    this.emit({ rate });
  }

  toggle(id: string, opts: { text: string; audioUrl?: string }): void {
    if (this.state.activeId === id) {
      if (this.state.status === 'playing') {
        this.pause();
        return;
      }
      if (this.state.status === 'paused') {
        this.resume();
        return;
      }
    }
    this.play(id, opts);
  }

  pause(): void {
    if (this.state.status !== 'playing') return;
    if (this.state.source === 'audio' && this.audio) {
      this.audio.pause();
      this.emit({ status: 'paused' });
    } else if (this.state.source === 'browser' && hasBrowserSpeech()) {
      window.speechSynthesis.pause();
      this.emit({ status: 'paused' });
    }
  }

  resume(): void {
    if (this.state.status !== 'paused') return;
    if (this.state.source === 'audio' && this.audio) {
      void this.audio.play().catch(() => this.emit({ status: 'idle', activeId: null, source: null, error: 'Audiodatei konnte nicht fortgesetzt werden.' }));
      this.emit({ status: 'playing' });
    } else if (this.state.source === 'browser' && hasBrowserSpeech()) {
      window.speechSynthesis.resume();
      this.emit({ status: 'playing' });
    }
  }

  play(id: string, opts: { text: string; audioUrl?: string }): void {
    this.clearBackend();
    if (opts.audioUrl) {
      this.playAudio(id, opts.audioUrl, opts.text);
      return;
    }
    this.playBrowser(id, opts.text);
  }

  private playAudio(id: string, url: string, fallbackText: string): void {
    const audio = new Audio(url);
    audio.playbackRate = this.state.rate;
    this.audio = audio;
    this.emit({ activeId: id, status: 'playing', source: 'audio', error: null });

    audio.onended = () => {
      if (this.audio !== audio) return;
      this.audio = null;
      this.emit({ activeId: null, status: 'idle', source: null, error: null });
    };
    audio.onerror = () => {
      if (this.audio !== audio) return;
      this.audio = null;
      // Fallback auf Browser-TTS, falls die Audiodatei nicht ladbar ist
      if (hasBrowserSpeech() && fallbackText.trim()) {
        this.playBrowser(id, fallbackText);
      } else {
        this.emit({ activeId: null, status: 'idle', source: null, error: 'Audiodatei konnte nicht abgespielt werden.' });
      }
    };
    void audio.play().catch(() => {
      if (this.audio !== audio) return;
      this.audio = null;
      if (hasBrowserSpeech() && fallbackText.trim()) {
        this.playBrowser(id, fallbackText);
      } else {
        this.emit({ activeId: null, status: 'idle', source: null, error: 'Audiodatei konnte nicht gestartet werden.' });
      }
    });
  }

  private playBrowser(id: string, text: string): void {
    if (!hasBrowserSpeech()) {
      this.emit({ activeId: null, status: 'idle', source: null, error: 'Dieser Browser unterstützt keine Sprachausgabe.' });
      return;
    }
    const chunks = splitSpeechSentences(text);
    if (!chunks.length) return;

    const run = ++this.speechRun;
    this.speechChunks = chunks;
    this.speechIndex = 0;
    this.emit({ activeId: id, status: 'playing', source: 'browser', error: null });
    this.speakNext(id, run);
  }

  private speakNext(id: string, run: number): void {
    if (run !== this.speechRun) return;
    if (this.speechIndex >= this.speechChunks.length) {
      this.emit({ activeId: null, status: 'idle', source: null, error: null });
      return;
    }
    const chunk = this.speechChunks[this.speechIndex++];
    const utt = new SpeechSynthesisUtterance(chunk);
    utt.lang = 'de-DE';
    utt.rate = this.state.rate;
    const voice = pickGermanVoice();
    if (voice) utt.voice = voice;
    utt.onend = () => {
      if (run !== this.speechRun) return;
      this.speakNext(id, run);
    };
    utt.onerror = (ev) => {
      if (run !== this.speechRun) return;
      if (ev.error === 'canceled' || ev.error === 'interrupted') return;
      this.emit({ activeId: null, status: 'idle', source: null, error: 'Browser-Sprachausgabe fehlgeschlagen.' });
    };
    window.speechSynthesis.speak(utt);
  }
}

export const tts = new TtsController();
