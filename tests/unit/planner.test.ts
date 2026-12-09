import { describe, expect, it } from 'vitest';
import { buildPlan, chapterEffort, nextItem, PlanError, studyDates, type PlanChapter } from '../../src/planner/planner.js';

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
