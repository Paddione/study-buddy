/**
 * Lernplan: verteilt offene Kapitel gleichmäßig auf die Lerntage bis zur Klausur und
 * reserviert am Ende Wiederholungstage. Kapitel mit Kernthema bekommen mehr Zeit.
 * Drei Stufen (Mindest, ausreichend, vollumfänglich) unterscheiden sich im Umfang;
 * `planTiers` wählt die höchste Stufe, die ins Zeitbudget passt.
 * Reine Funktionen: Neuplanung = erneuter Aufruf mit aktuellem Datum und erledigten Kapiteln.
 */

export type PlanTier = 'mindest' | 'ausreichend' | 'voll';
export const TIERS: PlanTier[] = ['mindest', 'ausreichend', 'voll'];

export interface PlanChapter {
  id: string;
  title: string;
  wordCount: number;
  exerciseCount: number;
  /** davon Aufgaben zur Selbstüberprüfung */
  selfcheckCount?: number;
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
  /** Umfang des Plans, Standard vollumfänglich */
  tier?: PlanTier;
  /** Lesetempo für den Studientext, Standard `WORDS_PER_HOUR` */
  wordsPerHour?: number;
  /** Probeklausur verfügbar: im vollumfänglichen Plan als eigener Termin eingeplant */
  hasExam?: boolean;
}

export interface PlanItem {
  kind: 'learn' | 'review' | 'exam';
  chapterId: string;
  title: string;
  hours: number;
}

export interface PlanDay {
  date: string;
  items: PlanItem[];
}

export interface Plan {
  tier: PlanTier;
  days: PlanDay[];
  learnHours: number;
  reviewHours: number;
  availableHours: number;
  hoursPerDay: number;
  examHours: number;
}

export class PlanError extends Error {}

export const WORDS_PER_HOUR = 1000;
export const HOURS_PER_EXERCISE = 0.15;
export const QUIZ_HOURS = 0.25;
export const CORE_TOPIC_FACTOR = 1.3;
export const REVIEW_SHARE = 0.2;
/** Erklärung und Merkkarten eines Kapitels */
export const EXPLANATION_HOURS = 0.5;
/** Probeklausur (60 min) mit Selbstbewertung */
export const EXAM_HOURS = 1.5;
export const TIER_REVIEW_SHARE: Record<PlanTier, number> = { mindest: 0.1, ausreichend: 0.15, voll: REVIEW_SHARE };
const DEFAULT_DAYS = [1, 2, 3, 4, 5, 6];

const round = (h: number) => Math.round(h * 100) / 100;
const isCore = (c: PlanChapter) => c.coreTopics.length > 0;

/** Kapitel, die eine Stufe umfasst: der Mindestplan nur Kapitel mit Kernthema. */
export function tierChapters(chapters: PlanChapter[], tier: PlanTier): PlanChapter[] {
  return tier === 'mindest' ? chapters.filter(isCore) : chapters;
}

/**
 * Geschätzter Lernaufwand eines Kapitels in Stunden je Stufe.
 * - mindest: Erklärung, Merkkarten, Quiz, Selbstüberprüfung
 * - ausreichend: Erklärung, Quiz, alle Selbstüberprüfungen, Studientext nur bei Kernthema
 * - voll: Studientext, Erklärung, Quiz, alle Übungen
 */
export function chapterEffort(c: PlanChapter, tier: PlanTier = 'voll', wordsPerHour = WORDS_PER_HOUR): number {
  const text = c.wordCount / wordsPerHour;
  const selfcheck = (c.selfcheckCount ?? 0) * HOURS_PER_EXERCISE;
  const base =
    tier === 'voll'
      ? text + EXPLANATION_HOURS + QUIZ_HOURS + c.exerciseCount * HOURS_PER_EXERCISE
      : tier === 'ausreichend'
        ? EXPLANATION_HOURS + QUIZ_HOURS + selfcheck + (isCore(c) ? text : 0)
        : EXPLANATION_HOURS + QUIZ_HOURS + selfcheck;
  return round(base * (isCore(c) ? CORE_TOPIC_FACTOR : 1));
}

