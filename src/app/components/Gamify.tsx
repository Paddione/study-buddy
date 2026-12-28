import { useEffect, useRef, useState } from 'react';
import { dailyTierLabel, newlyUnlocked, type Badge } from '../gamification';
import { pacingLabel } from '../../planner/pacing';
import { useApp } from '../state';

/** Avatar-Emblem: Schild mit Levelzahl, Farbklasse je Levelband. Rein dekorativ — die Zahl steht daneben als Text. */
export function AvatarMark({ level, band, size = 40 }: { level: number; band: number; size?: number }) {
  return (
    <svg className={`avatar-mark avatar-band-${band}`} width={size} height={size * 1.1} viewBox="0 0 40 44" aria-hidden="true" focusable="false">
      <path d="M20 2 L36 6 V20 C36 30 29 37.5 20 42 C11 37.5 4 30 4 20 V6 Z" />
      <text x="20" y="28" textAnchor="middle">
        {level}
      </text>
    </svg>
  );
}

/** Serien-Flamme als Inline-SVG (kein Emoji). */
export function FlameMark({ size = 16 }: { size?: number }) {
  return (
    <svg className="flame-mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2c.8 3.8-2.2 5.2-2.2 8a4.2 4.2 0 0 0 8.4 0c0-1.1-.5-2.1-1.1-3.1C19 9 20.5 11 20.5 13.5a8.5 8.5 0 1 1-17 0C3.5 9 6.7 6.8 8.6 4.7c.2 1.8 1 2.8 1.9 3.4C10.3 5.6 10.8 3.7 12 2z" />
    </svg>
  );
}

/** Uhr-Symbol für den Zeitplan (kein Emoji). */
export function ClockMark({ size = 16 }: { size?: number }) {
  return (
    <svg className="clock-mark" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function meter(ratio: number, extraClass = '') {
  return (
    <span className={`meter ${extraClass}`} aria-hidden="true">
      <span className="meter-fill" style={{ transform: `scaleX(${Math.min(1, Math.max(0, ratio))})` }} />
    </span>
  );
}

/** Spielstand in der Sidebar: immer sichtbar, ohne den Inhalt zu verdecken. */
export function GamifyHud() {
  const { gamify, dailyXpGoal, pacing } = useApp();
  const dayNoun = gamify.streak === 1 ? 'Tag' : 'Tage';
  return (
    <section className="gamify-hud" aria-label="Spielstand">
      <div className="hud-main">
        <AvatarMark level={gamify.level} band={gamify.levelBand} />
        <div className="hud-levels">
          <p className="hud-level">
            <strong data-testid="hud-level">Level {gamify.level}</strong> <span className="hud-title">{gamify.title}</span>
          </p>
          <p className="hud-xp" data-testid="hud-xp">
            {gamify.xp} XP
          </p>
        </div>
      </div>
      <p className="hud-row">
        <FlameMark />{' '}
        <span data-testid="hud-streak">
          <span className="sr-only">Lernserie: </span>
          {gamify.streak} {dayNoun}
        </span>
      </p>
      <div className="hud-daily">
        <span data-testid="hud-daily">
          Tagesziel {gamify.todayXp}/{dailyXpGoal} XP
          {gamify.todayTier === 'extra' || gamify.todayTier === 'unstoppable' ? ` · ${dailyTierLabel(gamify.todayTier)}` : ''}
        </span>
        {meter(dailyXpGoal > 0 ? gamify.todayXp / dailyXpGoal : 0, 'hud-meter')}
      </div>
      <p className={`hud-row pacing pacing-${pacing.state}`}>
        <ClockMark />{' '}
        <span data-testid="hud-pacing">
          <span className="sr-only">Zeitplan: </span>
          {pacingLabel(pacing)}
        </span>
      </p>
    </section>
  );
}

interface Toast {
  key: number;
  name: string;
  hint: string;
}

/** Toasts für Badges, die während der Session neu freigeschaltet werden. Altbestand bleibt still. */
export function BadgeWatcher() {
  const { gamify } = useApp();
  const prev = useRef<Badge[] | null>(null);
  const seq = useRef(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    if (prev.current === null) {
      prev.current = gamify.badges;
      return;
    }
    const fresh = newlyUnlocked(prev.current, gamify.badges);
    prev.current = gamify.badges;
    if (!fresh.length) return;
    const items = fresh.map((b) => ({ key: ++seq.current, name: b.name, hint: b.hint }));
    setToasts((t) => [...t, ...items].slice(-3));
    for (const item of items) {
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.key !== item.key)), 7000);
    }
  }, [gamify.badges]);

  if (!toasts.length) return null;
  return (
    <div className="badge-toasts">
      {toasts.map((t) => (
        <p key={t.key} className="badge-toast" role="status" data-testid="badge-toast">
          <strong>Badge freigeschaltet: {t.name}</strong>
          <span>{t.hint}</span>
        </p>
      ))}
    </div>
  );
}

function BadgeIcon({ unlocked }: { unlocked: boolean }) {
  return unlocked ? (
    <svg className="badge-icon is-unlocked" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" />
      <path d="M7 12.5 L10.5 16 L17 8.5" fill="none" />
    </svg>
  ) : (
    <svg className="badge-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" />
    </svg>
  );
}

/** Badge-Regal: Freigeschaltete und gesperrte Auszeichnungen mit Name und Hinweis als Text. */
export function BadgeShelf() {
  const { gamify } = useApp();
  const unlocked = gamify.badges.filter((b) => b.unlocked).length;
  return (
    <section className="badge-shelf" aria-labelledby="badges-h">
      <h2 id="badges-h">Badges</h2>
      <p className="badge-count" data-testid="badge-count">
        {unlocked} von {gamify.badges.length} freigeschaltet
      </p>
      <ul className="badge-list">
        {gamify.badges.map((b) => (
          <li key={b.id} className={`badge-item${b.unlocked ? ' is-unlocked' : ''}`} data-testid={`badge-${b.id}`}>
            <BadgeIcon unlocked={b.unlocked} />
            <span className="badge-text">
              <strong>{b.name}</strong>
              <span className="badge-hint">{b.hint}</span>
              <span className="sr-only">{b.unlocked ? 'Freigeschaltet' : 'Noch gesperrt'}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export { meter as GamifyMeter };
