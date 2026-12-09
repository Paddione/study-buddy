import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Exercise, Manifest } from '../schema/package';
import { PASS_THRESHOLD } from '../schema/package';
import { buildPlan, PlanError, type Plan } from '../planner/planner';
import { loadExercises, loadIndex, loadManifest } from './data';
import { store, type CardState, type ExamAttempt, type ExerciseState, type MistakeState, type OpenedState, type PlanSettings, type QuizState } from './store';

export type ChapterStatus = 'bestanden' | 'begonnen' | 'offen';

export interface AppState {
  pkg: string;
  manifest: Manifest;
  exercises: Exercise[];
  exerciseState: Record<string, ExerciseState>;
  quizzes: Record<string, QuizState>;
  opened: Record<string, OpenedState>;
  cards: Record<string, CardState>;
  mistakes: Record<string, MistakeState>;
  exams: Record<string, ExamAttempt>;
  settings: PlanSettings | undefined;
  plan: Plan | null;
  planError: string | null;
  chapterStatus: (chapterId: string) => ChapterStatus;
  today: string;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppState fehlt');
  return v;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'empty' } | { status: 'ready'; pkg: string; manifest: Manifest; exercises: Exercise[] };

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (s: { status: 'loading' | 'error' | 'empty'; message?: string }) => ReactNode }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [exerciseState, setExerciseState] = useState<Record<string, ExerciseState>>({});
  const [quizzes, setQuizzes] = useState<Record<string, QuizState>>({});
  const [opened, setOpened] = useState<Record<string, OpenedState>>({});
  const [cards, setCards] = useState<Record<string, CardState>>({});
  const [mistakes, setMistakes] = useState<Record<string, MistakeState>>({});
  const [exams, setExams] = useState<Record<string, ExamAttempt>>({});
  const [settings, setSettings] = useState<PlanSettings | undefined>();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const idx = await loadIndex();
        if (!idx.packages.length) return setLoad({ status: 'empty' });
        const wanted = new URLSearchParams(window.location.search).get('paket') ?? localStorage.getItem('study-buddy:paket');
        const pkg = idx.packages.find((p) => p.id === wanted)?.id ?? idx.packages[0].id;
        const [manifest, exercises] = await Promise.all([loadManifest(pkg), loadExercises(pkg)]);
        localStorage.setItem('study-buddy:paket', pkg);
        setLoad({ status: 'ready', pkg, manifest, exercises });
      } catch (e) {
        setLoad({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, []);

  const pkg = load.status === 'ready' ? load.pkg : null;
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    if (!pkg) return;
    const mine = ++seq.current;
    const snap = await store.snapshot(pkg);
    // Nur das jüngste Lesen übernehmen, sonst überschreibt ein langsamer alter Stand einen neueren.
    if (mine !== seq.current) return;
    setExerciseState(snap.exercises);
    setQuizzes(snap.quizzes);
    setOpened(snap.opened);
    setCards(snap.cards);
    setMistakes(snap.mistakes);
    setExams(snap.exams);
    setSettings(snap.settings);
    setLoaded(true);
  }, [pkg]);

  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    window.addEventListener('study-buddy:store', on);
    return () => window.removeEventListener('study-buddy:store', on);
  }, [refresh]);

  const today = todayIso();
  const value = useMemo<AppState | null>(() => {
    if (load.status !== 'ready') return null;
    const chapterStatus = (id: string): ChapterStatus => {
      const q = quizzes[id];
      if (q && q.best >= PASS_THRESHOLD) return 'bestanden';
      const touched = q?.attempts.length || load.exercises.some((e) => e.chapterId === id && exerciseState[e.id] && exerciseState[e.id].status !== 'offen');
      return touched ? 'begonnen' : 'offen';
    };
    let plan: Plan | null = null;
    let planError: string | null = null;
    if (settings) {
      try {
        plan = buildPlan({
          today,
          examDate: settings.examDate,
          hoursPerWeek: settings.hoursPerWeek,
          studyDays: settings.studyDays,
          chapters: load.manifest.chapters,
          done: load.manifest.chapters.filter((c) => chapterStatus(c.id) === 'bestanden').map((c) => c.id),
          scores: Object.fromEntries(Object.entries(quizzes).map(([k, v]) => [k, v.best])),
        });
      } catch (e) {
        planError = e instanceof PlanError ? e.message : String(e);
      }
    }
    return { pkg: load.pkg, manifest: load.manifest, exercises: load.exercises, exerciseState, quizzes, opened, cards, mistakes, exams, settings, plan, planError, chapterStatus, today };
  }, [load, exerciseState, quizzes, opened, cards, mistakes, exams, settings, today]);

  if (load.status !== 'ready') return <>{fallback(load.status === 'error' ? { status: 'error', message: load.message } : { status: load.status })}</>;
  if (!loaded || !value) return <>{fallback({ status: 'loading' })}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
