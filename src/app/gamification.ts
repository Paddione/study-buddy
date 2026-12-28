import { PASS_THRESHOLD } from '../schema/package';

/**
 * Gamification als reine Ableitung aus dem vorhandenen Fortschritt.
 * Persistente XP zählen Bestleistungen (Farm-sicher), Tages-XP zählt heutige Aktivität.
 * Gespeichert wird nur das Tagesziel (siehe store.ts) — kein Ledger, keine Migration.
 */

export interface GamifyQuizAttempt {
  date: string;
  score: number;
  correct: number;
  total: number;
}
export interface GamifyQuizState {
  attempts: GamifyQuizAttempt[];
  best: number;
}
export interface GamifyExerciseState {
  status: string;
  updatedAt: string;
}
export interface GamifyCardState {
  box: number;
  reviewedAt: string;
}
export interface GamifyExamState {
  phase: string;
  startedAt: string;
  submittedAt?: string;
}
export interface GamifySettings {
  dailyXpGoal: number;
}

export interface GamifyInput {
  quizzes: Record<string, GamifyQuizState>;
  exercises: Record<string, GamifyExerciseState>;
  cards: Record<string, GamifyCardState>;
  exams: Record<string, GamifyExamState>;
  opened: Record<string, { at: string }>;
  mistakes: Record<string, { updatedAt: string }>;
  passedChapterIds: string[];
  coreChapterIds: string[];
  chapterCount: number;
  /** lokaler Tag als YYYY-MM-DD (todayIso) */
  today: string;
}

export const XP_QUIZ_CORRECT = 10;
export const XP_QUIZ_PASS_BONUS = 50;
export const XP_EXERCISE_SOLVED = 15;
export const XP_CARD_MASTERED = 5;
export const XP_EXAM_DONE = 100;
export const XP_REVIEW_CORRECT = 5;
/** Session-Punkte für eine richtige Antwort im Review (Anzeige, keine Ableitung). */
export const REVIEW_XP = XP_REVIEW_CORRECT;

export const DEFAULT_DAILY_GOAL = 100;
export const DAILY_GOAL_OPTIONS = [50, 100, 200, 300] as const;

export function normalizeDailyGoal(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_DAILY_GOAL;
  return Math.min(500, Math.max(10, Math.round(n)));
}

/** YYYY-MM-DD bleibt; Zeitstempel werden auf den lokalen Kalendertag abgebildet. */
export function dayKeyOf(value: string | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + delta));
  return date.toISOString().slice(0, 10);
}

export function xpForLevel(level: number): number {
  return 100 * level * (level - 1) / 2;
}

export function titleForLevel(level: number): string {
  if (level >= 10) return 'Großmeister';
  if (level >= 8) return 'Meister';
  if (level >= 6) return 'Experte';
  if (level >= 4) return 'Kenner';
  if (level >= 2) return 'Schüler';
  return 'Lehrling';
}

/** Farb-Band des Avatars (1–5), nie Farbe allein — Levelzahl steht immer als Text daneben. */
export function levelBand(level: number): number {
  return Math.min(5, Math.max(1, Math.ceil(level / 2)));
}

export interface LevelInfo {
  level: number;
  into: number;
  span: number;
  nextAt: number;
  ratio: number;
}

export function levelForXp(xp: number): LevelInfo {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  const nextAt = xpForLevel(level + 1);
  const span = nextAt - base;
  return { level, into: xp - base, span, nextAt, ratio: span > 0 ? Math.min(1, (xp - base) / span) : 1 };
}

/** Combo-Multiplikator für die laufende Serie richtiger Antworten (Serie inklusive dieser Antwort). */
export function comboMultiplier(consecutiveCorrect: number): number {
  if (consecutiveCorrect >= 5) return 3;
  if (consecutiveCorrect >= 3) return 2;
  return 1;
}

export function sessionQuizXp(correct: boolean, consecutiveCorrectIncl: number): number {
  return correct ? XP_QUIZ_CORRECT * comboMultiplier(consecutiveCorrectIncl) : 0;
}

