import { useEffect, useRef, useState } from 'react';
import type { QuizQuestion } from '../../schema/package';
import { BOX_INTERVALS, buildRound } from '../../review/review';
import { QuizFeedback, QuizQuestionField, hasAnswer } from '../components/QuizQuestion';
import { isCorrect, type QuizAnswer } from '../grading';
import { useReview, type ReviewData } from '../review-data';
import { href } from '../router';
import { todayIso, useApp } from '../state';
import { store } from '../store';
import { ExerciseChoices, solutionText } from '../components/ExerciseChoices';
import { isAnswered, isCorrect as isExerciseCorrect, type QuestionAnswer } from '../exercise-answers';
import type { ReviewCard } from '../review-data';
import { useFailedExercises } from '../failed-exercises';
import { REVIEW_XP } from '../gamification';
import { Celebrate } from '../components/Celebrate';
import { FlameMark } from '../components/Gamify';

type Item =
  | { kind: 'card'; key: string; chapterId: string; chapterTitle: string; card: ReviewCard; box: number }
  | { kind: 'question'; key: string; chapterId: string; chapterTitle: string; question: QuizQuestion };

interface Outcome {
  kind: Item['kind'];
  ok: boolean;
}

const days = (n: number) => (n === 1 ? '1 Tag' : `${n} Tage`);

/** Karteikasten: fünf Fächer mit ihren Abständen, dazu neue Karten und der Fehlerkorb. */
function LeitnerBoxes({ data, mistakes }: { data: ReviewData; mistakes: number }) {
  return (
    <section className="leitner" aria-labelledby="leitner-h">
      <h2 id="leitner-h">Karteikasten</h2>
      <ol className="leitner-boxes">
        <li className="leitner-box leitner-new">
          <span className="leitner-name">Neu</span>
          <span className="leitner-count">{data.fresh}</span>
          <span className="leitner-gap">sofort fällig</span>
        </li>
        {BOX_INTERVALS.map((gap, i) => (
          <li key={gap} className="leitner-box">
            <span className="leitner-name">Fach {i + 1}</span>
            <span className="leitner-count">{data.boxes[i]}</span>
            <span className="leitner-gap">alle {days(gap)}</span>
          </li>
        ))}
        <li className="leitner-box leitner-basket">
          <span className="leitner-name">Fehlerkorb</span>
          <span className="leitner-count">{mistakes}</span>
          <span className="leitner-gap">raus nach 2 × richtig</span>
        </li>
      </ol>
    </section>
  );
}

