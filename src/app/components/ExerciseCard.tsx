import { useEffect, useState } from 'react';
import type { Exercise, ExerciseQuestion } from '../../schema/package';
import { isAnswered, isCorrect, type QuestionAnswer } from '../exercise-answers';
import { loadExerciseChoices } from '../data';
import { ExerciseChoices } from './ExerciseChoices';
import { useApp } from '../state';
import { store, STATUS_LABEL, type ExerciseStatus } from '../store';
import { Html } from './Html';
import { ReadAloud } from './ReadAloud';
import { exerciseContextKey, exerciseQuestionKey, exerciseSolutionKey, htmlToSpeechText } from '../../tts/slots';
import { XP_EXERCISE_SOLVED } from '../gamification';

const STATUSES: ExerciseStatus[] = ['offen', 'versucht', 'unsicher', 'geloest'];

/** Eine Übung mit eigener Antwort, Musterlösung und Status. */
export function ExerciseCard({ exercise, headingLevel = 2 }: { exercise: Exercise; headingLevel?: 2 | 3 }) {
  const { pkg, exerciseState } = useApp();
  const state = exerciseState[exercise.id];
  const stored: ExerciseStatus = state?.status ?? 'offen';
  // Optimistischer Status: die Auswahl greift sofort, der Speicher folgt asynchron.
  const [status, setStatus] = useState<ExerciseStatus>(stored);
  const [answer, setAnswer] = useState(state?.answer ?? '');
  const [showSolution, setShowSolution] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [xpFlash, setXpFlash] = useState(0);
  const [questions, setQuestions] = useState<ExerciseQuestion[] | null>(null);
  const [choices, setChoices] = useState<QuestionAnswer[]>(state?.choices ?? []);
  useEffect(() => setAnswer(state?.answer ?? ''), [state?.answer]);
  useEffect(() => setStatus(stored), [stored]);
  useEffect(() => setChoices(state?.choices ?? []), [state?.choices]);
  useEffect(() => {
    let live = true;
    loadExerciseChoices(pkg, exercise.heftId)
      .then((f) => live && setQuestions(f?.exercises[exercise.id] ?? null))
      .catch(() => live && setQuestions(null));
    return () => {
      live = false;
    };
  }, [pkg, exercise.heftId, exercise.id]);

  const save = (next: Partial<{ status: ExerciseStatus; answer: string; choices: QuestionAnswer[] }>) => {
    const nextStatus = next.status ?? (status === 'offen' && (next.answer ?? answer).trim() ? 'versucht' : status);
    const nextChoices = next.choices ?? choices;
    if (nextStatus === 'geloest' && status !== 'geloest') setXpFlash((f) => f + 1);
    setStatus(nextStatus);
    setSaved('saving');
    return store
      .setExercise(pkg, exercise.id, { status: nextStatus, answer: next.answer ?? answer, ...(nextChoices.length ? { choices: nextChoices } : {}), updatedAt: new Date().toISOString() })
      .then(() => setSaved('saved'));
  };

  /** Selbsttest-Antwort: alle Teilfragen richtig → gelöst, sonst mindestens versucht. */
  const choose = (i: number, value: QuestionAnswer) => {
    if (!questions) return;
    const next = questions.map((_, k) => (k === i ? value : (choices[k] ?? null)));
    setChoices(next);
    const allRight = questions.every((q, k) => isCorrect(q, next[k]));
    const any = questions.some((q, k) => isAnswered(q, next[k]));
    const nextStatus: ExerciseStatus = allRight ? 'geloest' : status === 'geloest' ? 'versucht' : any && status === 'offen' ? 'versucht' : status;
    void save({ status: nextStatus, choices: next });
  };

  const H = `h${headingLevel}` as 'h2' | 'h3';
  const answerId = `answer-${exercise.id}`;
  return (
    <article className={`exercise exercise-${status}`} aria-labelledby={`ex-${exercise.id}`}>
      <header className="exercise-head">
        <H id={`ex-${exercise.id}`}>{exercise.label}</H>
        {exercise.points != null && <span className="exercise-points">{exercise.points} Punkte</span>}
      </header>
      {exercise.contextHtml && (
        <details className="exercise-context">
          <summary>Ausgangssituation</summary>
          <ReadAloud slotKey={exerciseContextKey(exercise.id)} text={htmlToSpeechText(exercise.contextHtml)} label={`${exercise.label} Ausgangssituation`} />
          <Html pkg={pkg} html={exercise.contextHtml} />
        </details>
      )}
      <ReadAloud slotKey={exerciseQuestionKey(exercise.id)} text={htmlToSpeechText(exercise.questionHtml)} label={exercise.label} />
      <Html pkg={pkg} html={exercise.questionHtml} className="exercise-question" />
      {questions && <ExerciseChoices questions={questions} selected={choices} onSelect={choose} />}
      <label className="field-label" htmlFor={answerId}>
        Deine Antwort
      </label>
      <textarea
        id={answerId}
        className="exercise-answer"
        rows={4}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        onBlur={() => answer !== (state?.answer ?? '') && void save({ answer })}
      />
      <div className="exercise-actions">
        {exercise.solutionHtml ? (
          <button type="button" className="btn btn-quiet" aria-expanded={showSolution} onClick={() => setShowSolution((v) => !v)}>
            {showSolution ? 'Musterlösung ausblenden' : 'Musterlösung zeigen'}
          </button>
        ) : (
          <p className="exercise-nosolution">Einsendeaufgabe ohne Musterlösung. Bewerte dich nach deiner Recherche selbst.</p>
        )}
        <fieldset className="status-switch">
          <legend>Status</legend>
          {STATUSES.map((s) => (
            <label key={s} className={`status-option status-${s}`}>
              <input type="radio" name={`status-${exercise.id}`} value={s} checked={status === s} onChange={() => void save({ status: s, answer })} />
              <span>{STATUS_LABEL[s]}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <p className="save-state" role="status">
        {saved === 'saving' ? 'Wird gespeichert …' : saved === 'saved' ? 'Gespeichert' : ''}
      </p>
      {xpFlash > 0 && (
        <p key={xpFlash} className="xp-gained" role="status" data-testid="exercise-xp">
          +{XP_EXERCISE_SOLVED} XP – Übung gelöst!
        </p>
      )}
      {showSolution && exercise.solutionHtml && (
        <section className="exercise-solution" aria-label="Musterlösung">
          <ReadAloud slotKey={exerciseSolutionKey(exercise.id)} text={htmlToSpeechText(exercise.solutionHtml)} label={`${exercise.label} Musterlösung`} />
          <Html pkg={pkg} html={exercise.solutionHtml} />
        </section>
      )}
    </article>
  );
}
