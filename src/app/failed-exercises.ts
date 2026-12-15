import { useEffect, useState } from 'react';
import type { Exercise, ExerciseQuestion } from '../schema/package';
import { isAnswered, isCorrect } from './exercise-answers';
import { loadChapter, loadExerciseChoices } from './data';
import { href } from './router';
import { useApp } from './state';

export interface FailedExercise {
  exercise: Exercise;
  /** Falsch beantwortete Selbsttest-Fragen der Übung */
  wrong: ExerciseQuestion[];
  /** Link zum erklärenden Abschnitt im Studientext; null, wenn sich keiner bestimmen lässt */
  readUp: { href: string; label: string } | null;
}

/**
 * Übungen, bei denen mindestens eine Selbsttest-Antwort falsch ist, in Heftreihenfolge.
 * Nachlesen führt zum Abschnitt der Übung im Studientext, sonst zum Abschnitt aus `sectionRef`.
 */
export function useFailedExercises(): FailedExercise[] | null {
  const { pkg, manifest, exercises, exerciseState } = useApp();
  const [list, setList] = useState<FailedExercise[] | null>(null);

  useEffect(() => {
    let alive = true;
    const answered = exercises.filter((e) => exerciseState[e.id]?.choices?.some((c) => c != null));
    const hefte = [...new Set(answered.map((e) => e.heftId))];
    void (async () => {
      const files = new Map(await Promise.all(hefte.map(async (h) => [h, await loadExerciseChoices(pkg, h).catch(() => null)] as const)));
      const failed = answered.flatMap((e) => {
        const qs = files.get(e.heftId)?.exercises[e.id] ?? [];
        const choices = exerciseState[e.id]?.choices ?? [];
        const wrong = qs.filter((q, i) => isAnswered(q, choices[i]) && !isCorrect(q, choices[i]));
        return wrong.length ? [{ exercise: e, wrong }] : [];
      });
      // Abschnitte der betroffenen Hefte, um sectionRef (Nummer) in einen Sprunglink zu übersetzen
      const chapterIds = [...new Set(failed.flatMap((f) => manifest.hefte.find((h) => h.id === f.exercise.heftId)?.chapterIds ?? []))];
      const chapters = await Promise.all(chapterIds.map((id) => loadChapter(pkg, id).catch(() => null)));
      const title = (chapterId: string) => manifest.chapters.find((c) => c.id === chapterId)?.title ?? chapterId;
      const readUp = (f: { exercise: Exercise; wrong: ExerciseQuestion[] }): FailedExercise['readUp'] => {
        const { exercise: e } = f;
        if (e.chapterId && e.sectionId) {
          const sec = chapters.find((c) => c?.id === e.chapterId)?.sections.find((s) => s.id === e.sectionId);
          return { href: `${href('kapitel', e.chapterId)}?ansicht=text&abschnitt=${encodeURIComponent(e.sectionId)}`, label: sec ? `Abschnitt ${sec.number} ${sec.title}`.trim() : title(e.chapterId) };
        }
        const ref = f.wrong.find((q) => q.sectionRef)?.sectionRef;
        for (const c of chapters) {
          if (!c || c.heftId !== e.heftId) continue;
          const sec = ref ? c.sections.find((s) => s.number === ref) : undefined;
          if (sec) return { href: `${href('kapitel', c.id)}?ansicht=text&abschnitt=${encodeURIComponent(sec.id)}`, label: `Abschnitt ${sec.number} ${sec.title}` };
          // Kapitelnummer ohne Unterabschnitt („3“) → Kapitelanfang
          if (ref && String(c.number) === ref) return { href: `${href('kapitel', c.id)}?ansicht=text`, label: `Kapitel ${c.number} ${c.title}` };
        }
        return e.chapterId ? { href: `${href('kapitel', e.chapterId)}?ansicht=text`, label: title(e.chapterId) } : null;
      };
      if (alive) setList(failed.map((f) => ({ ...f, readUp: readUp(f) })));
    })();
    return () => {
      alive = false;
    };
  }, [pkg, manifest, exercises, exerciseState]);

  return list;
}