/** Übungen mit falscher Selbsttest-Antwort, je mit Link zur Übung und zum erklärenden Abschnitt. */
function FailedExercises() {
  const { manifest } = useApp();
  const list = useFailedExercises();
  return (
    <section className="failed" aria-labelledby="failed-h">
      <h2 id="failed-h">Falsch beantwortete Übungen</h2>
      {list == null ? (
        <p className="loading">Übungen werden geprüft …</p>
      ) : list.length === 0 ? (
        <p className="review-explain">Keine. Übungen mit falscher Selbsttest-Antwort erscheinen hier, bis du sie über „Nochmal“ richtig beantwortest.</p>
      ) : (
        <>
          <p className="review-explain" data-testid="failed-count">
            {list.length === 1 ? '1 Übung' : `${list.length} Übungen`} mit falscher Antwort. Lies den Abschnitt nach und versuche die Übung erneut.
          </p>
          <ul className="failed-list">
            {list.map(({ exercise: e, wrong, readUp }) => {
              const ch = manifest.chapters.find((c) => c.id === e.chapterId);
              return (
                <li key={e.id} className="failed-item">
                  <h3 className="failed-title">
                    <a href={href('uebungen', e.id)}>{e.label}</a>
                  </h3>
                  <p className="failed-where">
                    {e.heftId}
                    {ch && `, Kapitel ${ch.number} ${ch.title}`}
                  </p>
                  <ul className="failed-questions">
                    {wrong.map((q, i) => (
                      <li key={i}>
                        <span className="failed-q">
                          {q.part && `${q.part}) `}
                          {q.question}
                        </span>{' '}
                        <span className="failed-solution">Richtig: {solutionText(q)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="failed-links">
                    <a href={href('uebungen', e.id)}>Zur Übung mit Lösung</a>
                    {readUp && (
                      <a href={readUp.href}>
                        Nachlesen: {readUp.label}
                      </a>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function CardStep({ item, onDone }: { item: Extract<Item, { kind: 'card' }>; onDone: (known: boolean) => void }) {
  const [answer, setAnswer] = useState<QuestionAnswer>(null);
  const { exercise, question } = item.card;
  const done = isAnswered(question, answer);
  return (
    <div className="review-card">
      <p className="review-card-source">
        Karteikarte, Fach {item.box}: <a href={href('uebungen', exercise.id)}>{exercise.label}</a>
      </p>
      <ExerciseChoices questions={[question]} selected={[answer]} onSelect={(_, v) => v != null && setAnswer(v)} retry={false} label="Karteikarte" />
      <div className="form-actions">
        <button type="button" className="btn btn-primary" disabled={!done} onClick={() => onDone(isExerciseCorrect(question, answer))}>
          Weiter
        </button>
      </div>
    </div>
  );
}

function QuestionStep({ item, onDone }: { item: Extract<Item, { kind: 'question' }>; onDone: (correct: boolean) => void }) {
  const [answer, setAnswer] = useState<QuizAnswer | undefined>();
  const [checked, setChecked] = useState(false);
  const correct = isCorrect(item.question, answer);
  return (
    <form
      className="quiz-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (!checked) setChecked(true);
        else onDone(correct);
      }}
    >
      <p className="flash-side">Frage aus dem Fehlerkorb</p>
      <QuizQuestionField q={item.question} answer={answer} setAnswer={setAnswer} checked={checked} />
      {checked && <QuizFeedback q={item.question} correct={correct} xp={correct ? REVIEW_XP : 0} onSelfMark={() => answer?.type === 'short' && setAnswer({ ...answer, selfMarkedCorrect: true })} />}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={!checked && !hasAnswer(answer)}>
          {checked ? 'Weiter' : 'Antwort prüfen'}
        </button>
      </div>
    </form>
  );
}

export function ReviewView({ autostart = false }: { autostart?: boolean }) {
  const { pkg, manifest, mistakes } = useApp();
  const [started, setStarted] = useState(autostart);
  const data = useReview();
  const [round, setRound] = useState<Item[] | null>(null);
  const [step, setStep] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const comboRef = useRef(0);
  const [comboView, setComboView] = useState(0);
  const roundXpRef = useRef(0);
  const [roundXpView, setRoundXpView] = useState(0);
  const headRef = useRef<HTMLHeadingElement>(null);

  // Die Runde wird einmal zusammengestellt und bleibt stehen, auch wenn sich der Stand beim Beantworten ändert.
  useEffect(() => {
    if (round || !data.ready) return;
    const chapters = manifest.chapters.map((c) => ({ id: c.id, core: c.coreTopics.length > 0 }));
    const title = (id: string) => manifest.chapters.find((c) => c.id === id)?.title ?? id;
    const items = buildRound({ cards: data.due, questions: data.questions, chapters }).flatMap((r): Item[] => {
      if (r.kind === 'card') {
        const card = data.cardsByKey[r.key];
        const box = data.due.find((d) => d.key === r.key)?.box ?? 1;
        return card ? [{ kind: 'card', key: r.key, chapterId: r.chapterId, chapterTitle: title(r.chapterId), card, box }] : [];
      }
      const q = data.questions.find((x) => x.key === r.key);
      return q ? [{ kind: 'question', key: r.key, chapterId: r.chapterId, chapterTitle: title(r.chapterId), question: q.question }] : [];
    });
    setRound(items);
  }, [round, data, manifest]);

  useEffect(() => {
    if (step > 0) headRef.current?.focus();
  }, [step]);

  const finish = async (item: Item, ok: boolean) => {
    comboRef.current = ok ? comboRef.current + 1 : 0;
    setComboView(comboRef.current);
    if (ok) {
      roundXpRef.current += REVIEW_XP;
      setRoundXpView(roundXpRef.current);
    }
    if (item.kind === 'card') await store.reviewCard(pkg, item.key, ok, todayIso());
    else await store.recordAnswers(pkg, [{ chapterId: item.chapterId, questionId: item.question.id, correct: ok }], todayIso());
    setOutcomes((o) => [...o, { kind: item.kind, ok }]);
    setStep((s) => s + 1);
  };

  const restart = () => {
    setRound(null);
    setStep(0);
    setOutcomes([]);
    comboRef.current = 0;
    setComboView(0);
    roundXpRef.current = 0;
    setRoundXpView(0);
  };

  const mistakeCount = Object.keys(mistakes).length;
  if (!round) return <p className="loading">Wiederholung wird zusammengestellt …</p>;

  if (!started || !round.length) {
    return (
      <div className="page review">
        <header className="page-head">
          <h1>Wiederholung</h1>
          <p className="lede">Falsch beantwortete Übungen nachlesen, dann Karteikasten und Fehlerkorb wiederholen.</p>
        </header>
        <FailedExercises />
        <section className="review-round" aria-labelledby="round-h">
          <h2 id="round-h">Wiederholungsrunde</h2>
          {round.length ? (
            <p>
              <button type="button" className="btn btn-primary" onClick={() => setStarted(true)}>
                Runde starten ({round.length === 1 ? '1 Eintrag' : `${round.length} Einträge`} fällig)
              </button>
            </p>
          ) : (
            <p className="review-none">Heute ist nichts fällig.</p>
          )}
          <p className="review-explain">
            Die Selbsttest-Fragen der Übungen eines Kapitels kommen in den Karteikasten, sobald du das Kapitel öffnest (Einsendeaufgaben mit dem Kapitel, auf das sie verweisen). Richtig schiebt eine Karte ins nächste Fach, falsch zurück in Fach 1. Falsch beantwortete Quizfragen landen im Fehlerkorb und bleiben dort, bis du sie zweimal hintereinander richtig beantwortest.
          </p>
        </section>
        <LeitnerBoxes data={data} mistakes={mistakeCount} />
        <p>
          <a href={href()}>Zur Übersicht</a>
        </p>
      </div>
    );
  }

  if (step >= round.length) {
    const cards = outcomes.filter((o) => o.kind === 'card');
    const qs = outcomes.filter((o) => o.kind === 'question');
    const more = data.ready && data.due.length + data.questions.length > 0;
    return (
      <div className="page review">
        <header className="page-head">
          <p className="crumb">Wiederholung</p>
          <h1 ref={headRef} tabIndex={-1}>
            Runde beendet
            {roundXpView > 0 && outcomes.length > 0 && outcomes.filter((o) => o.ok).length / outcomes.length >= 0.8 && <Celebrate />}
          </h1>
          <p className="lede" role="status">
            {cards.length > 0 && `${cards.filter((o) => o.ok).length} von ${cards.length} Karten richtig. `}
            {qs.length > 0 && `${qs.filter((o) => o.ok).length} von ${qs.length} Fragen richtig. `}
            Im Fehlerkorb {mistakeCount === 1 ? 'liegt 1 Frage' : `liegen ${mistakeCount} Fragen`}.{roundXpView > 0 && ` +${roundXpView} XP in dieser Runde.`}
          </p>
        </header>
        <LeitnerBoxes data={data} mistakes={mistakeCount} />
        <div className="form-actions">
          {more && (
            <button type="button" className="btn btn-primary" onClick={restart}>
              Neue Runde
            </button>
          )}
          <a className={`btn ${more ? 'btn-quiet' : 'btn-primary'}`} href={href()}>
            Zur Übersicht
          </a>
        </div>
      </div>
    );
  }

  const item = round[step];
  return (
    <div className="page review">
      <header className="page-head">
        <p className="crumb">
          Wiederholung: <a href={href('kapitel', item.chapterId)}>{item.chapterTitle}</a>
        </p>
        <h1 ref={headRef} tabIndex={-1}>
          {item.kind === 'card' ? 'Karte' : 'Frage'} {step + 1} von {round.length}
        </h1>
        <ol className="quiz-progress" aria-label="Fortschritt der Runde">
          {round.map((r, n) => (
            <li key={r.key} className={n < step ? (outcomes[n]?.ok ? 'right' : 'wrong') : n === step ? 'current' : ''} aria-current={n === step ? 'step' : undefined}>
              <span className="sr-only">
                {r.kind === 'card' ? 'Karte' : 'Frage'} {n + 1}
                {n < step ? (outcomes[n]?.ok ? ', richtig' : ', falsch') : ''}
              </span>
            </li>
          ))}
        </ol>
        {comboView >= 2 && (
          <p className="combo-chip" data-testid="review-combo" aria-live="polite">
            <FlameMark /> Serie ×{comboView}
          </p>
        )}
        {roundXpView > 0 && (
          <p className="round-xp" data-testid="review-xp" aria-live="polite">
            +{roundXpView} XP in dieser Runde
          </p>
        )}
      </header>
      {item.kind === 'card' ? <CardStep key={item.key} item={item} onDone={(ok) => void finish(item, ok)} /> : <QuestionStep key={item.key} item={item} onDone={(ok) => void finish(item, ok)} />}
      <LeitnerBoxes data={data} mistakes={mistakeCount} />
    </div>
  );
}
