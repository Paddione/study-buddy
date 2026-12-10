import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { SequenceVisual as Sequence } from '../../schema/package';

const STEP_MS = 2200;

/**
 * Ablauf Schritt für Schritt: Akteure als Lebenslinien, jeder Schritt ein Pfeil. Vor, Zurück, Abspielen
 * und Pfeiltasten; der aktuelle Schritt steht mit Erklärung in einer Live-Region.
 */
export function SequenceVisual({ v }: { v: Sequence }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const id = useId();
  const last = v.steps.length - 1;
  const n = v.actors.length;

  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => Math.min(last, s + 1)), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, step, last]);

  const go = (s: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, s)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(step + 1);
    else if (e.key === 'ArrowLeft') go(step - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(last);
    else return;
    e.preventDefault();
  };
  const current = v.steps[step];

  return (
    <figure className="visual seq" style={{ '--n': n } as CSSProperties} aria-labelledby={`${id}-cap`}>
      <div className="seq-stage" aria-hidden="true">
        <div className="seq-actors">
          {v.actors.map((a, i) => (
            <span key={i} className={`seq-actor${i === current.from || i === current.to ? ' is-active' : ''}`}>
              {a}
            </span>
          ))}
        </div>
        <ol className="seq-rows">
          {v.steps.slice(0, step + 1).map((s, i) => {
            const lo = Math.min(s.from, s.to);
            const hi = Math.max(s.from, s.to);
            const self = s.from === s.to;
            return (
              <li key={i} className={`seq-row${self ? ' is-self' : ''}${i === step ? ' is-current' : ''}`}>
                <span className={`seq-label${self ? ' seq-self' : ''}`} style={{ gridColumn: `${lo + 1} / ${hi + 2}` }}>
                  {self && <span className="seq-num">{i + 1}</span>}
                  {s.label}
                </span>
                {!self && (
                  <span className={`seq-arrow ${s.to > s.from ? 'to-right' : 'to-left'}`} style={{ '--lo': lo, '--span': hi - lo } as CSSProperties}>
                    <span className="seq-num">{i + 1}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="seq-detail" aria-live="polite">
        <div key={step} className="seq-detail-body">
          <p className="seq-detail-head">
            Schritt {step + 1} von {v.steps.length}: {v.actors[current.from]}
            {current.from === current.to ? '' : ` → ${v.actors[current.to]}`}, {current.label}
          </p>
          <p>{current.detail}</p>
        </div>
      </div>
      <div className="seq-controls" role="group" aria-label={`Ablauf steuern: ${v.title}`} onKeyDown={onKey}>
        <button type="button" className="btn btn-quiet" onClick={() => go(step - 1)} disabled={step === 0}>
          Zurück
        </button>
        <button type="button" className="btn btn-primary" onClick={() => (step >= last ? (setStep(0), setPlaying(true)) : setPlaying((p) => !p))} aria-pressed={playing}>
          {playing ? 'Pause' : step >= last ? 'Nochmal abspielen' : 'Abspielen'}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => go(step + 1)} disabled={step === last}>
          Weiter
        </button>
        <ol className="seq-dots">
          {v.steps.map((_, i) => (
            <li key={i}>
              <button type="button" className={i <= step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
                <span className="sr-only">Schritt {i + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <figcaption id={`${id}-cap`}>
        {v.title} <span className="visual-hint">Ablauf zum Durchklicken, Pfeiltasten gehen auch</span>
      </figcaption>
    </figure>
  );
}
