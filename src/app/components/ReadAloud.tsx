import { useEffect, useState } from 'react';
import { isLongProse, MIN_TTS_CHARS } from '../../tts/slots';
import { assetUrl } from '../data';
import { useApp } from '../state';
import { hasBrowserSpeech, tts, TTS_RATES, type TtsPlaybackState, type TtsRate } from '../tts';

export interface ReadAloudProps {
  /** Eindeutiger Slot-Schlüssel (muss mit `manifest.audio` übereinstimmen, z. B. `exp:BWI01-K2:summary`). */
  slotKey: string;
  /** Vorlesbarer Klartext des Abschnitts (Fallback für Browser-TTS und Längenprüfung). */
  text: string;
  /** Kurzer Abschnittsname für eindeutige Screenreader-Labels. */
  label: string;
  /** Optionaler Mindestumfang (Standard `MIN_TTS_CHARS`). */
  minChars?: number;
}

function SpeakerIcon({ playing }: { playing: boolean }) {
  return (
    <svg className="read-aloud-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      {playing ? (
        <>
          <rect x="4" y="4" width="4" height="12" rx="1" fill="currentColor" />
          <rect x="12" y="4" width="4" height="12" rx="1" fill="currentColor" />
        </>
      ) : (
        <>
          <path d="M3 7.5h3.5L11 4v12l-4.5-3.5H3z" fill="currentColor" />
          <path d="M14 7.2a4 4 0 0 1 0 5.6M16.2 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Kompakter Vorlese-Player über längeren Prosatexten (Qwen-Audiodatei oder Browser-TTS-Fallback). */
export function ReadAloud({ slotKey, text, label, minChars = MIN_TTS_CHARS }: ReadAloudProps) {
  const { pkg, manifest } = useApp();
  const [state, setState] = useState<TtsPlaybackState>(() => tts.getState());

  useEffect(() => tts.subscribe(setState), []);
  useEffect(() => {
    return () => {
      if (tts.getState().activeId === slotKey) tts.stop();
    };
  }, [slotKey]);

  const relAudio = manifest.audio?.[slotKey];
  const audioUrl = relAudio ? assetUrl(pkg, relAudio) : undefined;
  if (!audioUrl && !isLongProse(text, minChars)) return null;

  const isActive = state.activeId === slotKey;
  const isPlaying = isActive && state.status === 'playing';
  const isPaused = isActive && state.status === 'paused';
  const source = audioUrl ? 'audio' : 'browser';
  const canPlay = Boolean(audioUrl) || hasBrowserSpeech();

  const mainLabel = isPlaying ? 'Pause' : isPaused ? 'Weiter' : 'Vorlesen';
  const ariaLabel = `${mainLabel}: ${label}`;

  return (
    <div className={`read-aloud${isActive ? ' is-active' : ''}`} data-tts-slot={slotKey} data-tts-source={source}>
      <button
        type="button"
        className="read-aloud-btn"
        aria-label={ariaLabel}
        aria-pressed={isPlaying}
        disabled={!canPlay}
        title={canPlay ? ariaLabel : 'Sprachausgabe wird von diesem Browser nicht unterstützt'}
        onClick={() => tts.toggle(slotKey, { text, audioUrl })}
      >
        <SpeakerIcon playing={isPlaying} />
        <span>{mainLabel}</span>
      </button>
      {isActive && (
        <button type="button" className="read-aloud-stop" aria-label={`Stopp: ${label}`} onClick={() => tts.stop()}>
          Stopp
        </button>
      )}
      <label className="read-aloud-rate">
        <span className="sr-only">Sprechgeschwindigkeit für {label}</span>
        <select
          aria-label={`Tempo für ${label}`}
          value={state.rate}
          onChange={(e) => tts.setRate(Number(e.target.value) as TtsRate)}
        >
          {TTS_RATES.map((r) => (
            <option key={r} value={r}>
              {String(r).replace('.', ',')}×
            </option>
          ))}
        </select>
      </label>
      <span
        className={`read-aloud-badge badge-${source}`}
        title={source === 'audio' ? 'Vorgerenderte Audiodatei im Lernpaket' : 'Eingebaute Browser-Sprachausgabe'}
      >
        {source === 'audio' ? 'Audio' : 'Browser-Stimme'}
      </span>
      {isActive && state.error && (
        <span className="read-aloud-error" role="status">
          {state.error}
        </span>
      )}
    </div>
  );
}
