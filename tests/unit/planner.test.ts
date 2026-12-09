import { describe, expect, it } from 'vitest';
import { buildPlan, chapterEffort, EXAM_HOURS, nextItem, PlanError, planTiers, readingTempo, studyDates, tierNeed, TIERS, WORDS_PER_HOUR, type PlanChapter } from '../../src/planner/planner.js';

const chapters: PlanChapter[] = [
  { id: 'H1-K1', title: 'Einstieg', wordCount: 3000, exerciseCount: 6, coreTopics: [] },
  { id: 'H1-K2', title: 'Firewalls', wordCount: 3000, exerciseCount: 6, coreTopics: ['Firewalls'] },
  { id: 'H1-K3', title: 'Kryptografie', wordCount: 5000, exerciseCount: 10, coreTopics: ['Kryptografie'] },
  { id: 'H2-K1', title: 'IDS', wordCount: 4000, exerciseCount: 8, coreTopics: [] },
];

const base = { today: '2027-01-04', examDate: '2027-02-15', hoursPerWeek: 6, chapters };

const learned = (plan: ReturnType<typeof buildPlan>, id: string) =>
  plan.days.flatMap((d) => d.items).filter((i) => i.kind === 'learn' && i.chapterId === id).reduce((a, i) => a + i.hours, 0);

describe('buildPlan', () => {
  it('plant alle Kapitel vor dem Klausurdatum vollständig ein', () => {
    const plan = buildPlan(base);
    for (const c of chapters) expect(learned(plan, c.id)).toBeCloseTo(chapterEffort(c), 1);
    expect(plan.days.every((d) => d.date < base.examDate && d.date >= base.today)).toBe(true);
    const hoursPerDay = plan.hoursPerDay;
    for (const d of plan.days) expect(d.items.reduce((a, i) => a + i.hours, 0)).toBeLessThanOrEqual(hoursPerDay + 0.05);
  });

  it('gewichtet Kapitel mit Kernthema stärker', () => {
    const [plain, core] = chapters;
    expect(chapterEffort(core)).toBeGreaterThan(chapterEffort(plain));
    const plan = buildPlan(base);
    expect(learned(plan, 'H1-K2')).toBeGreaterThan(learned(plan, 'H1-K1'));
  });

  it('reserviert einen Wiederholungsblock am Ende, schwache Kapitel zuerst', () => {
    const plan = buildPlan({ ...base, scores: { 'H2-K1': 0.4, 'H1-K1': 0.9, 'H1-K2': 0.95, 'H1-K3': 0.9 } });
    const last = plan.days[plan.days.length - 1];
    expect(last.items.every((i) => i.kind === 'review')).toBe(true);
    const firstReview = plan.days.flatMap((d) => d.items).find((i) => i.kind === 'review');
    expect(firstReview?.chapterId).toBe('H2-K1');
    expect(plan.reviewHours).toBeGreaterThan(0);
    const learnDates = plan.days.filter((d) => d.items.some((i) => i.kind === 'learn')).map((d) => d.date);
    const reviewDates = plan.days.filter((d) => d.items.some((i) => i.kind === 'review')).map((d) => d.date);
    expect(learnDates[learnDates.length - 1] < reviewDates[0]).toBe(true);
  });

  it('plant nach erledigten Kapiteln neu', () => {
    const plan = buildPlan({ ...base, today: '2027-01-18', done: ['H1-K1', 'H1-K2'] });
    const ids = new Set(plan.days.flatMap((d) => d.items).filter((i) => i.kind === 'learn').map((i) => i.chapterId));
    expect(ids).toEqual(new Set(['H1-K3', 'H2-K1']));
    expect(plan.days[0].date).toBe('2027-01-18');
    expect(nextItem(plan, '2027-01-18')?.item.chapterId).toBe('H1-K3');
  });

  it('meldet ein zu kleines Zeitbudget mit nötigen Stunden', () => {
    expect(() => buildPlan({ ...base, hoursPerWeek: 1 })).toThrow(PlanError);
    expect(() => buildPlan({ ...base, hoursPerWeek: 1 })).toThrow(/Zeitbudget reicht nicht: .* h nötig/);
    expect(() => buildPlan({ ...base, examDate: '2027-01-04' })).toThrow(/kein Lerntag/);
  });

  it('berücksichtigt nur gewählte Lerntage', () => {
    const dates = studyDates('2027-01-04', '2027-01-11', [6, 0]);
    expect(dates).toEqual(['2027-01-09', '2027-01-10']);
  });
});

