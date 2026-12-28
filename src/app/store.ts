import type { QuestionAnswer } from './exercise-answers';
import { openDB, type IDBPDatabase } from 'idb';
import { applyAnswer, mistakeKey, reviewCard as nextCardState, type CardState, type MistakeState } from '../review/review';

import type { ExamItem, ExamLength, Outcome, SelfGrade } from '../exam/exam';
import type { ActivityKind } from '../planner/activity';
import type { QuizAnswer } from './grading';
import type { GamifySettings } from './gamification';

/** Aktive Lernzeit eines Kapitels in Sekunden je Ansicht. */
export type ChapterTime = Partial<Record<ActivityKind, number>>;

export interface TempoSettings {
  /** angenommenes Lesetempo in Wörtern pro Stunde */
  wordsPerHour: number;
}

export type { CardState, MistakeState } from '../review/review';

/** Ein Probeklausur-Versuch. `phase`: läuft → bewerten (Selbstbewertung der Übungen) → fertig. */
export interface ExamAttempt {
  id: string;
  seed: number;
  length: ExamLength;
  minutes: number;
  startedAt: string;
  endsAt: string;
  items: ExamItem[];
  answers: Record<string, QuizAnswer>;
  texts: Record<string, string>;
  grades: Record<string, SelfGrade>;
  /** bei Abgabe festgehaltene Bewertung der Fragen und Übungen */
  outcomes: Record<string, Outcome>;
  phase: 'laeuft' | 'bewerten' | 'fertig';
  submittedAt?: string;
  timedOut?: boolean;
  score?: { points: number; max: number; ratio: number };
}

export type ExerciseStatus = 'offen' | 'versucht' | 'unsicher' | 'geloest';
export const STATUS_LABEL: Record<ExerciseStatus, string> = { offen: 'Offen', versucht: 'Versucht', unsicher: 'Unsicher', geloest: 'Gelöst' };

export interface ExerciseState {
  status: ExerciseStatus;
  answer: string;
  /** Antwort je interaktiver Frage der Übung (Index der Frage → Antwort), null = noch offen; Form siehe `exercise-answers.ts` */
  choices?: QuestionAnswer[];
  updatedAt: string;
}

export interface QuizAttempt {
  date: string;
  score: number;
  correct: number;
  total: number;
}

export interface QuizState {
  attempts: QuizAttempt[];
  best: number;
}

export interface PlanSettings {
  examDate: string;
  hoursPerWeek: number;
  studyDays: number[];
}

/** Version 2: zusätzlich Merkkarten-, Fehlerkorb- und Geöffnet-Einträge. Version 1 bleibt importierbar. */
export const EXPORT_VERSION = 2;
const IMPORTABLE_VERSIONS = [1, 2];

export interface ExportFile {
  format: 'study-buddy-progress';
  version: number;
  package: string;
  exportedAt: string;
  entries: Record<string, unknown>;
}

const DB_NAME = 'study-buddy';

function notify(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('study-buddy:store'));
}
let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('kv');
    },
  });
  return dbPromise;
}

const key = {
  settings: (pkg: string) => `${pkg}|settings`,
  exercise: (pkg: string, id: string) => `${pkg}|exercise|${id}`,
  quiz: (pkg: string, chapterId: string) => `${pkg}|quiz|${chapterId}`,
  opened: (pkg: string, chapterId: string) => `${pkg}|opened|${chapterId}`,
  card: (pkg: string, cardKey: string) => `${pkg}|card|${cardKey}`,
  mistake: (pkg: string, mistakeKey: string) => `${pkg}|mistake|${mistakeKey}`,
  exam: (pkg: string, id: string) => `${pkg}|exam|${id}`,
  time: (pkg: string, chapterId: string) => `${pkg}|time|${chapterId}`,
  tempo: (pkg: string) => `${pkg}|tempo`,
  gamify: (pkg: string) => `${pkg}|gamify`,
};

export interface OpenedState {
  at: string;
}

/** Alle Einträge eines Pakets, nach Art getrennt. */
export interface Snapshot {
  settings: PlanSettings | undefined;
  exercises: Record<string, ExerciseState>;
  quizzes: Record<string, QuizState>;
  opened: Record<string, OpenedState>;
  cards: Record<string, CardState>;
  mistakes: Record<string, MistakeState>;
  exams: Record<string, ExamAttempt>;
  times: Record<string, ChapterTime>;
  tempo: TempoSettings | undefined;
  /** nur das Tagesziel; XP/Level/Serien/Badges leitet gamification.ts aus dem Stand ab */
  gamify: GamifySettings | undefined;
}

function pick<T>(all: Record<string, unknown>, prefix: string): Record<string, T> {
  return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v as T]));
}

async function get<T>(k: string): Promise<T | undefined> {
  return (await (await db()).get('kv', k)) as T | undefined;
}

async function put(k: string, v: unknown): Promise<void> {
  await (await db()).put('kv', v, k);
  notify();
}


async function entries(pkg: string): Promise<Record<string, unknown>> {
  const d = await db();
  const range = IDBKeyRange.bound(`${pkg}|`, `${pkg}|￿`);
  const keys = (await d.getAllKeys('kv', range)) as string[];
  const values = await d.getAll('kv', range);
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
}

export interface AnswerResult {
  chapterId: string;
  questionId: string;
  correct: boolean;
}

