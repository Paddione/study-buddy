import type { ReactNode } from 'react';

/**
 * Merkkarte mit Vorder- und Rückseite, die sich in 3D dreht. Die Rückseite wird erst beim Umdrehen
 * gefüllt, die jeweils verdeckte Seite ist für Screenreader ausgeblendet. Der Name der Schaltfläche ist
 * der sichtbare Text plus `hint`, damit Sprachsteuerung sie über das Gelesene findet. Ohne `onFlip` ist die Karte
 * nur Anzeige (Wiederholung, dort dreht ein eigener Knopf).
 */
export function Flashcard({ flipped, front, back, onFlip, hint, className = '' }: { flipped: boolean; front: ReactNode; back: ReactNode; onFlip?: () => void; hint?: string; className?: string }) {
  const inner = (
    <span className="flash-inner">
      <span className="flash-face flash-front" aria-hidden={flipped || undefined}>
        {front}
      </span>
      <span className="flash-face flash-back" aria-hidden={!flipped || undefined}>
        {flipped && back}
      </span>
    </span>
  );
  const cls = `flashcard${flipped ? ' flipped' : ''}${className ? ` ${className}` : ''}`;
  return onFlip ? (
    <button type="button" className={cls} onClick={onFlip}>
      {inner}
      {hint && <span className="sr-only">, {hint}</span>}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
