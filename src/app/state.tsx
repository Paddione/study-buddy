import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Exercise, Manifest } from '../schema/package';
import { PASS_THRESHOLD } from '../schema/package';
import { PlanError, planTiers, readingTempo, tierNeed, TIERS, WORDS_PER_HOUR, type Plan, type PlanInput, type Tempo, type TierOption, type TierPlan } from '../planner/planner';
import { pacingStatus, type PacingInfo } from '../planner/pacing';
import { useActivityTracking } from './activity';
import { loadExercises, loadIndex, loadManifest } from './data';
import { deriveGamification, normalizeDailyGoal, type Gamification, type GamifySettings } from './gamification';
import { store, type CardState, type ChapterTime, type ExamAttempt, type TempoSettings, type ExerciseState, type MistakeState, type OpenedState, type PlanSettings, type QuizState } from './store';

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
  times: Record<string, ChapterTime>;
  tempo: Tempo;
  /** abgeleiteter Spielstand: XP, Level, Serie, Tages-XP, Badges */
  gamify: Gamification;
  dailyXpGoal: number;
  /** Zeitplan zur Klausur: voraus / im Zeitplan / zurück (siehe planner/pacing.ts) */
  pacing: PacingInfo;
  settings: PlanSettings | undefined;
  /** Stufen mit Bedarf und gewählter Stufe; `plan` ist der Plan der gewählten Stufe */
  tiers: TierPlan | null;
  /** Bedarf je Stufe, auch wenn keine Stufe passt */
  tierOptions: TierOption[] | null;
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
  const [times, setTimes] = useState<Record<string, ChapterTime>>({});
  const [tempoSettings, setTempoSettings] = useState<TempoSettings | undefined>();
  const [gamifySettings, setGamifySettings] = useState<GamifySettings | undefined>();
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
  useActivityTracking(pkg);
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
    setTimes(snap.times);
    setTempoSettings(snap.tempo);
    setGamifySettings(snap.gamify);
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
    const dailyGoal = normalizeDailyGoal(gamifySettings?.dailyXpGoal);
    const gamify = deriveGamification({
      quizzes,
      exercises: exerciseState,
      cards,
      exams,
      opened,
      mistakes,
      passedChapterIds: load.manifest.chapters.filter((c) => chapterStatus(c.id) === 'bestanden').map((c) => c.id),
      coreChapterIds: load.manifest.chapters.filter((c) => c.coreTopics.length > 0).map((c) => c.id),
      chapterCount: load.manifest.chapters.length,
      today,
      dailyGoal,
    });
    const tempo = readingTempo(
      tempoSettings?.wordsPerHour ?? WORDS_PER_HOUR,
      load.manifest.chapters.map((c) => ({ wordCount: c.wordCount, seconds: times[c.id]?.kapitel ?? 0, done: chapterStatus(c.id) === 'bestanden' })),
    );
    let tiers: TierPlan | null = null;
    let tierOptions: TierOption[] | null = null;
    let planError: string | null = null;
    let pacing: PacingInfo = pacingStatus({ today, examDate: null, firstActivityDay: gamify.activityDays[0] ?? null, totalNeedHours: 0, remainingNeedHours: 0 });
    if (settings) {
      let input: PlanInput | null = null;
      try {
        input = {
          today,
          examDate: settings.examDate,
          hoursPerWeek: settings.hoursPerWeek,
          studyDays: settings.studyDays,
          chapters: load.manifest.chapters.map((c) => ({ ...c, selfcheckCount: load.exercises.filter((e) => e.chapterId === c.id && e.kind === 'selfcheck').length })),
          done: load.manifest.chapters.filter((c) => chapterStatus(c.id) === 'bestanden').map((c) => c.id),
          scores: Object.fromEntries(Object.entries(quizzes).map(([k, v]) => [k, v.best])),
          wordsPerHour: tempo.effective,
          hasExam: true,
        };
        tiers = planTiers(input);
        tierOptions = tiers.options;
      } catch (e) {
        planError = e instanceof PlanError ? e.message : String(e);
        try {
          if (input) tierOptions = TIERS.map((t) => tierNeed(input!, t));
        } catch {
          tierOptions = null;
        }
      }
      if (input) {
        try {
          const pacingTier = tiers?.chosen ?? 'mindest';
          const totalNeedHours = tierNeed({ ...input, done: [] }, pacingTier).hours;
          const remainingNeedHours = tiers?.options.find((o) => o.tier === pacingTier)?.hours ?? tierNeed(input, pacingTier).hours;
          pacing = pacingStatus({ today, examDate: settings.examDate, firstActivityDay: gamify.activityDays[0] ?? null, totalNeedHours, remainingNeedHours });
        } catch {
          // PlanError wird oben als planError gezeigt; Zeitplan bleibt dann „kein Plan“
        }
      }
    }
    return { pkg: load.pkg, manifest: load.manifest, exercises: load.exercises, exerciseState, quizzes, opened, cards, mistakes, exams, times, tempo, gamify, dailyXpGoal: dailyGoal, pacing, settings, tiers, tierOptions, plan: tiers?.plan ?? null, planError, chapterStatus, today };
  }, [load, exerciseState, quizzes, opened, cards, mistakes, exams, times, tempoSettings, gamifySettings, settings, today]);

  if (load.status !== 'ready') return <>{fallback(load.status === 'error' ? { status: 'error', message: load.message } : { status: load.status })}</>;
  if (!loaded || !value) return <>{fallback({ status: 'loading' })}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
