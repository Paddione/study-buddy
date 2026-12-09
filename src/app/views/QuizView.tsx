import { useEffect, useMemo, useState } from 'react';
import type { GeneratedChapter, QuizQuestion } from '../../schema/package';
import { PASS_THRESHOLD } from '../../schema/package';
import { loadGenerated } from '../data';
import { pct } from '../format';
import { isCorrect, score, type QuizAnswer } from '../grading';
import { href } from '../router';
import { useApp } from '../state';
import { store } from '../store';

function Question({ q, answer, setAnswer, checked }: { q: QuizQuestion; answer: QuizAnswer | undefined; setAnswer: (a: QuizAnswer) => void; checked: boolean }) {
  if (q.type === 'mc') {
    const multi = q.correct.length > 1;
    const selected = answer?.type === 'mc' ? answer.selected : [];
    return (
      <fieldset className="mc" disabled={checked}>
        <legend className="q-text">{q.question}</legend>
        {multi && <p className="q-hint">Mehrere Antworten sind richtig.</p>}
        {q.options.map((o, i) => {
          const isSel = selected.includes(i);
          const state = checked ? (q.correct.includes(i) ? 'right' : isSel ? 'wrong' : '') : '';
          return (
            <label key={i} className={`mc-option ${state}`}>
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={`q-${q.id}`}
                checked={isSel}
                onChange={() => setAnswer({ type: 'mc', selected: multi ? (isSel ? selected.filter((x) => x !== i) : [...selected, i]) : [i] })}
              />
              <span>{o}</span>
            </label>
          );
        })}
      </fieldset>
    );
  }
  const text = answer?.type === 'short' ? answer.text : '';
  return (
    <div className="short">
      <label className="q-text" htmlFor={`q-${q.id}`}>
        {q.question}
      </label>
      <input id={`q-${q.id}`} type="text" autoComplete="off" value={text} disabled={checked} onChange={(e) => setAnswer({ type: 'short', text: e.target.value })} />
    </div>
  );
}