export interface Badge {
  id: string;
  name: string;
  hint: string;
  unlocked: boolean;
}

export interface Gamification {
  xp: number;
  bySource: { quiz: number; exercises: number; cards: number; exams: number };
  level: number;
  title: string;
  levelBand: number;
  intoLevel: number;
  spanToNext: number;
  nextLevelAt: number;
  levelRatio: number;
  streak: number;
  longestStreak: number;
  activityDays: string[];
  todayXp: number;
  todayBySource: { quiz: number; exercises: number; cards: number; exams: number };
  badges: Badge[];
  stats: {
    passedCount: number;
    chapterCount: number;
    solved: number;
    masteredCards: number;
    corePassed: number;
    coreTotal: number;
    examsDone: number;
    perfectQuiz: boolean;
  };
}

function bestAttempt(state: GamifyQuizState | undefined): GamifyQuizAttempt | null {
  if (!state?.attempts?.length) return null;
  return state.attempts.reduce((a, b) => (b.score > a.score || (b.score === a.score && b.correct > a.correct) ? b : a));
}

function activityDaySet(input: GamifyInput): Set<string> {
  const days = new Set<string>();
  const add = (v: string | undefined) => {
    const k = dayKeyOf(v);
    if (k) days.add(k);
  };
  for (const q of Object.values(input.quizzes)) for (const a of q.attempts) add(a.date);
  for (const e of Object.values(input.exercises)) add(e.updatedAt);
  for (const c of Object.values(input.cards)) add(c.reviewedAt);
  for (const m of Object.values(input.mistakes)) add(m.updatedAt);
  for (const x of Object.values(input.exams)) {
    add(x.startedAt);
    add(x.submittedAt);
  }
  for (const o of Object.values(input.opened)) add(o.at);
  return days;
}

function streaks(days: Set<string>, today: string): { streak: number; longest: number } {
  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const d of sorted) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let end = '';
  if (days.has(today)) end = today;
  else if (days.has(shiftDay(today, -1))) end = shiftDay(today, -1);
  let streak = 0;
  while (end && days.has(end)) {
    streak++;
    end = shiftDay(end, -1);
  }
  return { streak, longest };
}

interface BadgeRule {
  id: string;
  name: string;
  hint: string;
  test: (s: Gamification['stats'], streak: number) => boolean;
}

const BADGE_RULES: BadgeRule[] = [
  { id: 'erster-sieg', name: 'Erster Sieg', hint: 'Bestehe dein erstes Kapitel.', test: (s) => s.passedCount >= 1 },
  { id: 'halbe-reise', name: 'Halbe Reise', hint: 'Bestehe die Hälfte aller Kapitel.', test: (s) => s.chapterCount > 0 && s.passedCount * 2 >= s.chapterCount },
  { id: 'modul-held', name: 'Modul-Held', hint: 'Bestehe alle Kapitel des Pakets.', test: (s) => s.chapterCount > 0 && s.passedCount >= s.chapterCount },
  { id: 'perfektes-quiz', name: 'Perfektes Quiz', hint: 'Schaffe eine Wissensabfrage mit 100 %.', test: (s) => s.perfectQuiz },
  { id: 'uebungen-10', name: '10 Übungen gelöst', hint: 'Löse 10 Übungen.', test: (s) => s.solved >= 10 },
  { id: 'uebungen-50', name: 'Übungsprofi', hint: 'Löse 50 Übungen.', test: (s) => s.solved >= 50 },
  { id: 'serie-7', name: '7-Tage-Serie', hint: 'Lerne 7 Tage hintereinander.', test: (_s, streak) => streak >= 7 },
  { id: 'serie-30', name: '30-Tage-Serie', hint: 'Lerne 30 Tage hintereinander.', test: (_s, streak) => streak >= 30 },
  { id: 'fest-im-kopf', name: 'Fest im Kopf', hint: 'Bringe 20 Karten in Fach 4 oder 5.', test: (s) => s.masteredCards >= 20 },
  { id: 'kernthemen', name: 'Kernthemen-Meister', hint: 'Bestehe alle Kapitel mit Kernthemen.', test: (s) => s.coreTotal > 0 && s.corePassed >= s.coreTotal },
  { id: 'probeklausur', name: 'Probeklausur geschafft', hint: 'Schließe eine Probeklausur ab.', test: (s) => s.examsDone >= 1 },
];