describe('Planstufen', () => {
  const tiered: PlanChapter[] = chapters.map((c, i) => ({ ...c, selfcheckCount: 2 + (i % 2) }));
  const input = { ...base, chapters: tiered, hasExam: true };
  const need = (hoursPerWeek: number) => TIERS.map((t) => tierNeed({ ...input, hoursPerWeek }, t));

  it('steigert den Aufwand von Mindest über ausreichend zu vollumfänglich streng', () => {
    const [min, enough, full] = need(6);
    expect(min.hours).toBeLessThan(enough.hours);
    expect(enough.hours).toBeLessThan(full.hours);
    for (const c of tiered) {
      if (c.coreTopics.length) expect(chapterEffort(c, 'mindest')).toBeLessThan(chapterEffort(c, 'ausreichend'));
      expect(chapterEffort(c, 'ausreichend')).toBeLessThan(chapterEffort(c, 'voll'));
    }
    expect(min.weeklyHours).toBeLessThan(enough.weeklyHours);
    expect(enough.weeklyHours).toBeLessThan(full.weeklyHours);
  });

  it('plant im Mindestplan nur Kapitel mit Kernthema', () => {
    const plan = buildPlan({ ...input, hoursPerWeek: 20, tier: 'mindest' });
    const ids = new Set(plan.days.flatMap((d) => d.items).filter((i) => i.kind !== 'exam').map((i) => i.chapterId));
    expect(ids).toEqual(new Set(['H1-K2', 'H1-K3']));
    expect(need(6)[0].chapterCount).toBe(2);
    expect(plan.days.flatMap((d) => d.items).some((i) => i.kind === 'exam')).toBe(false);
  });

  it('wählt die höchste Stufe, die ins Budget passt', () => {
    const [min, enough, full] = need(6);
    expect(planTiers({ ...input, hoursPerWeek: full.weeklyHours + 0.5 }).chosen).toBe('voll');
    expect(planTiers({ ...input, hoursPerWeek: (enough.weeklyHours + full.weeklyHours) / 2 }).chosen).toBe('ausreichend');
    const low = planTiers({ ...input, hoursPerWeek: (min.weeklyHours + enough.weeklyHours) / 2 });
    expect(low.chosen).toBe('mindest');
    expect(low.plan.tier).toBe('mindest');
    expect(low.options.map((o) => o.fits)).toEqual([true, false, false]);
  });

  it('meldet einen Fehler nur, wenn nicht einmal der Mindestplan passt', () => {
    const [min] = need(6);
    expect(() => planTiers({ ...input, hoursPerWeek: min.weeklyHours })).not.toThrow();
    expect(() => planTiers({ ...input, hoursPerWeek: min.weeklyHours * 0.5 })).toThrow(/Zeitbudget reicht nicht/);
  });

  it('plant im vollumfänglichen Plan die Probeklausur vor der Wiederholung ein', () => {
    const plan = planTiers({ ...input, hoursPerWeek: 30 }).plan;
    const items = plan.days.flatMap((d) => d.items);
    const exam = items.filter((i) => i.kind === 'exam');
    expect(exam.reduce((a, i) => a + i.hours, 0)).toBeCloseTo(EXAM_HOURS, 2);
    expect(items.findIndex((i) => i.kind === 'exam')).toBe(items.findIndex((i) => i.kind !== 'learn'));
  });
});

describe('Lesetempo', () => {
  const ch = (wordCount: number, seconds: number, done = true) => ({ wordCount, seconds, done });

  it('nutzt die Annahme, bis zwei abgeschlossene Kapitel gemessen sind', () => {
    expect(readingTempo(1000, [])).toEqual({ assumed: 1000, measured: null, basis: 0, effective: 1000 });
    expect(readingTempo(1000, [ch(3000, 3600), ch(4000, 3600, false), ch(2000, 30)])).toMatchObject({ measured: null, basis: 1, effective: 1000 });
  });

  it('ersetzt die Annahme ab zwei Kapiteln durch das gemessene Tempo', () => {
    const t = readingTempo(1000, [ch(2000, 3600), ch(1000, 1800)]);
    expect(t).toEqual({ assumed: 1000, measured: 2000, basis: 2, effective: 2000 });
    expect(chapterEffort(chapters[2], 'voll', t.effective)).toBeLessThan(chapterEffort(chapters[2], 'voll', WORDS_PER_HOUR));
    const slow = buildPlan({ ...base, hoursPerWeek: 20, wordsPerHour: 500 });
    const fast = buildPlan({ ...base, hoursPerWeek: 20, wordsPerHour: t.effective });
    expect(fast.learnHours).toBeLessThan(slow.learnHours);
  });
});
