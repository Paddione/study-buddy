/**
 * Probeklausur: Zusammenstellung nach Kernthemen und Bewertung. Reine Funktionen.
 * Anteil je Kernthema proportional zur Zahl seiner Kapitel, Kapitel ohne Kernthema mit Restanteil.
 */

export type ExamLength = 'kurz' | 'normal' | 'lang';
export const EXAM_LENGTHS: Record<ExamLength, number> = { kurz: 30, normal: 60, lang: 90 };

export const QUESTION_SHARE = 0.7;
export const MINUTES_PER_QUESTION = 1.5;
export const MINUTES_PER_EXERCISE = 6;
/** Punkte entsprechen dem Zeitbedarf: eine Übung wiegt so viel wie vier Fragen. */
export const QUESTION_POINTS = 1;
export const EXERCISE_POINTS = 4;
/** Anteil für Kapitel ohne Kernthema, falls es solche gibt. */
export const REST_SHARE = 0.1;

export type SelfGrade = 'voll' | 'teilweise' | 'nicht';
export const GRADE_FACTOR: Record<SelfGrade, number> = { voll: 1, teilweise: 0.5, nicht: 0 };

export interface ExamChapter {
  id: string;
  coreTopics: string[];
}

export type ExamItem =
  | { kind: 'question'; key: string; chapterId: string; questionId: string; topic: string | null }
  | { kind: 'exercise'; key: string; chapterId: string; exerciseId: string; topic: string | null };

const avgMinutes = QUESTION_SHARE * MINUTES_PER_QUESTION + (1 - QUESTION_SHARE) * MINUTES_PER_EXERCISE;

/** Zahl der Elemente, die in `minutes` passen. */
export function examSize(minutes: number): { total: number; questions: number; exercises: number } {
  const total = Math.max(1, Math.floor(minutes / avgMinutes + 1e-9));
  const questions = Math.round(total * QUESTION_SHARE);
  return { total, questions, exercises: total - questions };
}

export function estimatedMinutes(items: Pick<ExamItem, 'kind'>[]): number {
  return items.reduce((a, i) => a + (i.kind === 'question' ? MINUTES_PER_QUESTION : MINUTES_PER_EXERCISE), 0);
}

/** Deterministischer Zufall (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Verteilt `n` nach Gewichten (Verfahren des größten Rests, bei Gleichstand frühere Einträge zuerst). */
export function allocate<K>(n: number, weights: [K, number][]): Map<K, number> {
  const sum = weights.reduce((a, [, w]) => a + w, 0);
  const out = new Map<K, number>(weights.map(([k]) => [k, 0]));
  if (sum <= 0 || n <= 0) return out;
  const exact = weights.map(([k, w], i) => ({ k, i, q: (n * w) / sum }));
  for (const e of exact) out.set(e.k, Math.floor(e.q));
  let left = n - exact.reduce((a, e) => a + Math.floor(e.q), 0);
  for (const e of [...exact].sort((a, b) => b.q - Math.floor(b.q) - (a.q - Math.floor(a.q)) || a.i - b.i)) {
    if (left-- <= 0) break;
    out.set(e.k, out.get(e.k)! + 1);
  }
  return out;
}

/** Themengewichte: Kernthema = Zahl seiner Kapitel, `null` = Kapitel ohne Kernthema (Restanteil). */
export function topicWeights(chapters: ExamChapter[]): [string | null, number][] {
  const counts = new Map<string, number>();
  for (const c of chapters) for (const t of c.coreTopics) counts.set(t, (counts.get(t) ?? 0) + 1);
  const weights: [string | null, number][] = [...counts.entries()];
  const sum = weights.reduce((a, [, w]) => a + w, 0);
  if (chapters.some((c) => !c.coreTopics.length)) weights.push([null, sum ? (sum * REST_SHARE) / (1 - REST_SHARE) : 1]);
  return weights;
}

export interface ExamInput {
  minutes: number;
  seed: number;
  chapters: ExamChapter[];
  questions: { chapterId: string; questionId: string }[];
  /** nur Übungen mit Musterlösung und Kapitel */
  exercises: { chapterId: string; exerciseId: string }[];
}