/** Nötige Stunden pro Woche für `hours` bei den gegebenen Lerntagen (auf 0,1 h aufgerundet). */
function weeklyNeed(hours: number, dateCount: number, studyDayCount: number): number {
  return Math.ceil(((hours / dateCount) * studyDayCount - 1e-9) * 10) / 10;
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

  const tier = input.tier ?? 'voll';
  const wph = input.wordsPerHour && input.wordsPerHour > 0 ? input.wordsPerHour : WORDS_PER_HOUR;
  const scope = tierChapters(input.chapters, tier);
  const done = new Set(input.done ?? []);
  const open = scope.filter((c) => !done.has(c.id));
  const efforts = new Map(open.map((c) => [c.id, chapterEffort(c, tier, wph)]));
  const learnHours = round([...efforts.values()].reduce((a, b) => a + b, 0));
  const totalEffort = scope.reduce((a, c) => a + chapterEffort(c, tier, wph), 0);
  const examHours = tier === 'voll' && input.hasExam ? EXAM_HOURS : 0;
  const reviewHours = round(Math.max(hoursPerDay, TIER_REVIEW_SHARE[tier] * totalEffort) + examHours);
  const reviewDayCount = Math.max(1, Math.ceil(reviewHours / hoursPerDay - 1e-9));
  const learnDayCount = dates.length - reviewDayCount;

  if (learnHours + reviewHours > availableHours + 1e-6 || (open.length && learnDayCount < 1)) {
    const needWeekly = weeklyNeed(learnHours + reviewHours, dates.length, studyDays.length);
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

  // Wiederholungsphase: Probeklausur zuerst, dann schwächste Kapitel, dann Kernthemen, dann Rest
  const scores = input.scores ?? {};
  const reviewOrder = [...scope].sort((a, b) => {
    const sa = scores[a.id] ?? 0;
    const sb = scores[b.id] ?? 0;
    if (sa !== sb) return sa - sb;
    return Number(b.coreTopics.length > 0) - Number(a.coreTopics.length > 0);
  });
  const reviewDays = days.slice(days.length - reviewDayCount);
  const perDay = reviewHours / reviewDayCount;
  const perItem = Math.max(0.5, (perDay - examHours / reviewDayCount) / Math.max(1, Math.ceil(reviewOrder.length / reviewDayCount)));
  let ri = 0;
  let examLeft = examHours;
  for (const day of reviewDays) {
    let left = perDay;
    if (examLeft > 1e-6) {
      const h = Math.min(examLeft, left);
      day.items.push({ kind: 'exam', chapterId: '', title: 'Probeklausur', hours: round(h) });
      examLeft -= h;
      left -= h;
    }
    while (left > 1e-6 && reviewOrder.length) {
      const c = reviewOrder[ri % reviewOrder.length];
      const h = Math.min(perItem, left);
      day.items.push({ kind: 'review', chapterId: c.id, title: c.title, hours: round(h) });
      left -= h;
      ri++;
    }
  }

  return { tier, days, learnHours, reviewHours, availableHours, hoursPerDay: round(hoursPerDay), examHours };
}

export interface TierOption {
  tier: PlanTier;
  /** Lernen + Wiederholung (+ Probeklausur) in Stunden */
  hours: number;
  /** nötige Stunden pro Woche */
  weeklyHours: number;
  fits: boolean;
  chapterCount: number;
}

export interface TierPlan {
  options: TierOption[];
  chosen: PlanTier;
  plan: Plan;
}

/** Bedarf einer Stufe, unabhängig davon, ob sie ins Budget passt. */
export function tierNeed(input: PlanInput, tier: PlanTier): TierOption {
  const studyDays = input.studyDays?.length ? input.studyDays : DEFAULT_DAYS;
  const dates = studyDates(input.today, input.examDate, studyDays);
  if (!dates.length) throw new PlanError('Bis zur Klausur bleibt kein Lerntag. Klausurdatum oder Lerntage prüfen.');
  const wph = input.wordsPerHour && input.wordsPerHour > 0 ? input.wordsPerHour : WORDS_PER_HOUR;
  const scope = tierChapters(input.chapters, tier);
  const done = new Set(input.done ?? []);
  const learn = scope.filter((c) => !done.has(c.id)).reduce((a, c) => a + chapterEffort(c, tier, wph), 0);
  const total = scope.reduce((a, c) => a + chapterEffort(c, tier, wph), 0);
  const hoursPerDay = input.hoursPerWeek > 0 ? input.hoursPerWeek / studyDays.length : 0;
  const review = Math.max(hoursPerDay, TIER_REVIEW_SHARE[tier] * total) + (tier === 'voll' && input.hasExam ? EXAM_HOURS : 0);
  const hours = round(learn + review);
  let fits = true;
  try {
    buildPlan({ ...input, tier });
  } catch (e) {
    if (!(e instanceof PlanError)) throw e;
    fits = false;
  }
  return { tier, hours, weeklyHours: weeklyNeed(hours, dates.length, studyDays.length), fits, chapterCount: scope.length };
}

/**
 * Plant die höchste Stufe, die ins Zeitbudget passt, und liefert den Bedarf aller Stufen.
 * Wirft `PlanError` nur, wenn nicht einmal der Mindestplan passt.
 */
export function planTiers(input: PlanInput): TierPlan {
  if (!(input.hoursPerWeek > 0)) throw new PlanError('Stunden pro Woche müssen größer als 0 sein');
  const options = TIERS.map((t) => tierNeed(input, t));
  const chosen = [...options].reverse().find((o) => o.fits)?.tier;
  if (!chosen) buildPlan({ ...input, tier: 'mindest' });
  return { options, chosen: chosen!, plan: buildPlan({ ...input, tier: chosen! }) };
}

/* ---------- Kalibrierung des Lesetempos ---------- */

export const MIN_CALIBRATION_CHAPTERS = 2;
/** Kapitelzeit, ab der ein abgeschlossenes Kapitel in die Messung eingeht */
export const MIN_CHAPTER_SECONDS = 60;
export const TEMPO_RANGE: [number, number] = [150, 6000];

export interface TempoChapter {
  wordCount: number;
  /** gemessene aktive Zeit in der Kapitelansicht */
  seconds: number;
  /** Kapitel abgeschlossen (Quiz bestanden) */
  done: boolean;
}

export interface Tempo {
  assumed: number;
  /** gemessenes Tempo, sobald genug abgeschlossene Kapitel vorliegen */
  measured: number | null;
  /** abgeschlossene Kapitel mit Messung */
  basis: number;
  /** Tempo, mit dem geplant wird */
  effective: number;
}

/** Ab zwei abgeschlossenen, gemessenen Kapiteln ersetzt das gemessene Lesetempo die Annahme. */
export function readingTempo(assumed: number, chapters: TempoChapter[]): Tempo {
  const base = assumed > 0 ? assumed : WORDS_PER_HOUR;
  const used = chapters.filter((c) => c.done && c.seconds >= MIN_CHAPTER_SECONDS && c.wordCount > 0);
  if (used.length < MIN_CALIBRATION_CHAPTERS) return { assumed: base, measured: null, basis: used.length, effective: base };
  const words = used.reduce((a, c) => a + c.wordCount, 0);
  const hours = used.reduce((a, c) => a + c.seconds, 0) / 3600;
  const measured = Math.round(Math.min(TEMPO_RANGE[1], Math.max(TEMPO_RANGE[0], words / hours)));
  return { assumed: base, measured, basis: used.length, effective: measured };
}

/** Nächster offener Plan-Eintrag ab `today`. */
export function nextItem(plan: Plan, today: string): { date: string; item: PlanItem } | null {
  for (const d of plan.days) {
    if (d.date < today) continue;
    if (d.items.length) return { date: d.date, item: d.items[0] };
  }
  return null;
}