export function deriveGamification(input: GamifyInput): Gamification {
  let quiz = 0;
  let perfectQuiz = false;
  for (const state of Object.values(input.quizzes)) {
    const best = bestAttempt(state);
    if (!best) continue;
    quiz += best.correct * XP_QUIZ_CORRECT + (best.score >= PASS_THRESHOLD ? XP_QUIZ_PASS_BONUS : 0);
    if (best.total > 0 && best.score >= 1) perfectQuiz = true;
  }
  const solved = Object.values(input.exercises).filter((e) => e.status === 'geloest').length;
  const masteredCards = Object.values(input.cards).filter((c) => c.box >= 4).length;
  const examsDone = Object.values(input.exams).filter((x) => x.phase === 'fertig').length;
  const bySource = {
    quiz,
    exercises: solved * XP_EXERCISE_SOLVED,
    cards: masteredCards * XP_CARD_MASTERED,
    exams: examsDone * XP_EXAM_DONE,
  };
  const xp = bySource.quiz + bySource.exercises + bySource.cards + bySource.exams;
  const level = levelForXp(xp);

  const days = activityDaySet(input);
  const { streak, longest } = streaks(days, input.today);

  const today = input.today;
  let todayQuiz = 0;
  for (const state of Object.values(input.quizzes)) {
    for (const a of state.attempts) {
      if (dayKeyOf(a.date) !== today) continue;
      todayQuiz += a.correct * XP_QUIZ_CORRECT + (a.score >= PASS_THRESHOLD ? XP_QUIZ_PASS_BONUS : 0);
    }
  }
  const todayExercises =
    Object.values(input.exercises).filter((e) => e.status === 'geloest' && dayKeyOf(e.updatedAt) === today).length * XP_EXERCISE_SOLVED;
  const todayCards =
    Object.values(input.cards).filter((c) => c.box >= 2 && dayKeyOf(c.reviewedAt) === today).length * XP_CARD_MASTERED;
  const todayExams = Object.values(input.exams).filter(
    (x) => x.phase === 'fertig' && dayKeyOf(x.submittedAt ?? x.startedAt) === today,
  ).length * XP_EXAM_DONE;
  const todayBySource = { quiz: todayQuiz, exercises: todayExercises, cards: todayCards, exams: todayExams };

  const passed = new Set(input.passedChapterIds);
  const stats: Gamification['stats'] = {
    passedCount: passed.size,
    chapterCount: input.chapterCount,
    solved,
    masteredCards,
    corePassed: input.coreChapterIds.filter((id) => passed.has(id)).length,
    coreTotal: input.coreChapterIds.length,
    examsDone,
    perfectQuiz,
  };
  const badges = BADGE_RULES.map((r) => ({ id: r.id, name: r.name, hint: r.hint, unlocked: r.test(stats, streak) }));

  return {
    xp,
    bySource,
    level: level.level,
    title: titleForLevel(level.level),
    levelBand: levelBand(level.level),
    intoLevel: level.into,
    spanToNext: level.span,
    nextLevelAt: level.nextAt,
    levelRatio: level.ratio,
    streak,
    longestStreak: longest,
    activityDays: [...days].sort(),
    todayXp: todayQuiz + todayExercises + todayCards + todayExams,
    todayBySource,
    badges,
    stats,
  };
}

/** Neu freigeschaltete Badges zwischen zwei Ableitungen (für Toasts während der Session). */
export function newlyUnlocked(before: Badge[], after: Badge[]): Badge[] {
  const was = new Set(before.filter((b) => b.unlocked).map((b) => b.id));
  return after.filter((b) => b.unlocked && !was.has(b.id));
}
