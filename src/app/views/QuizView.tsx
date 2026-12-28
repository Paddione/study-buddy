import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratedChapter } from '../../schema/package';
import { PASS_THRESHOLD } from '../../schema/package';
import { loadGenerated } from '../data';
import { pct } from '../format';
import { QuizFeedback, QuizQuestionField, hasAnswer as answered } from '../components/QuizQuestion';
import { isCorrect, score, type QuizAnswer } from '../grading';
import { href } from '../router';
import { useActiveTime } from '../activity';
import { todayIso, useApp } from '../state';
import { store } from '../store';
import { Celebrate } from '../components/Celebrate';
import { comboMultiplier, dailyTierLabel, sessionQuizXp } from '../gamification';
import { FlameMark, GamifyMeter } from '../components/Gamify';

export function QuizView({ chapterId }: { chapterId: string }) {
  const { pkg, manifest, quizzes, gamify, dailyXpGoal } = useApp();
  const levelBeforeRef = useRef(gamify.level);
  const [gen, setGen] = useState<GeneratedChapter | null | undefined>(undefined);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [results, setResults] = useState<Record<string, { correct: boolean; combo: number; xp: number }>>({});
  const comboRef = useRef(0);
  const [comboView, setComboView] = useState(0);
  const xpRef = useRef(0);
  const [sessionXpView, setSessionXpView] = useState(0);
  const [finished, setFinished] = useState<{ score: number; correct: number; total: number } | null>(null);
  const ref = manifest.chapters.find((c) => c.id === chapterId);

  useEffect(() => {
    loadGenerated(pkg, chapterId).then(setGen, () => setGen(null));
  }, [pkg, chapterId]);

  const questions = useMemo(() => gen?.quiz ?? [], [gen]);
  useActiveTime(ref?.id, 'quiz');
  if (gen === undefined) return <p className="loading">Wissensabfrage wird geladen …</p>;
  if (!gen || !ref) return <p className="notice">Für dieses Kapitel gibt es keine Wissensabfrage. <a href={href('kapitel', chapterId)}>Zum Kapitel</a></p>;

  const q = questions[i];
  const res = q ? results[q.id] : undefined;
  const isChecked = !!res;
  const correct = q ? isCorrect(q, answers[q.id]) : false;
  const hasAnswer = q && answered(answers[q.id]);

  const finish = async () => {
    const s = score(questions, answers);
    const c = questions.filter((x) => isCorrect(x, answers[x.id])).length;
    await store.addQuizAttempt(pkg, chapterId, { date: new Date().toISOString(), score: s, correct: c, total: questions.length });
    await store.recordAnswers(pkg, questions.map((x) => ({ chapterId, questionId: x.id, correct: isCorrect(x, answers[x.id]) })), todayIso());
    setFinished({ score: s, correct: c, total: questions.length });
  };

  const applyResult = (questionId: string, ok: boolean) => {
    const nextCombo = ok ? comboRef.current + 1 : 0;
    comboRef.current = nextCombo;
    setComboView(nextCombo);
    const xp = ok ? sessionQuizXp(true, nextCombo) : 0;
    if (ok) {
      xpRef.current += xp;
      setSessionXpView(xpRef.current);
    }
    setResults((r) => ({ ...r, [questionId]: { correct: ok, combo: nextCombo, xp } }));
  };

  const restart = () => {
    setAnswers({});
    setResults({});
    comboRef.current = 0;
    setComboView(0);
    xpRef.current = 0;
    setSessionXpView(0);
    setI(0);
    setFinished(null);
  };

  if (finished) {
    const passed = finished.score >= PASS_THRESHOLD;
    const wrong = questions.filter((x) => !isCorrect(x, answers[x.id]));
    const idx = manifest.chapters.indexOf(ref);
    const next = manifest.chapters[idx + 1];
    return (
      <div className={`page quiz-result${passed ? ' is-passed' : ''}`}>
        <header className="page-head">
          <p className="crumb">Wissensabfrage: {ref.title}</p>
          <h1>
            {passed ? 'Kapitel bestanden' : 'Noch nicht bestanden'}
            {passed && <Celebrate />}
          </h1>
          <p className="lede" role="status">
            {finished.correct} von {finished.total} richtig ({pct(finished.score)}). Zum Bestehen brauchst du {pct(PASS_THRESHOLD)}. Bisheriger Bestwert: {pct(quizzes[chapterId]?.best ?? finished.score)}.
          </p>
        </header>
        <div className={`score-meter${passed ? ' passed' : ''}`} aria-hidden="true">
          <span style={{ width: pct(finished.score).replace(' ', '') }} />
          <i style={{ left: `${PASS_THRESHOLD * 100}%` }} />
        </div>
        <section className="quiz-xp" aria-label="XP aus dieser Abfrage">
          <p role="status" data-testid="quiz-session-xp">
            +{sessionXpView} XP in dieser Abfrage
          </p>
          <p data-testid="quiz-total-xp">
            {gamify.xp} XP gesamt · Level {gamify.level} ({gamify.title})
          </p>
          {(gamify.todayTier === 'extra' || gamify.todayTier === 'unstoppable') && (
            <p className="level-up" data-testid="quiz-overage">
              {dailyTierLabel(gamify.todayTier)} {gamify.todayXp} XP heute · Ziel {dailyXpGoal} XP · +{gamify.bySource.bonus} Bonus-XP bisher
            </p>
          )}
          {GamifyMeter(gamify.levelRatio, 'hero-meter')}
          {gamify.level > levelBeforeRef.current && (
            <p className="level-up" data-testid="level-up">
              Neues Level: {gamify.level}! {!passed && <Celebrate />}
            </p>
          )}
        </section>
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
            <li key={x.id} className={results[x.id] ? (results[x.id].correct ? 'right' : 'wrong') : n === i ? 'current' : ''} aria-current={n === i ? 'step' : undefined}>
              <span className="sr-only">Frage {n + 1}</span>
            </li>
          ))}
        </ol>
        {comboView >= 2 && (
          <p className="combo-chip" data-testid="quiz-combo" aria-live="polite">
            <FlameMark /> Serie ×{comboView}
            {comboMultiplier(comboView) > 1 ? ` · XP ×${comboMultiplier(comboView)}` : ''} · +{sessionXpView} XP in dieser Abfrage
          </p>
        )}
      </header>
      <form
        className="quiz-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isChecked) applyResult(q.id, correct);
          else if (i + 1 < questions.length) setI(i + 1);
          else void finish();
        }}
      >
        <QuizQuestionField q={q} answer={answers[q.id]} setAnswer={(a) => setAnswers((x) => ({ ...x, [q.id]: a }))} checked={isChecked} />
        {isChecked && (
          <QuizFeedback
            q={q}
            correct={correct}
            xp={res?.xp ?? 0}
            multiplier={res ? comboMultiplier(res.combo) : 1}
            onSelfMark={() => {
              setAnswers((x) => ({ ...x, [q.id]: { ...(x[q.id] as { type: 'short'; text: string }), selfMarkedCorrect: true } }));
              if (!res?.correct) applyResult(q.id, true);
            }}
          />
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