export const store = {
  async snapshot(pkg: string): Promise<Snapshot> {
    const all = await entries(pkg);
    return {
      settings: all[key.settings(pkg)] as PlanSettings | undefined,
      exercises: pick(all, `${pkg}|exercise|`),
      quizzes: pick(all, `${pkg}|quiz|`),
      opened: pick(all, `${pkg}|opened|`),
      cards: pick(all, `${pkg}|card|`),
      mistakes: pick(all, `${pkg}|mistake|`),
      exams: pick(all, `${pkg}|exam|`),
      times: pick(all, `${pkg}|time|`),
      tempo: all[key.tempo(pkg)] as TempoSettings | undefined,
      gamify: all[key.gamify(pkg)] as GamifySettings | undefined,
    };
  },

  getSettings: (pkg: string) => get<PlanSettings>(key.settings(pkg)),
  setSettings: (pkg: string, s: PlanSettings) => put(key.settings(pkg), s),

  async getExercises(pkg: string): Promise<Record<string, ExerciseState>> {
    const all = await entries(pkg);
    const prefix = `${pkg}|exercise|`;
    return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v as ExerciseState]));
  },
  setExercise: (pkg: string, id: string, s: ExerciseState) => put(key.exercise(pkg, id), s),

  async getQuizzes(pkg: string): Promise<Record<string, QuizState>> {
    const all = await entries(pkg);
    const prefix = `${pkg}|quiz|`;
    return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v as QuizState]));
  },
  async addQuizAttempt(pkg: string, chapterId: string, attempt: QuizAttempt): Promise<QuizState> {
    const prev = (await get<QuizState>(key.quiz(pkg, chapterId))) ?? { attempts: [], best: 0 };
    const next = { attempts: [...prev.attempts, attempt], best: Math.max(prev.best, attempt.score) };
    await put(key.quiz(pkg, chapterId), next);
    return next;
  },

  /** Merkt sich das erste Öffnen eines Kapitels; ab dann sind seine Übungsfragen im Karteikasten fällig. */
  async markOpened(pkg: string, chapterId: string, at: string): Promise<void> {
    if (await get(key.opened(pkg, chapterId))) return;
    await put(key.opened(pkg, chapterId), { at } satisfies OpenedState);
  },
  async reviewCard(pkg: string, cardKey: string, known: boolean, today: string): Promise<CardState> {
    const next = nextCardState(await get<CardState>(key.card(pkg, cardKey)), known, today);
    await put(key.card(pkg, cardKey), next);
    return next;
  },
  /** Bucht Antworten in den Fehlerkorb: falsche hinein, zwei richtige in Folge wieder hinaus. */
  async recordAnswers(pkg: string, results: AnswerResult[], now: string): Promise<void> {
    const d = await db();
    const tx = d.transaction('kv', 'readwrite');
    for (const r of results) {
      const k = key.mistake(pkg, mistakeKey(r.chapterId, r.questionId));
      const next = applyAnswer((await tx.store.get(k)) as MistakeState | undefined, r.correct, r, now);
      if (next) await tx.store.put(next, k);
      else await tx.store.delete(k);
    }
    await tx.done;
    notify();
  },
  saveExam: (pkg: string, attempt: ExamAttempt) => put(key.exam(pkg, attempt.id), attempt),
  setTempo: (pkg: string, t: TempoSettings) => put(key.tempo(pkg), t),
  getGamify: (pkg: string) => get<GamifySettings>(key.gamify(pkg)),
  setGamify: (pkg: string, g: GamifySettings) => put(key.gamify(pkg), g),
  /**
   * Addiert gemessene Zeit (Millisekunden je `<kapitel>|<art>`). Ohne Benachrichtigung, damit der
   * Abgleich alle paar Sekunden die Oberfläche nicht neu aufbaut; der nächste Abruf liest sie mit.
   */
  async addTime(pkg: string, taken: Record<string, number>): Promise<void> {
    const d = await db();
    const tx = d.transaction('kv', 'readwrite');
    for (const [k, ms] of Object.entries(taken)) {
      const i = k.lastIndexOf('|');
      const chapterId = k.slice(0, i);
      const kind = k.slice(i + 1) as ActivityKind;
      const row = ((await tx.store.get(key.time(pkg, chapterId))) as ChapterTime | undefined) ?? {};
      row[kind] = Math.round(((row[kind] ?? 0) + ms / 1000) * 10) / 10;
      await tx.store.put(row, key.time(pkg, chapterId));
    }
    await tx.done;
  },

  async exportProgress(pkg: string): Promise<ExportFile> {
    return { format: 'study-buddy-progress', version: EXPORT_VERSION, package: pkg, exportedAt: new Date().toISOString(), entries: await entries(pkg) };
  },
  /** Ersetzt den Stand des Pakets durch den Export. Fremde Pakete bleiben unberührt. */
  async importProgress(pkg: string, file: unknown): Promise<number> {
    const f = file as Partial<ExportFile>;
    if (f?.format !== 'study-buddy-progress' || !IMPORTABLE_VERSIONS.includes(f.version as number) || typeof f.entries !== 'object' || !f.entries) {
      throw new Error('Datei ist kein study-buddy-Export.');
    }
    if (f.package !== pkg) throw new Error(`Export gehört zu Paket „${f.package}“, geöffnet ist „${pkg}“.`);
    const d = await db();
    const tx = d.transaction('kv', 'readwrite');
    await tx.store.delete(IDBKeyRange.bound(`${pkg}|`, `${pkg}|￿`));
    let n = 0;
    for (const [k, v] of Object.entries(f.entries)) {
      if (!k.startsWith(`${pkg}|`)) continue;
      await tx.store.put(v, k);
      n++;
    }
    await tx.done;
    notify();
    return n;
  },
};
