/**
 * Messung der aktiven Lernzeit. Zeit zählt nur, solange eine Ansicht läuft, der Tab sichtbar ist
 * und die letzte Bedienung höchstens `idleMs` zurückliegt; Leerlauf darüber hinaus zählt nicht.
 * Ohne DOM-Bezug: Zeitquelle und Ereignisse kommen von außen.
 */

export const IDLE_LIMIT_MS = 5 * 60_000;
export const FLUSH_INTERVAL_MS = 15_000;

export type ActivityKind = 'kapitel' | 'quiz' | 'uebung';

export class ActiveTimer {
  private key: string | null = null;
  private visible = true;
  private lastActivity = 0;
  private counted = 0;
  private acc = new Map<string, number>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly idleMs = IDLE_LIMIT_MS,
  ) {}

  /** Bucht die Zeit seit dem letzten Abgleich, höchstens bis `idleMs` nach der letzten Bedienung. */
  private settle(): void {
    const t = this.now();
    if (this.key && this.visible) {
      const until = Math.min(t, this.lastActivity + this.idleMs);
      if (until > this.counted) this.acc.set(this.key, (this.acc.get(this.key) ?? 0) + until - this.counted);
    }
    this.counted = t;
  }

  start(key: string): void {
    this.settle();
    this.key = key;
    this.lastActivity = this.now();
  }

  stop(): void {
    this.settle();
    this.key = null;
  }

  activity(): void {
    this.settle();
    this.lastActivity = this.now();
  }

  /** Verborgener Tab zählt nicht; die Rückkehr gilt als Bedienung. */
  setVisible(visible: boolean): void {
    this.settle();
    this.visible = visible;
    if (visible) this.lastActivity = this.now();
  }

  /** Gesammelte Millisekunden je Schlüssel abholen und zurücksetzen. */
  take(): Record<string, number> {
    this.settle();
    const out = Object.fromEntries(this.acc);
    this.acc = new Map();
    return out;
  }
}

/** Schlüssel `<kapitel-id>|<art>` → Summe je Kapitel und Art in Sekunden. */
export function sumByChapter(prev: Record<string, Partial<Record<ActivityKind, number>>>, taken: Record<string, number>): Record<string, Partial<Record<ActivityKind, number>>> {
  const out: Record<string, Partial<Record<ActivityKind, number>>> = Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v }]));
  for (const [key, ms] of Object.entries(taken)) {
    const i = key.lastIndexOf('|');
    const chapterId = key.slice(0, i);
    const kind = key.slice(i + 1) as ActivityKind;
    const row = (out[chapterId] ??= {});
    row[kind] = (row[kind] ?? 0) + ms / 1000;
  }
  return out;
}

/** Periodischer Abgleich: übergibt die gesammelte Zeit alle `intervalMs` an `onFlush`. */
export function startFlushing(timer: ActiveTimer, onFlush: (taken: Record<string, number>) => void, intervalMs = FLUSH_INTERVAL_MS): () => void {
  const flush = () => {
    const taken = timer.take();
    if (Object.keys(taken).length) onFlush(taken);
  };
  const id = setInterval(flush, intervalMs);
  return () => {
    clearInterval(id);
    flush();
  };
}
