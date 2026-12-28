import { describe, expect, it } from 'vitest';
import {
  comboMultiplier,
  dailyTier,
  dailyTierLabel,
  dayKeyOf,
  deriveGamification,
  levelForXp,
  normalizeDailyGoal,
  sessionQuizXp,
  titleForLevel,
  xpForLevel,
  type GamifyInput,
} from '../../src/app/gamification';

const TODAY = '2026-12-28';

function input(patch: Partial<GamifyInput> = {}): GamifyInput {
  return {
    quizzes: {},
    exercises: {},
    cards: {},
    exams: {},
    opened: {},
    mistakes: {},
    passedChapterIds: [],
    coreChapterIds: [],
    chapterCount: 4,
    today: TODAY,
    dailyGoal: 100,
    ...patch,
  };
}

const attempt = (correct: number, total = 8, date = '2026-12-28T10:00:00.000Z') => ({
  date,
  correct,
  total,
  score: total ? correct / total : 0,
});

const runOfDays = (n: number, end = TODAY): string[] => {
  const out: string[] = [];
  const d = new Date(`${end}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return out;
};

describe('Gamification-Ableitung', () => {
  it('leerer Stand: 0 XP, Level 1, keine Serie, keine Badges', () => {
    const g = deriveGamification(input());
    expect(g.xp).toBe(0);
    expect(g.level).toBe(1);
    expect(g.title).toBe('Lehrling');
    expect(g.streak).toBe(0);
    expect(g.todayXp).toBe(0);
    expect(g.badges.every((b) => !b.unlocked)).toBe(true);
    expect(g.badges.length).toBeGreaterThanOrEqual(10);
  });

  it('Quiz-XP zählt nur den Bestwert (kein Farm durch Wiederholen)', () => {
    const g = deriveGamification(
      input({ quizzes: { K1: { attempts: [attempt(3), attempt(5), attempt(4)], best: 0.625 } } }),
    );
    expect(g.bySource.quiz).toBe(50); // 5 richtige × 10, kein Bonus (62,5 % < 80 %)
  });

  it('Bestanden-Bonus und kumulative Quellen', () => {
    const g = deriveGamification(
      input({
        quizzes: { K1: { attempts: [attempt(7)], best: 0.875 } },
        exercises: {
          E1: { status: 'geloest', updatedAt: '2026-12-27T10:00:00.000Z' },
          E2: { status: 'geloest', updatedAt: '2026-12-27T10:00:00.000Z' },
          E3: { status: 'versucht', updatedAt: '2026-12-27T10:00:00.000Z' },
        },
        cards: {
          'ex:E1#0': { box: 4, reviewedAt: '2026-12-20' },
          'ex:E2#0': { box: 5, reviewedAt: '2026-12-20' },
          'ex:E3#0': { box: 2, reviewedAt: '2026-12-20' },
        },
        exams: { X1: { phase: 'fertig', startedAt: '2026-12-20T10:00:00.000Z', submittedAt: '2026-12-20T11:00:00.000Z' } },
        passedChapterIds: ['K1'],
      }),
    );
    expect(g.bySource.quiz).toBe(120); // 7×10 + 50 Bonus
    expect(g.bySource.exercises).toBe(30);
    expect(g.bySource.cards).toBe(10);
    expect(g.bySource.exams).toBe(100);
    expect(g.xp).toBe(260);
    expect(g.stats.solved).toBe(2);
    expect(g.stats.masteredCards).toBe(2);
  });

  it('Level-Schwellen und -Titel an den Grenzen', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(300);
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(99).level).toBe(1);
    expect(levelForXp(100).level).toBe(2);
    expect(levelForXp(299).into).toBe(199);
    expect(levelForXp(300).level).toBe(3);
    expect(titleForLevel(1)).toBe('Lehrling');
    expect(titleForLevel(4)).toBe('Kenner');
    expect(titleForLevel(6)).toBe('Experte');
    expect(titleForLevel(8)).toBe('Meister');
    expect(titleForLevel(10)).toBe('Großmeister');
    expect(levelForXp(100).ratio).toBe(0);
    expect(levelForXp(200).ratio).toBeCloseTo(0.5);
  });

  it('Serie: heute zählt, gestern hält sie, Lücke bricht sie', () => {
    const opened = Object.fromEntries(runOfDays(3).map((d, i) => [`K${i}`, { at: d }]));
    expect(deriveGamification(input({ opened })).streak).toBe(3);
    // nur bis gestern: Serie lebt noch (heute noch nichts getan)
    const untilYesterday = Object.fromEntries(runOfDays(2, '2026-12-27').map((d, i) => [`K${i}`, { at: d }]));
    expect(deriveGamification(input({ opened: untilYesterday })).streak).toBe(2);
    // Lücke gestern und heute: Serie weg, längste Serie bleibt
    const gapped = deriveGamification(input({ opened: { K1: { at: '2026-12-25' }, K2: { at: '2026-12-24' } } }));
    expect(gapped.streak).toBe(0);
    expect(gapped.longestStreak).toBe(2);
    // Zukunftstage verlängern die heutige Serie nicht
    const future = deriveGamification(input({ opened: { K1: { at: TODAY }, K2: { at: '2026-12-29' } } }));
    expect(future.streak).toBe(1);
  });

  it('Tages-XP zählt nur datierte Ereignisse von heute', () => {
    const g = deriveGamification(
      input({
        quizzes: {
          K1: { attempts: [attempt(6, 8, '2026-12-28T10:00:00.000Z'), attempt(8, 8, '2026-12-27T10:00:00.000Z')], best: 1 },
        },
        exercises: {
          E1: { status: 'geloest', updatedAt: '2026-12-28T09:00:00.000Z' },
          E2: { status: 'geloest', updatedAt: '2026-12-27T09:00:00.000Z' },
          E3: { status: 'versucht', updatedAt: '2026-12-28T09:00:00.000Z' },
        },
        cards: {
          'ex:E1#0': { box: 3, reviewedAt: TODAY },
          'ex:E2#0': { box: 1, reviewedAt: TODAY },
          'ex:E3#0': { box: 4, reviewedAt: '2026-12-27' },
        },
        exams: { X1: { phase: 'fertig', startedAt: '2026-12-28T08:00:00.000Z', submittedAt: '2026-12-28T09:00:00.000Z' } },
      }),
    );
    // Quiz heute 6×10 (75 % kein Bonus) + Übung 15 + Karte 5 + Probeklausur 100
    expect(g.todayXp).toBe(180);
    expect(g.todayBySource).toEqual({ quiz: 60, exercises: 15, cards: 5, exams: 100 });
  });

  it('jedes Badge schaltet einzeln', () => {
    const locked = (g: ReturnType<typeof deriveGamification>, id: string) => g.badges.find((b) => b.id === id)?.unlocked;
    const base = deriveGamification(input());
    for (const b of base.badges) expect(b.unlocked, b.id).toBe(false);

    expect(locked(deriveGamification(input({ passedChapterIds: ['K1'] })), 'erster-sieg')).toBe(true);
    expect(locked(deriveGamification(input({ passedChapterIds: ['K1', 'K2'] })), 'halbe-reise')).toBe(true);
    expect(locked(deriveGamification(input({ passedChapterIds: ['K1', 'K2'], chapterCount: 4 })), 'modul-held')).toBe(false);
    expect(locked(deriveGamification(input({ passedChapterIds: ['K1', 'K2', 'K3', 'K4'] })), 'modul-held')).toBe(true);
    expect(locked(deriveGamification(input({ quizzes: { K1: { attempts: [attempt(8)], best: 1 } } })), 'perfektes-quiz')).toBe(true);
    expect(locked(deriveGamification(input({ quizzes: { K1: { attempts: [attempt(7)], best: 0.875 } } })), 'perfektes-quiz')).toBe(false);

    const solved = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`E${i}`, { status: 'geloest', updatedAt: '2026-12-20T10:00:00.000Z' }]));
    expect(locked(deriveGamification(input({ exercises: solved(10) })), 'uebungen-10')).toBe(true);
    expect(locked(deriveGamification(input({ exercises: solved(49) })), 'uebungen-50')).toBe(false);
    expect(locked(deriveGamification(input({ exercises: solved(50) })), 'uebungen-50')).toBe(true);

    const streakOpened = (n: number) => Object.fromEntries(runOfDays(n).map((d, i) => [`K${i}`, { at: d }]));
    expect(locked(deriveGamification(input({ opened: streakOpened(7) })), 'serie-7')).toBe(true);
    expect(locked(deriveGamification(input({ opened: streakOpened(29) })), 'serie-30')).toBe(false);
    expect(locked(deriveGamification(input({ opened: streakOpened(30) })), 'serie-30')).toBe(true);

    const mastered = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`ex:E1#${i}`, { box: 4, reviewedAt: '2026-12-20' }]));
    expect(locked(deriveGamification(input({ cards: mastered(20) })), 'fest-im-kopf')).toBe(true);
    expect(locked(deriveGamification(input({ cards: mastered(19) })), 'fest-im-kopf')).toBe(false);

    expect(locked(deriveGamification(input({ coreChapterIds: ['K1', 'K2'], passedChapterIds: ['K1'] })), 'kernthemen')).toBe(false);
    expect(locked(deriveGamification(input({ coreChapterIds: ['K1', 'K2'], passedChapterIds: ['K1', 'K2'] })), 'kernthemen')).toBe(true);
    expect(locked(deriveGamification(input({ exams: { X1: { phase: 'fertig', startedAt: '2026-12-20T10:00:00.000Z' } } })), 'probeklausur')).toBe(true);
    expect(locked(deriveGamification(input({ exams: { X1: { phase: 'laeuft', startedAt: '2026-12-20T10:00:00.000Z' } } })), 'probeklausur')).toBe(false);
  });

  it('Combo und Session-XP', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(2)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(4)).toBe(2);
    expect(comboMultiplier(5)).toBe(3);
    expect(sessionQuizXp(true, 1)).toBe(10);
    expect(sessionQuizXp(true, 3)).toBe(20);
    expect(sessionQuizXp(true, 6)).toBe(30);
    expect(sessionQuizXp(false, 6)).toBe(0);
  });

  it('dayKeyOf: Tag bleibt, Zeitstempel wird lokaler Tag', () => {
    expect(dayKeyOf('2026-12-28')).toBe('2026-12-28');
    const local = new Date(2026, 11, 28, 23, 30);
    expect(dayKeyOf(local.toISOString())).toBe('2026-12-28');
    expect(dayKeyOf('')).toBe('');
  });

  it('Bonus-Staffel: 150 % gibt +25, 200 % gibt +50, kumulativ je Tag', () => {
    const g = deriveGamification(
      input({
        quizzes: {
          K1: {
            attempts: [
              attempt(8, 8, '2026-12-26T10:00:00.000Z'),
              attempt(8, 8, '2026-12-26T12:00:00.000Z'), // Tagessumme 260 → +50
              attempt(7, 8, '2026-12-25T10:00:00.000Z'),
              attempt(3, 8, '2026-12-25T12:00:00.000Z'), // Tagessumme 150 → +25
            ],
            best: 1,
          },
        },
      }),
    );
    expect(g.bySource.bonus).toBe(75);
    expect(g.stats.over150Days).toBe(2);
    expect(g.stats.over200Days).toBe(1);
    expect(g.stats.bestDayXp).toBe(260);
    expect(g.badges.find((b) => b.id === 'extra-meile')?.unlocked).toBe(true);
    expect(g.badges.find((b) => b.id === 'unaufhaltsam')?.unlocked).toBe(true);
    // persistente Quiz-XP bleiben beim Bestwert (130), Bonus kommt oben drauf
    expect(g.bySource.quiz).toBe(130);
    expect(g.xp).toBe(205);
  });

  it('kein Bonus unter 150 %, Stufe folgt dem heutigen Stand', () => {
    const under = deriveGamification(input({ quizzes: { K1: { attempts: [attempt(7)], best: 0.875 } } }));
    expect(under.bySource.bonus).toBe(0); // heute 120 XP < 150
    expect(under.todayTier).toBe('goal');
    const over = deriveGamification(
      input({ quizzes: { K1: { attempts: [attempt(8), attempt(3)], best: 1 } } }),
    );
    expect(over.todayXp).toBe(160); // 130 + 30 am selben Tag
    expect(over.todayTier).toBe('extra');
    expect(over.bySource.bonus).toBe(25);
  });

  it('Tages-Stufen und Labels an den Schwellen', () => {
    expect(dailyTier(0, 100)).toBe('none');
    expect(dailyTier(99, 100)).toBe('none');
    expect(dailyTier(100, 100)).toBe('goal');
    expect(dailyTier(149, 100)).toBe('goal');
    expect(dailyTier(150, 100)).toBe('extra');
    expect(dailyTier(199, 100)).toBe('extra');
    expect(dailyTier(200, 100)).toBe('unstoppable');
    expect(dailyTier(500, 0)).toBe('none');
    expect(dailyTierLabel('none')).toBe('');
    expect(dailyTierLabel('goal')).toBe('Tagesziel erreicht!');
    expect(dailyTierLabel('extra')).toBe('Extra-Meile!');
    expect(dailyTierLabel('unstoppable')).toBe('Unaufhaltsam!');
  });

  it('normalizeDailyGoal: Default und Grenzen', () => {
    expect(normalizeDailyGoal(undefined)).toBe(100);
    expect(normalizeDailyGoal(0)).toBe(100);
    expect(normalizeDailyGoal(Number.NaN)).toBe(100);
    expect(normalizeDailyGoal(50)).toBe(50);
    expect(normalizeDailyGoal(250)).toBe(250);
    expect(normalizeDailyGoal(99999)).toBe(500);
    expect(normalizeDailyGoal(3)).toBe(10);
  });
});
