/**
 * Lernplan: verteilt offene Kapitel gleichmäßig auf die Lerntage bis zur Klausur und
 * reserviert am Ende Wiederholungstage. Kapitel mit Kernthema bekommen mehr Zeit.
 * Reine Funktion: Neuplanung = erneuter Aufruf mit aktuellem Datum und erledigten Kapiteln.
 */

export interface PlanChapter {
  id: string;
  title: string;
  wordCount: number;
  exerciseCount: number;
  coreTopics: string[];
}

export interface PlanInput {
  today: string;
  examDate: string;
  hoursPerWeek: number;
  /** Wochentage 0 (So) … 6 (Sa), an denen gelernt wird */
  studyDays?: number[];
  chapters: PlanChapter[];
  /** bestandene Kapitel */
  done?: string[];
  /** letzte Quiz-Quote je Kapitel (0…1), schwache Kapitel werden zuerst wiederholt */
  scores?: Record<string, number>;
}

export interface PlanItem {
  kind: 'learn' | 'review';
  chapterId: string;
  title: string;
  hours: number;
}

export interface PlanDay {
  date: string;
  items: PlanItem[];
}

export interface Plan {
  days: PlanDay[];
  learnHours: number;
  reviewHours: number;
  availableHours: number;
  hoursPerDay: number;
}

export class PlanError extends Error {}

export const WORDS_PER_HOUR = 1000;
export const HOURS_PER_EXERCISE = 0.15;
export const QUIZ_HOURS = 0.25;
export const CORE_TOPIC_FACTOR = 1.3;
export const REVIEW_SHARE = 0.2;
const DEFAULT_DAYS = [1, 2, 3, 4, 5, 6];

const round = (h: number) => Math.round(h * 100) / 100;

/** Geschätzter Lernaufwand eines Kapitels in Stunden. */
export function chapterEffort(c: PlanChapter): number {
  const base = c.wordCount / WORDS_PER_HOUR + c.exerciseCount * HOURS_PER_EXERCISE + QUIZ_HOURS;
  return round(base * (c.coreTopics.length ? CORE_TOPIC_FACTOR : 1));
}

function parseDate(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new PlanError(`Ungültiges Datum: ${s}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function studyDates(today: string, examDate: string, studyDays: number[] = DEFAULT_DAYS): string[] {
  const start = parseDate(today);
  const end = parseDate(examDate);
  const out: string[] = [];
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (studyDays.includes(d.getUTCDay())) out.push(fmt(d));
  }
  return out;
}

export function buildPlan(input: PlanInput): Plan {
  if (!(input.hoursPerWeek > 0)) throw new PlanError('Stunden pro Woche müssen größer als 0 sein');
  const studyDays = input.studyDays?.length ? input.studyDays : DEFAULT_DAYS;
  const dates = studyDates(input.today, input.examDate, studyDays);
  if (!dates.length) throw new PlanError('Bis zur Klausur bleibt kein Lerntag. Klausurdatum oder Lerntage prüfen.');
  const hoursPerDay = input.hoursPerWeek / studyDays.length;
  const availableHours = round(dates.length * hoursPerDay);

  const done = new Set(input.done ?? []);
  const open = input.chapters.filter((c) => !done.has(c.id));
  const efforts = new Map(open.map((c) => [c.id, chapterEffort(c)]));
  const learnHours = round([...efforts.values()].reduce((a, b) => a + b, 0));
  const totalEffort = input.chapters.reduce((a, c) => a + chapterEffort(c), 0);
  const reviewHours = round(Math.max(hoursPerDay, REVIEW_SHARE * totalEffort));
  const reviewDayCount = Math.max(1, Math.ceil(reviewHours / hoursPerDay - 1e-9));
  const learnDayCount = dates.length - reviewDayCount;

  if (learnHours + reviewHours > availableHours + 1e-6 || (open.length && learnDayCount < 1)) {
    const needWeekly = Math.ceil(((learnHours + reviewHours) / dates.length) * studyDays.length * 10) / 10;
    throw new PlanError(
      `Zeitbudget reicht nicht: ${round(learnHours + reviewHours)} h nötig, ${availableHours} h verfügbar. ` +
        `Mindestens ${needWeekly} h pro Woche einplanen oder das Klausurdatum prüfen.`,
    );
  }

  const days: PlanDay[] = dates.map((date) => ({ date, items: [] }));

  // Lernphase: gleichmäßige Tageslast über alle Lerntage
  if (open.length) {
    const daily = learnHours / learnDayCount;
    let dayIdx = 0;
    let left = daily;
    for (const c of open) {
      let rest = efforts.get(c.id)!;
      while (rest > 1e-6) {
        if (left <= 1e-6) {
          dayIdx = Math.min(dayIdx + 1, learnDayCount - 1);
          left = daily;
        }
        const chunk = Math.min(rest, left);
        const items = days[dayIdx].items;
        const prev = items[items.length - 1];
        if (prev && prev.chapterId === c.id) prev.hours = round(prev.hours + chunk);
        else items.push({ kind: 'learn', chapterId: c.id, title: c.title, hours: round(chunk) });
        rest -= chunk;
        left -= chunk;
      }
    }
  }

  // Wiederholungsphase: schwächste Kapitel, dann Kernthemen, dann Rest
  const scores = input.scores ?? {};
  const reviewOrder = [...input.chapters].sort((a, b) => {
    const sa = scores[a.id] ?? 0;
    const sb = scores[b.id] ?? 0;
    if (sa !== sb) return sa - sb;
    return Number(b.coreTopics.length > 0) - Number(a.coreTopics.length > 0);
  });
  const reviewDays = days.slice(days.length - reviewDayCount);
  const perDay = reviewHours / reviewDayCount;
  const perItem = Math.max(0.5, perDay / Math.max(1, Math.ceil(reviewOrder.length / reviewDayCount)));
  let ri = 0;
  for (const day of reviewDays) {
    let left = perDay;
    while (left > 1e-6 && reviewOrder.length) {
      const c = reviewOrder[ri % reviewOrder.length];
      const h = Math.min(perItem, left);
      day.items.push({ kind: 'review', chapterId: c.id, title: c.title, hours: round(h) });
      left -= h;
      ri++;
    }
  }

  return { days, learnHours, reviewHours, availableHours, hoursPerDay: round(hoursPerDay) };
}

/** Nächster offener Plan-Eintrag ab `today`. */
export function nextItem(plan: Plan, today: string): { date: string; item: PlanItem } | null {
  for (const d of plan.days) {
    if (d.date < today) continue;
    if (d.items.length) return { date: d.date, item: d.items[0] };
  }
  return null;
}