export function buildExam(input: ExamInput): ExamItem[] {
  const rand = rng(input.seed);
  const size = examSize(input.minutes);
  const weights = topicWeights(input.chapters);
  const byId = new Map(input.chapters.map((c) => [c.id, c]));
  const inTopic = (chapterId: string, topic: string | null) => {
    const c = byId.get(chapterId);
    return !!c && (topic === null ? c.coreTopics.length === 0 : c.coreTopics.includes(topic));
  };
  const firstTopic = (chapterId: string) => byId.get(chapterId)?.coreTopics[0] ?? null;

  const draw = <T extends { chapterId: string }>(pool: T[], n: number, make: (x: T, topic: string | null) => ExamItem): ExamItem[] => {
    const used = new Set<T>();
    const out: ExamItem[] = [];
    const shuffled = shuffle(pool, rand);
    for (const [topic, k] of allocate(n, weights)) {
      for (const x of shuffled) {
        if (out.length >= n || out.filter((o) => o.topic === topic).length >= k) break;
        if (!used.has(x) && inTopic(x.chapterId, topic)) {
          used.add(x);
          out.push(make(x, topic));
        }
      }
    }
    // Fehlmengen einzelner Themen aus dem übrigen Bestand auffüllen
    for (const x of shuffled) {
      if (out.length >= n) break;
      if (!used.has(x) && byId.has(x.chapterId)) {
        used.add(x);
        out.push(make(x, firstTopic(x.chapterId)));
      }
    }
    return shuffle(out, rand);
  };

  const questions = draw(input.questions, size.questions, (x, topic) => ({ kind: 'question', key: `q:${x.chapterId}#${x.questionId}`, chapterId: x.chapterId, questionId: x.questionId, topic }));
  const exercises = draw(input.exercises, size.exercises, (x, topic) => ({ kind: 'exercise', key: `e:${x.exerciseId}`, chapterId: x.chapterId, exerciseId: x.exerciseId, topic }));
  return [...questions, ...exercises];
}

export interface Outcome {
  /** Frage: automatisch bewertet */
  correct?: boolean;
  /** Übung: Selbstbewertung */
  grade?: SelfGrade;
}

export interface TopicResult {
  topic: string | null;
  points: number;
  max: number;
  ratio: number;
  /** Kapitel, in denen Punkte verloren gingen, mit verlorenen Punkten, absteigend */
  weakChapters: { chapterId: string; lost: number }[];
}

export interface ExamResult {
  points: number;
  max: number;
  ratio: number;
  questions: { correct: number; total: number };
  exercises: { points: number; max: number };
  byTopic: TopicResult[];
}

export function itemPoints(item: Pick<ExamItem, 'kind'>, o: Outcome | undefined): { points: number; max: number } {
  if (item.kind === 'question') return { points: o?.correct ? QUESTION_POINTS : 0, max: QUESTION_POINTS };
  return { points: EXERCISE_POINTS * GRADE_FACTOR[o?.grade ?? 'nicht'], max: EXERCISE_POINTS };
}

export function gradeExam(items: ExamItem[], outcomes: Record<string, Outcome>): ExamResult {
  const topics = new Map<string | null, { points: number; max: number; lost: Map<string, number> }>();
  let points = 0;
  let max = 0;
  let qCorrect = 0;
  let qTotal = 0;
  let ePoints = 0;
  let eMax = 0;
  for (const item of items) {
    const p = itemPoints(item, outcomes[item.key]);
    points += p.points;
    max += p.max;
    if (item.kind === 'question') {
      qTotal++;
      if (p.points > 0) qCorrect++;
    } else {
      ePoints += p.points;
      eMax += p.max;
    }
    const t = topics.get(item.topic) ?? { points: 0, max: 0, lost: new Map<string, number>() };
    t.points += p.points;
    t.max += p.max;
    if (p.points < p.max) t.lost.set(item.chapterId, (t.lost.get(item.chapterId) ?? 0) + p.max - p.points);
    topics.set(item.topic, t);
  }
  const byTopic = [...topics.entries()]
    .map(([topic, t]) => ({
      topic,
      points: t.points,
      max: t.max,
      ratio: t.max ? t.points / t.max : 0,
      weakChapters: [...t.lost.entries()].map(([chapterId, lost]) => ({ chapterId, lost })).sort((a, b) => b.lost - a.lost),
    }))
    .sort((a, b) => a.ratio - b.ratio || b.max - a.max);
  return { points, max, ratio: max ? points / max : 0, questions: { correct: qCorrect, total: qTotal }, exercises: { points: ePoints, max: eMax }, byTopic };
}
