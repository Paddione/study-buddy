import { describe, expect, it } from 'vitest';
import { pacingLabel, pacingStatus } from '../../src/planner/pacing';

const TODAY = '2026-12-28';

describe('Zeitplan-Status', () => {
  it('ohne Klausurdatum: kein Plan', () => {
    const p = pacingStatus({ today: TODAY, examDate: null, firstActivityDay: '2026-12-20', totalNeedHours: 100, remainingNeedHours: 50 });
    expect(p.state).toBe('no-plan');
    expect(pacingLabel(p)).toBe('Kein Klausurdatum');
  });

  it('Klausur heute oder vorbei', () => {
    const today = pacingStatus({ today: TODAY, examDate: TODAY, firstActivityDay: '2026-12-01', totalNeedHours: 100, remainingNeedHours: 40 });
    expect(today.state).toBe('exam-passed');
    expect(today.daysLeft).toBe(0);
    expect(pacingLabel(today)).toBe('Klausur ist heute');
    const past = pacingStatus({ today: TODAY, examDate: '2026-12-27', firstActivityDay: '2026-12-01', totalNeedHours: 100, remainingNeedHours: 40 });
    expect(past.state).toBe('exam-passed');
    expect(pacingLabel(past)).toBe('Klausur war vor 1 Tag');
  });

  it('keine Aktivität bisher: im Zeitplan (nichts verstrichen)', () => {
    const p = pacingStatus({ today: TODAY, examDate: '2027-01-30', firstActivityDay: null, totalNeedHours: 100, remainingNeedHours: 100 });
    expect(p.state).toBe('on-track');
    expect(p.expectedFrac).toBe(0);
    expect(p.daysLeft).toBe(33);
  });

  it('Kapitel gleich am ersten Tag bestanden: voraus', () => {
    const p = pacingStatus({ today: TODAY, examDate: '2027-01-25', firstActivityDay: TODAY, totalNeedHours: 100, remainingNeedHours: 50 });
    expect(p.state).toBe('ahead');
    expect(p.doneFrac).toBeCloseTo(0.5);
    expect(p.daysDelta).toBe(14); // 28 Tage Horizont × 0,5
    expect(pacingLabel(p)).toBe('14 Tage voraus');
  });

  it('Aktivität vor 7 Tagen, nichts geschafft: zurück', () => {
    const p = pacingStatus({ today: TODAY, examDate: '2027-01-25', firstActivityDay: '2026-12-21', totalNeedHours: 100, remainingNeedHours: 100 });
    expect(p.state).toBe('behind');
    expect(p.expectedFrac).toBeCloseTo(0.2); // 7 von 35 Tagen
    expect(p.daysDelta).toBe(-7);
    expect(pacingLabel(p)).toBe('7 Tage hinter dem Plan');
  });

  it('Band ±2 Tage zählt als im Zeitplan', () => {
    // Horizont 10 Tage, Hälfte vergangen (erwartet 50 %): 60 % geschafft → +1 Tag
    const ahead1 = pacingStatus({ today: '2027-01-05', examDate: '2027-01-10', firstActivityDay: '2026-12-31', totalNeedHours: 100, remainingNeedHours: 40 });
    expect(ahead1.state).toBe('on-track');
    expect(pacingLabel(ahead1)).toBe('Im Zeitplan');
    const behind1 = pacingStatus({ today: '2027-01-05', examDate: '2027-01-10', firstActivityDay: '2026-12-31', totalNeedHours: 100, remainingNeedHours: 60 });
    expect(behind1.state).toBe('on-track');
    // 80 % geschafft → +3 Tage
    const ahead3 = pacingStatus({ today: '2027-01-05', examDate: '2027-01-10', firstActivityDay: '2026-12-31', totalNeedHours: 100, remainingNeedHours: 20 });
    expect(ahead3.state).toBe('ahead');
    expect(ahead3.daysDelta).toBe(3);
  });

  it('Anteile werden geklemmt (Rest > Gesamt → 0 % geschafft)', () => {
    const p = pacingStatus({ today: TODAY, examDate: '2027-01-30', firstActivityDay: TODAY, totalNeedHours: 50, remainingNeedHours: 80 });
    expect(p.doneFrac).toBe(0);
    const done = pacingStatus({ today: TODAY, examDate: '2027-01-30', firstActivityDay: TODAY, totalNeedHours: 0, remainingNeedHours: 0 });
    expect(done.doneFrac).toBe(1);
  });
});
