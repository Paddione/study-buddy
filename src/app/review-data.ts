import { useEffect, useMemo, useState } from 'react';
import type { Exercise, ExerciseQuestion, GeneratedChapter, Manifest, QuizQuestion } from '../schema/package';
import { BOX_INTERVALS, cardKey, dueCards, type DueCard } from '../review/review';
import { loadExerciseChoices, loadGenerated } from './data';
import { useApp } from './state';

/** Lädt generierte Inhalte mehrerer Kapitel; `ready` erst, wenn genau diese Kapitel geladen sind. */
export function useGeneratedFor(pkg: string, ids: string[]): { ready: boolean; gens: Record<string, GeneratedChapter | null> } {
  const sig = ids.join(',');
  const [state, setState] = useState<{ sig: string; gens: Record<string, GeneratedChapter | null> } | null>(null);
  useEffect(() => {
    let live = true;
    const list = sig ? sig.split(',') : [];
    void Promise.all(list.map((id) => loadGenerated(pkg, id).catch(() => null))).then((gens) => {
      if (live) setState({ sig, gens: Object.fromEntries(list.map((id, i) => [id, gens[i]])) });
    });
    return () => {
      live = false;
    };
  }, [pkg, sig]);
  return { ready: state?.sig === sig, gens: state?.gens ?? {} };
}

/** Selbsttest-Fragen je Übung der genannten Hefte; `ready` erst, wenn genau diese Hefte geladen sind. */
function useExerciseQuestionsFor(pkg: string, hefte: string[]): { ready: boolean; byExercise: Record<string, ExerciseQuestion[]> } {
  const sig = hefte.join(',');
  const [state, setState] = useState<{ sig: string; byExercise: Record<string, ExerciseQuestion[]> } | null>(null);
  useEffect(() => {
    let live = true;
    const list = sig ? sig.split(',') : [];
    void Promise.all(list.map((h) => loadExerciseChoices(pkg, h).catch(() => null))).then((files) => {
      if (live) setState({ sig, byExercise: Object.assign({}, ...files.map((f) => f?.exercises ?? {})) });
    });
    return () => {
      live = false;
    };
  }, [pkg, sig]);
  return { ready: state?.sig === sig, byExercise: state?.byExercise ?? {} };
}

/**
 * Kapitel, dem eine Übung im Karteikasten zugeordnet ist: ihr eigenes, sonst (Einsendeaufgaben)
 * das Kapitel aus dem Abschnittsverweis der Fragen, sonst das erste Kapitel des Hefts.
 */
export function exerciseChapter(e: Exercise, questions: ExerciseQuestion[], manifest: Manifest): string | null {
  if (e.chapterId) return e.chapterId;
  const own = manifest.chapters.filter((c) => c.heftId === e.heftId);
  const ref = questions.find((q) => q.sectionRef)?.sectionRef;
  const byRef = ref ? own.find((c) => String(c.number) === ref.split('.')[0]) : undefined;
  return (byRef ?? own[0])?.id ?? null;
}

export interface ReviewCard {
  key: string;
  chapterId: string;
  exercise: Exercise;
  /** Index der Frage innerhalb der Übung */
  index: number;
  question: ExerciseQuestion;
}

export interface MistakeQuestion {
  key: string;
  chapterId: string;
  questionId: string;
  question: QuizQuestion;
}

export interface ReviewData {
  ready: boolean;
  due: DueCard[];
  /** Alle Karteikarten (Selbsttest-Fragen) der Hefte mit geöffneten Kapiteln, nach Schlüssel */
  cardsByKey: Record<string, ReviewCard>;
  questions: MistakeQuestion[];
  /** Karten je Fach (Index 0 = Fach 1) aller geöffneten Kapitel, dazu noch nie abgefragte */
  boxes: number[];
  fresh: number;
}

/** Fällige Karteikarten (Selbsttest-Fragen der Übungen) und Fehlerkorb-Fragen des geöffneten Pakets. */
export function useReview(): ReviewData {
  const { pkg, manifest, exercises, opened, cards, mistakes, today } = useApp();
  const mistakeChapters = useMemo(() => {
    const wanted = new Set(Object.values(mistakes).map((m) => m.chapterId));
    return manifest.chapters.filter((c) => wanted.has(c.id)).map((c) => c.id);
  }, [manifest, mistakes]);
  const hefte = useMemo(() => {
    const wanted = new Set(manifest.chapters.filter((c) => c.id in opened).map((c) => c.heftId));
    return manifest.hefte.filter((h) => wanted.has(h.id)).map((h) => h.id);
  }, [manifest, opened]);
  const gen = useGeneratedFor(pkg, mistakeChapters);
  const ex = useExerciseQuestionsFor(pkg, hefte);
  return useMemo(() => {
    const order = new Map(manifest.chapters.map((c, i) => [c.id, i]));
    const all: ReviewCard[] = exercises.flatMap((e) => {
      const qs = ex.byExercise[e.id];
      if (!qs) return [];
      const chapterId = exerciseChapter(e, qs, manifest);
      return chapterId ? qs.map((question, index) => ({ key: cardKey(e.id, index), chapterId, exercise: e, index, question })) : [];
    });
    all.sort((a, b) => (order.get(a.chapterId) ?? 0) - (order.get(b.chapterId) ?? 0));
    const due = dueCards({ items: all, opened, cards, today });
    const questions = Object.entries(mistakes).flatMap(([key, m]) => {
      const question = gen.gens[m.chapterId]?.quiz.find((q) => q.id === m.questionId);
      return question ? [{ key, chapterId: m.chapterId, questionId: m.questionId, question }] : [];
    });
    const boxes = BOX_INTERVALS.map(() => 0);
    let fresh = 0;
    for (const c of all) {
      if (!(c.chapterId in opened)) continue;
      const s = cards[c.key];
      if (s) boxes[s.box - 1]++;
      else fresh++;
    }
    return { ready: gen.ready && ex.ready, due, cardsByKey: Object.fromEntries(all.map((c) => [c.key, c])), questions, boxes, fresh };
  }, [gen, ex, manifest, exercises, opened, cards, mistakes, today]);
}
