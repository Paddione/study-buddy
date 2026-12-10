import type { CSSProperties } from 'react';

const SPARKS = 12;

/** Dezenter Funkenkranz für Meilensteine; rein dekorativ, bei reduzierter Bewegung unsichtbar. */
export function Celebrate() {
  return (
    <span className="celebrate" aria-hidden="true">
      {Array.from({ length: SPARKS }, (_, k) => (
        <i key={k} style={{ '--k': k } as CSSProperties} />
      ))}
    </span>
  );
}