export function QuizView({ chapterId }: { chapterId: string }) {
  const { pkg, manifest, quizzes } = useApp();
  const [gen, setGen] = useState<GeneratedChapter | null | undefined>(undefined);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState<{ score: number; correct: number; total: number } | null>(null);
  const ref = manifest.chapters.find((c) => c.id === chapterId);

  useEffect(() => {
    loadGenerated(pkg, chapterId).then(setGen, () => setGen(null));
  }, [pkg, chapterId]);

  const questions = useMemo(() => gen?.quiz ?? [], [gen]);
  if (gen === undefined) return <p className="loading">Wissensabfrage wird geladen …</p>;
  if (!gen || !ref) return <p className="notice">Für dieses Kapitel gibt es keine Wissensabfrage. <a href={href('kapitel', chapterId)}>Zum Kapitel</a></p>;

  const q = questions[i];
  const isChecked = !!checked[q?.id];
  const correct = q ? isCorrect(q, answers[q.id]) : false;
  const hasAnswer = q && answers[q.id] && (answers[q.id].type === 'mc' ? (answers[q.id] as { selected: number[] }).selected.length > 0 : (answers[q.id] as { text: string }).text.trim().length > 0);

  const finish = async () => {
    const s = score(questions, answers);
    const c = questions.filter((x) => isCorrect(x, answers[x.id])).length;
    await store.addQuizAttempt(pkg, chapterId, { date: new Date().toISOString(), score: s, correct: c, total: questions.length });
    setFinished({ score: s, correct: c, total: questions.length });
  };

  const restart = () => {
    setAnswers({});
    setChecked({});
    setI(0);
    setFinished(null);
  };

  if (finished) {
    const passed = finished.score >= PASS_THRESHOLD;
    const wrong = questions.filter((x) => !isCorrect(x, answers[x.id]));
    const idx = manifest.chapters.indexOf(ref);
    const next = manifest.chapters[idx + 1];
    return (
      <div className="page quiz-result">
        <header className="page-head">
          <p className="crumb">Wissensabfrage: {ref.title}</p>
          <h1>{passed ? 'Kapitel bestanden' : 'Noch nicht bestanden'}</h1>
          <p className="lede" role="status">
            {finished.correct} von {finished.total} richtig ({pct(finished.score)}). Zum Bestehen brauchst du {pct(PASS_THRESHOLD)}. Bisheriger Bestwert: {pct(quizzes[chapterId]?.best ?? finished.score)}.
          </p>
        </header>
        <div className={`score-meter${passed ? ' passed' : ''}`} aria-hidden="true">
          <span style={{ width: pct(finished.score).replace(' ', '') }} />
          <i style={{ left: `${PASS_THRESHOLD * 100}%` }} />
        </div>
        {wrong.length > 0 && (
          <section aria-labelledby="wrong-h" className="wrong-list">
            <h2 id="wrong-h">Nochmal ansehen</h2>
            <ul>
              {wrong.map((x) => (
                <li key={x.id}>
                  <p className="q-text">{x.question}</p>
                  <p>{x.explanation}</p>
                  <p className="q-ref">
                    Im Heft: Abschnitt {x.sectionRef}. <a href={`${href('kapitel', chapterId)}?ansicht=text`}>Studientext öffnen</a>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="form-actions">
          <button type="button" className="btn btn-quiet" onClick={restart}>
            Abfrage wiederholen
          </button>
          {passed && next ? (
            <a className="btn btn-primary" href={href('kapitel', next.id)}>
              Weiter mit {next.title}
            </a>
          ) : (
            <a className="btn btn-primary" href={href('kapitel', chapterId)}>
              Zurück zum Kapitel
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page quiz">
      <header className="page-head">
        <p className="crumb">
          Wissensabfrage: <a href={href('kapitel', chapterId)}>{ref.title}</a>
        </p>
        <h1>
          Frage {i + 1} von {questions.length}
        </h1>
        <ol className="quiz-progress" aria-label="Fortschritt">
          {questions.map((x, n) => (
            <li key={x.id} className={checked[x.id] ? (isCorrect(x, answers[x.id]) ? 'right' : 'wrong') : n === i ? 'current' : ''} aria-current={n === i ? 'step' : undefined}>
              <span className="sr-only">Frage {n + 1}</span>
            </li>
          ))}
        </ol>
      </header>
      <form
        className="quiz-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isChecked) setChecked((c) => ({ ...c, [q.id]: true }));
          else if (i + 1 < questions.length) setI(i + 1);
          else void finish();
        }}
      >
        <Question q={q} answer={answers[q.id]} setAnswer={(a) => setAnswers((x) => ({ ...x, [q.id]: a }))} checked={isChecked} />
        {isChecked && (
          <div className={`feedback ${correct ? 'right' : 'wrong'}`} role="status">
            <p className="feedback-verdict">{correct ? 'Richtig.' : 'Nicht ganz.'}</p>
            {q.type === 'short' && !correct && <p>Erwartet wird zum Beispiel: {q.accepted.join(', ')}</p>}
            <p>{q.explanation}</p>
            <p className="q-ref">Im Heft: Abschnitt {q.sectionRef}</p>
            {q.type === 'short' && !correct && (
              <button type="button" className="btn btn-quiet" onClick={() => setAnswers((x) => ({ ...x, [q.id]: { ...(x[q.id] as { type: 'short'; text: string }), selfMarkedCorrect: true } }))}>
                Meine Antwort war sinngemäß richtig
              </button>
            )}
          </div>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!isChecked && !hasAnswer}>
            {!isChecked ? 'Antwort prüfen' : i + 1 < questions.length ? 'Nächste Frage' : 'Abfrage abschließen'}
          </button>
        </div>
      </form>
    </div>
  );
}
