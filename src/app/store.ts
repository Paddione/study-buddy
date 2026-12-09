import { openDB, type IDBPDatabase } from 'idb';

export type ExerciseStatus = 'offen' | 'versucht' | 'unsicher' | 'geloest';
export const STATUS_LABEL: Record<ExerciseStatus, string> = { offen: 'Offen', versucht: 'Versucht', unsicher: 'Unsicher', geloest: 'Gelöst' };

export interface ExerciseState {
  status: ExerciseStatus;
  answer: string;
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

export interface ExportFile {
  format: 'study-buddy-progress';
  version: 1;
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
};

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

export const store = {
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

  async exportProgress(pkg: string): Promise<ExportFile> {
    return { format: 'study-buddy-progress', version: 1, package: pkg, exportedAt: new Date().toISOString(), entries: await entries(pkg) };
  },
  /** Ersetzt den Stand des Pakets durch den Export. Fremde Pakete bleiben unberührt. */
  async importProgress(pkg: string, file: unknown): Promise<number> {
    const f = file as Partial<ExportFile>;
    if (f?.format !== 'study-buddy-progress' || f.version !== 1 || typeof f.entries !== 'object' || !f.entries) {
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
