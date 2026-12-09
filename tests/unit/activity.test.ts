import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveTimer, IDLE_LIMIT_MS, startFlushing, sumByChapter } from '../../src/planner/activity.js';

const MIN = 60_000;

describe('Zeitmessung', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-10T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('zählt aktive Zeit und Leerlauf nur bis 5 Minuten nach der letzten Bedienung', () => {
    const t = new ActiveTimer();
    t.start('K1|kapitel');
    vi.advanceTimersByTime(3 * MIN);
    t.activity();
    vi.advanceTimersByTime(20 * MIN);
    expect(IDLE_LIMIT_MS).toBe(5 * MIN);
    expect(t.take()).toEqual({ 'K1|kapitel': 8 * MIN });
    // nach dem Leerlauf zählt erst die nächste Bedienung wieder
    vi.advanceTimersByTime(MIN);
    expect(t.take()).toEqual({});
    t.activity();
    vi.advanceTimersByTime(2 * MIN);
    expect(t.take()).toEqual({ 'K1|kapitel': 2 * MIN });
  });

  it('zählt nur bei sichtbarem Tab', () => {
    const t = new ActiveTimer();
    t.start('K1|quiz');
    vi.advanceTimersByTime(MIN);
    t.setVisible(false);
    vi.advanceTimersByTime(10 * MIN);
    t.setVisible(true);
    vi.advanceTimersByTime(2 * MIN);
    t.stop();
    vi.advanceTimersByTime(10 * MIN);
    expect(t.take()).toEqual({ 'K1|quiz': 3 * MIN });
  });

  it('summiert je Kapitel und Art, auch über periodische Abgleiche', () => {
    const t = new ActiveTimer();
    let totals = {};
    const stop = startFlushing(t, (taken) => (totals = sumByChapter(totals, taken)), 15_000);
    t.start('K1|kapitel');
    for (let i = 0; i < 8; i++) {
      vi.advanceTimersByTime(30_000);
      t.activity();
    }
    t.start('K1|quiz');
    vi.advanceTimersByTime(MIN);
    t.start('K2|kapitel');
    vi.advanceTimersByTime(MIN);
    t.stop();
    stop();
    expect(totals).toEqual({ K1: { kapitel: 240, quiz: 60 }, K2: { kapitel: 60 } });
  });
});
