import { useEffect, useMemo, useState } from 'react';
import type { GeneratedChapter, QuizQuestion } from '../schema/package';
import { BOX_INTERVALS, cardKey, dueCards, type DueCard } from '../review/review';
import { loadGenerated } from './data';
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

export interface MistakeQuestion {
  key: string;
  chapterId: string;
  questionId: string;
  question: QuizQuestion;
}

export interface ReviewData {
  ready: boolean;
  due: DueCard[];
  questions: MistakeQuestion[];
  /** Karten je Fach (Index 0 = Fach 1) aller geöffneten Kapitel, dazu noch nie abgefragte */
  boxes: number[];
  fresh: number;
  gens: Record<string, GeneratedChapter | null>;
}

/** Fällige Merkkarten und Fehlerkorb-Fragen des geöffneten Pakets. */
export function useReview(): ReviewData {
  const { pkg, manifest, opened, cards, mistakes, today } = useApp();
  const ids = useMemo(() => {
    const wanted = new Set([...Object.keys(opened), ...Object.values(mistakes).map((m) => m.chapterId)]);
    return manifest.chapters.filter((c) => wanted.has(c.id)).map((c) => c.id);
  }, [manifest, opened, mistakes]);
  const { ready, gens } = useGeneratedFor(pkg, ids);
  return useMemo(() => {
    const chapters = ids.map((id) => ({ id, cardCount: gens[id]?.flashcards.length ?? 0 }));
    const due = dueCards({ chapters, opened, cards, today });
    const questions = Object.entries(mistakes).flatMap(([key, m]) => {
      const question = gens[m.chapterId]?.quiz.find((q) => q.id === m.questionId);
      return question ? [{ key, chapterId: m.chapterId, questionId: m.questionId, question }] : [];
    });
    const boxes = BOX_INTERVALS.map(() => 0);
    let fresh = 0;
    for (const c of chapters) {
      if (!(c.id in opened)) continue;
      for (let i = 0; i < c.cardCount; i++) {
        const s = cards[cardKey(c.id, i)];
        if (s) boxes[s.box - 1]++;
        else fresh++;
      }
    }
    return { ready, due, questions, boxes, fresh, gens };
  }, [ready, gens, ids, opened, cards, mistakes, today]);
}
