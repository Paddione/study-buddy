import type { PlanItem, PlanTier, TierOption } from '../../planner/planner';
import { hours } from '../format';
import { href } from '../router';

export const TIER_INFO: Record<PlanTier, { name: string; level: number; scope: string }> = {
  mindest: { name: 'Mindestplan', level: 1, scope: 'Nur Kapitel mit Kernthema: Erklärung, Merkkarten, Quiz und Selbstüberprüfung, kurze Wiederholung.' },
  ausreichend: { name: 'Ausreichender Plan', level: 2, scope: 'Alle Kapitel mit Erklärung und Quiz, Studientext für Kernthemen, alle Selbstüberprüfungen, Wiederholung.' },
  voll: { name: 'Vollumfänglicher Plan', level: 3, scope: 'Alle Kapitel mit Studientext, alle Original-Übungen, Probeklausur und volle Wiederholung.' },
};

const num = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });

export function itemLabel(i: PlanItem): string {
  return i.kind === 'learn' ? 'Lernen' : i.kind === 'review' ? 'Wiederholen' : 'Probeklausur schreiben';
}

export function itemHref(i: PlanItem): string {
  return i.kind === 'exam' ? href('probeklausur') : href('kapitel', i.chapterId);
}

/** Stufensymbol: ein bis drei gefüllte Balken, wie eine Signalstärke. */
function TierSymbol({ level }: { level: number }) {
  return (
    <svg className="tier-symbol" viewBox="0 0 24 20" width="24" height="20" aria-hidden="true" focusable="false">
      {[0, 1, 2].map((n) => (
        <rect key={n} x={n * 8 + 1} y={14 - n * 6} width="6" height={6 + n * 6} rx="1" className={n < level ? 'on' : 'off'} />
      ))}
    </svg>
  );
}

/**
 * Drei Planstufen als Ampel: Farbe, Name und Symbol, dazu Stundenbedarf und die gewählte Stufe.
 * `budget` = eingestellte Stunden pro Woche.
 */
export function TierLadder({ options, chosen, budget, compact = false }: { options: TierOption[]; chosen: PlanTier | null; budget: number; compact?: boolean }) {
  return (
    <ol className={`tiers${compact ? ' tiers-compact' : ''}`} aria-label="Planstufen">
      {options.map((o) => {
        const info = TIER_INFO[o.tier];
        const isChosen = o.tier === chosen;
        const missing = Math.max(0, Math.round((o.weeklyHours - budget) * 10) / 10);
        return (
          <li key={o.tier} className={`tier tier-${o.tier}${isChosen ? ' tier-chosen' : ''}`} aria-current={isChosen ? 'true' : undefined} data-tier={o.tier}>
            <p className="tier-name">
              <TierSymbol level={info.level} />
              <span>{info.name}</span>
            </p>
            <p className="tier-state">{isChosen ? 'Dein Plan' : o.fits ? 'Passt ins Budget' : `Fehlen ${num(missing)} h pro Woche`}</p>
            <p className="tier-hours">
              <strong>{hours(o.hours)}</strong> gesamt, {num(o.weeklyHours)} h pro Woche
            </p>
            {!compact && <p className="tier-scope">{info.scope}</p>}
          </li>
        );
      })}
    </ol>
  );
}
