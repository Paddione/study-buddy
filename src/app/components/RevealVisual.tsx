import { useId, useState } from 'react';
import type { RevealVisual as Reveal } from '../../schema/package';

/** Aufbau zum Aufdecken: jeder Bereich zeigt per Klick, Enter oder Leertaste seine Erklärung. */
export function RevealVisual({ v }: { v: Reveal }) {
  const [open, setOpen] = useState<boolean[]>(() => v.parts.map(() => false));
  const id = useId();
  const all = open.every(Boolean);
  const toggle = (i: number) => setOpen((o) => o.map((x, k) => (k === i ? !x : x)));
  return (
    <figure className={`visual reveal reveal-${v.layout}`} aria-labelledby={`${id}-cap`}>
      {v.intro && <p className="reveal-intro">{v.intro}</p>}
      <ul className="reveal-parts">
        {v.parts.map((p, i) => (
          <li key={i} className={`reveal-part${open[i] ? ' is-open' : ''}`}>
            <button type="button" aria-expanded={open[i]} aria-controls={`${id}-p${i}`} onClick={() => toggle(i)}>
              <span className="reveal-label">{p.label}</span>
              <span className="reveal-mark" aria-hidden="true" />
            </button>
            <div id={`${id}-p${i}`} className="reveal-detail" hidden={!open[i]}>
              <p>{p.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="reveal-actions">
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(v.parts.map(() => !all))}>
          {all ? 'Alle zudecken' : 'Alle aufdecken'}
        </button>
        <span className="reveal-count" aria-live="polite">
          {open.filter(Boolean).length} von {v.parts.length} aufgedeckt
        </span>
      </div>
      <figcaption id={`${id}-cap`}>
        {v.title} <span className="visual-hint">Bereiche antippen zum Aufdecken</span>
      </figcaption>
    </figure>
  );
}
