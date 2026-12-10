import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise, QuizQuestion } from '../../schema/package';
import { buildExam, EXAM_LENGTHS, examSize, gradeExam, topicWeights, type ExamItem, type ExamLength, type Outcome, type SelfGrade } from '../../exam/exam';
import { Html } from '../components/Html';
import { QuizQuestionField, hasAnswer } from '../components/QuizQuestion';
import { pct } from '../format';
import { isCorrect, type QuizAnswer } from '../grading';
import { useGeneratedFor } from '../review-data';
import { href, navigate } from '../router';
import { todayIso, useApp } from '../state';
import { store, type ExamAttempt } from '../store';
import { Celebrate } from '../components/Celebrate';

const LENGTH_LABEL: Record<ExamLength, string> = { kurz: 'Kurz', normal: 'Normal', lang: 'Lang' };
const GRADE_LABEL: Record<SelfGrade, string> = { voll: 'Voll gelöst', teilweise: 'Teilweise gelöst', nicht: 'Nicht gelöst' };
const DATE_TIME = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Generierte Kapitel aller Kapitel des Pakets und Zugriff auf Fragen und Übungen eines Versuchs. */
function useExamContent() {
  const { pkg, manifest, exercises } = useApp();
  const ids = useMemo(() => manifest.chapters.map((c) => c.id), [manifest]);
  const { ready, gens } = useGeneratedFor(pkg, ids);
  return useMemo(() => {
    const question = (item: ExamItem): QuizQuestion | undefined => (item.kind === 'question' ? gens[item.chapterId]?.quiz.find((q) => q.id === item.questionId) : undefined);
    const exercise = (item: ExamItem): Exercise | undefined => (item.kind === 'exercise' ? exercises.find((e) => e.id === item.exerciseId) : undefined);
    return { ready, gens, question, exercise };
  }, [ready, gens, exercises]);
}

type Content = ReturnType<typeof useExamContent>;

function verdict(ratio: number): { cls: string; symbol: string; text: string } {
  if (ratio >= 0.8) return { cls: 'ok', symbol: '✓', text: 'sicher' };
  if (ratio >= 0.5) return { cls: 'mid', symbol: '!', text: 'lückenhaft' };
  return { cls: 'low', symbol: '✗', text: 'kritisch' };
}

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- Start ---------- */

function ExamStart({ content }: { content: Content }) {
  const { pkg, manifest, exercises, exams } = useApp();
  const [length, setLength] = useState<ExamLength>('normal');
  const chapters = manifest.chapters.map((c) => ({ id: c.id, coreTopics: c.coreTopics }));
  const weights = topicWeights(chapters);
  const sum = weights.reduce((a, [, w]) => a + w, 0);
  const past = Object.values(exams).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const start = async () => {
    const minutes = EXAM_LENGTHS[length];
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const items = buildExam({
      minutes,
      seed,
      chapters,
      questions: manifest.chapters.flatMap((c) => (content.gens[c.id]?.quiz ?? []).map((q) => ({ chapterId: c.id, questionId: q.id }))),
      exercises: exercises.filter((e) => e.solutionHtml && e.chapterId).map((e) => ({ chapterId: e.chapterId!, exerciseId: e.id })),
    });
    const now = Date.now();
    const attempt: ExamAttempt = {
      id: now.toString(36),
      seed,
      length,
      minutes,
      startedAt: new Date(now).toISOString(),
      endsAt: new Date(now + minutes * 60_000).toISOString(),
      items,
      answers: {},
      texts: {},
      grades: {},
      outcomes: {},
      phase: 'laeuft',
    };
    await store.saveExam(pkg, attempt);
    navigate(href('probeklausur', attempt.id));
  };

  return (
    <div className="page exam">
      <header className="page-head">
        <h1>Probeklausur</h1>
        <p className="lede">Fragen und Original-Übungen aus allen Heften, gewichtet nach den Kernthemen der Klausur, mit Zeitlimit. Nach der Abgabe bewertest du die Übungen selbst anhand der Musterlösung.</p>
      </header>
      <form
        className="exam-start"
        aria-label="Probeklausur starten"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <fieldset className="exam-lengths">
          <legend>Länge</legend>
          {(Object.keys(EXAM_LENGTHS) as ExamLength[]).map((l) => {
            const size = examSize(EXAM_LENGTHS[l]);
            return (
              <label key={l} className="exam-length">
                <input type="radio" name="exam-length" value={l} checked={length === l} onChange={() => setLength(l)} />
                <span className="exam-length-name">
                  {LENGTH_LABEL[l]}, {EXAM_LENGTHS[l]} min
                </span>
                <span className="exam-length-meta">
                  {size.questions} Fragen und {size.exercises} Übungen
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!content.ready}>
            {content.ready ? 'Probeklausur starten' : 'Fragen werden geladen …'}
          </button>
        </div>
      </form>

      <section className="exam-weights" aria-labelledby="weights-h">
        <h2 id="weights-h">Gewichtung</h2>
        <p>Jedes Kernthema bekommt einen Anteil nach der Zahl seiner Kapitel. Kapitel ohne Kernthema teilen sich einen kleinen Rest.</p>
        <ul>
          {weights.map(([t, w]) => (
            <li key={t ?? '-'}>
              <span className="weight-name">{t ?? 'Ohne Kernthema'}</span>
              <span className="weight-bar" aria-hidden="true">
                <span style={{ width: `${(w / sum) * 100}%` }} />
              </span>
              <span className="weight-share">{pct(w / sum)}</span>
            </li>
          ))}
        </ul>
      </section>

      {past.length > 0 && (
        <section className="exam-past" aria-labelledby="past-h">
          <h2 id="past-h">Frühere Versuche</h2>
          <ul>
            {past.map((a) => (
              <li key={a.id}>
                <a href={href('probeklausur', a.id)}>
                  {DATE_TIME.format(new Date(a.startedAt))}, {LENGTH_LABEL[a.length]} ({a.minutes} min)
                </a>
                <span>{a.phase === 'fertig' && a.score ? `${pct(a.score.ratio)} der Punkte` : a.phase === 'bewerten' ? 'Selbstbewertung offen' : 'läuft noch'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------- Durchlauf ---------- */

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Abgabe: Fragen automatisch bewerten, beantwortete in den Fehlerkorb buchen. */
async function submit(pkg: string, attempt: ExamAttempt, content: Content, timedOut: boolean): Promise<void> {
  const outcomes: Record<string, Outcome> = {};
  const answered: { chapterId: string; questionId: string; correct: boolean }[] = [];
  const grades = { ...attempt.grades };
  for (const item of attempt.items) {
    if (item.kind === 'question') {
      const q = content.question(item);
      const a = attempt.answers[item.key];
      const correct = !!q && isCorrect(q, a);
      outcomes[item.key] = { correct };
      if (hasAnswer(a)) answered.push({ chapterId: item.chapterId, questionId: item.questionId, correct });
    } else if (!(attempt.texts[item.key] ?? '').trim()) grades[item.key] = 'nicht';
  }
  const needsGrading = attempt.items.some((i) => i.kind === 'exercise');
  const next: ExamAttempt = { ...attempt, outcomes, grades, phase: needsGrading ? 'bewerten' : 'fertig', submittedAt: new Date().toISOString(), timedOut };
  if (!needsGrading) next.score = gradeExam(next.items, outcomes);
  await store.recordAnswers(pkg, answered, todayIso());
  await store.saveExam(pkg, next);
}

function ExamRun({ attempt, content }: { attempt: ExamAttempt; content: Content }) {
  const { pkg } = useApp();
  const now = useNow();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState(attempt.answers);
  const [texts, setTexts] = useState(attempt.texts);
  const submitting = useRef(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const remaining = Date.parse(attempt.endsAt) - now;
  const latest = { ...attempt, answers, texts };

  // Zwischenstand gebündelt sichern, damit ein Neuladen nichts verliert; nach der Abgabe nicht mehr.
  const dirty = useRef(false);
  const base = useRef(attempt);
  base.current = attempt;
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      if (submitting.current) return;
      dirty.current = false;
      void store.saveExam(pkg, { ...base.current, answers, texts });
    }, 400);
    return () => clearTimeout(t);
  }, [answers, texts, pkg]);
  const setAnswer = (k: string, a: QuizAnswer) => {
    dirty.current = true;
    setAnswers((x) => ({ ...x, [k]: a }));
  };
  const setText = (k: string, v: string) => {
    dirty.current = true;
    setTexts((x) => ({ ...x, [k]: v }));
  };

  const doSubmit = (timedOut: boolean) => {
    if (submitting.current || !content.ready) return;
    submitting.current = true;
    void submit(pkg, latest, content, timedOut);
  };

  useEffect(() => {
    if (remaining <= 0) doSubmit(true);
  });

  const go = (n: number) => {
    setI(n);
    headRef.current?.focus();
  };

  const item = attempt.items[i];
  const answeredCount = attempt.items.filter((x) => (x.kind === 'question' ? hasAnswer(answers[x.key]) : (texts[x.key] ?? '').trim())).length;
  const minutesLeft = Math.ceil(remaining / 60_000);
  const announce = remaining <= 60_000 ? 'Noch 1 Minute.' : remaining <= 300_000 ? 'Noch 5 Minuten.' : remaining <= 600_000 ? 'Noch 10 Minuten.' : '';
  const q = content.question(item);
  const ex = content.exercise(item);

  return (
    <div className="page exam exam-run">
      <header className="page-head exam-head">
        <div>
          <p className="crumb">
            Probeklausur, {LENGTH_LABEL[attempt.length]} ({attempt.minutes} min)
          </p>
          <h1 ref={headRef} tabIndex={-1}>
            Aufgabe {i + 1} von {attempt.items.length}
          </h1>
        </div>
        <div className={`exam-clock${remaining <= 300_000 ? ' exam-clock-low' : ''}`}>
          <span className="exam-clock-label">Restzeit</span>
          <span role="timer" aria-label={`Restzeit etwa ${minutesLeft} Minuten`} className="exam-clock-time">
            {mmss(remaining)}
          </span>
        </div>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </header>

      <nav className="exam-nav" aria-label="Aufgaben der Probeklausur">
        <ol>
          {attempt.items.map((x, n) => {
            const done = x.kind === 'question' ? hasAnswer(answers[x.key]) : !!(texts[x.key] ?? '').trim();
            return (
              <li key={x.key}>
                <button type="button" className={`exam-nav-btn${done ? ' done' : ''}${x.kind === 'exercise' ? ' ex' : ''}`} aria-current={n === i ? 'step' : undefined} onClick={() => go(n)}>
                  {n + 1}
                  <span className="sr-only">
                    , {x.kind === 'question' ? 'Frage' : 'Übung'}
                    {done ? ', beantwortet' : ', offen'}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="quiz-card exam-card">
        {item.kind === 'question' && q && (
          <>
            <p className="flash-side">Frage, automatisch bewertet</p>
            <QuizQuestionField key={item.key} q={q} answer={answers[item.key]} setAnswer={(a: QuizAnswer) => setAnswer(item.key, a)} checked={false} />
          </>
        )}
        {item.kind === 'exercise' && ex && (
          <>
            <p className="flash-side">Übung {ex.heftId} {ex.label}, Selbstbewertung nach Abgabe</p>
            {ex.contextHtml && (
              <details className="exercise-context">
                <summary>Ausgangssituation</summary>
                <Html pkg={pkg} html={ex.contextHtml} />
              </details>
            )}
            <Html pkg={pkg} html={ex.questionHtml} className="exercise-question" />
            <label className="field-label" htmlFor={`exam-${item.key}`}>
              Deine Antwort
            </label>
            <textarea id={`exam-${item.key}`} className="exercise-answer" rows={6} value={texts[item.key] ?? ''} onChange={(e) => setText(item.key, e.target.value)} />
          </>
        )}
        {!q && !ex && <p className="notice">Diese Aufgabe ist im Paket nicht mehr vorhanden und zählt nicht.</p>}
        <div className="form-actions exam-pager">
          <button type="button" className="btn btn-quiet" disabled={i === 0} onClick={() => go(i - 1)}>
            Vorige Aufgabe
          </button>
          {i + 1 < attempt.items.length && (
            <button type="button" className="btn btn-primary" onClick={() => go(i + 1)}>
              Nächste Aufgabe
            </button>
          )}
        </div>
      </div>

      <div className="exam-submit">
        <p>
          {answeredCount} von {attempt.items.length} Aufgaben bearbeitet.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => doSubmit(false)} disabled={!content.ready}>
          Abgeben
        </button>
      </div>
    </div>
  );
}

/* ---------- Selbstbewertung ---------- */

function ExamGrading({ attempt, content }: { attempt: ExamAttempt; content: Content }) {
  const { pkg } = useApp();
  const [grades, setGrades] = useState(attempt.grades);
  const exItems = attempt.items.filter((i) => i.kind === 'exercise');
  const missing = exItems.filter((i) => !grades[i.key]).length;

  const finish = async () => {
    const outcomes = { ...attempt.outcomes };
    for (const i of exItems) outcomes[i.key] = { grade: grades[i.key] };
    const r = gradeExam(attempt.items, outcomes);
    await store.saveExam(pkg, { ...attempt, grades, outcomes, phase: 'fertig', score: { points: r.points, max: r.max, ratio: r.ratio } });
  };

  return (
    <div className="page exam exam-grading">
      <header className="page-head">
        <p className="crumb">Probeklausur, {DATE_TIME.format(new Date(attempt.startedAt))}</p>
        <h1>Übungen selbst bewerten</h1>
        <p className="lede">
          {attempt.timedOut ? 'Die Zeit ist abgelaufen, die Probeklausur wurde automatisch abgegeben. ' : 'Abgegeben. '}
          Die Fragen sind bewertet. Vergleiche jetzt deine Antworten mit der Musterlösung.
        </p>
      </header>
      <ol className="grade-list">
        {exItems.map((item) => {
          const ex = content.exercise(item);
          if (!ex) return null;
          const text = (attempt.texts[item.key] ?? '').trim();
          return (
            <li key={item.key} className="grade-item">
              <h2>
                {ex.heftId} {ex.label}
              </h2>
              <Html pkg={pkg} html={ex.questionHtml} className="exercise-question" />
              <div className="grade-compare">
                <section aria-label={`Deine Antwort zu ${ex.label}`}>
                  <p className="grade-label">Deine Antwort</p>
                  <p className="grade-own">{text || 'Keine Antwort abgegeben.'}</p>
                </section>
                <section aria-label={`Musterlösung zu ${ex.label}`} className="exercise-solution">
                  <p className="grade-label">Musterlösung</p>
                  <Html pkg={pkg} html={ex.solutionHtml ?? ''} />
                </section>
              </div>
              <fieldset className="status-switch grade-switch">
                <legend>Selbstbewertung {ex.label}</legend>
                {(Object.keys(GRADE_LABEL) as SelfGrade[]).map((g) => (
                  <label key={g} className={`status-option grade-${g}`}>
                    <input type="radio" name={`grade-${item.key}`} checked={grades[item.key] === g} onChange={() => setGrades((x) => ({ ...x, [item.key]: g }))} />
                    <span>{GRADE_LABEL[g]}</span>
                  </label>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" disabled={missing > 0} onClick={() => void finish()}>
          Auswertung anzeigen
        </button>
        {missing > 0 && <span>Noch {missing === 1 ? '1 Übung' : `${missing} Übungen`} ohne Bewertung.</span>}
      </div>
    </div>
  );
}

/* ---------- Auswertung ---------- */

function ExamResultView({ attempt, content }: { attempt: ExamAttempt; content: Content }) {
  const { manifest } = useApp();
  const result = gradeExam(attempt.items, attempt.outcomes);
  const v = verdict(result.ratio);
  const chapter = (id: string) => manifest.chapters.find((c) => c.id === id);
  const wrong = attempt.items.filter((i) => i.kind === 'question' && !attempt.outcomes[i.key]?.correct);

  return (
    <div className="page exam exam-result">
      <header className="page-head">
        <p className="crumb">
          Probeklausur, {DATE_TIME.format(new Date(attempt.startedAt))}, {LENGTH_LABEL[attempt.length]} ({attempt.minutes} min)
        </p>
        <h1>
          Auswertung
          {v.cls === 'ok' && <Celebrate />}
        </h1>
        <p className="lede">
          {String(result.points).replace('.', ',')} von {result.max} Punkten ({pct(result.ratio)}). Fragen: {result.questions.correct} von {result.questions.total} richtig. Übungen: {String(result.exercises.points).replace('.', ',')} von {result.exercises.max} Punkten.
          {attempt.timedOut ? ' Abgabe bei Zeitablauf.' : ''}
        </p>
      </header>
      <p className={`exam-verdict verdict-${v.cls}`}>
        <span aria-hidden="true">{v.symbol}</span> Gesamt {v.text}
      </p>

      <section aria-labelledby="topics-h" className="exam-topics">
        <h2 id="topics-h">Ergebnis je Kernthema</h2>
        <ul>
          {result.byTopic.map((t) => {
            const tv = verdict(t.ratio);
            return (
              <li key={t.topic ?? '-'} className={`topic-result verdict-${tv.cls}`}>
                <div className="topic-result-head">
                  <span className="topic-name">{t.topic ?? 'Ohne Kernthema'}</span>
                  <span className="topic-verdict">
                    <span aria-hidden="true">{tv.symbol}</span> {tv.text}
                  </span>
                  <span className="topic-score">
                    {String(t.points).replace('.', ',')} von {t.max} Punkten ({pct(t.ratio)})
                  </span>
                </div>
                <span className="topic-meter" aria-hidden="true">
                  <span style={{ width: `${t.ratio * 100}%` }} />
                </span>
                {t.weakChapters.length > 0 && (
                  <p className="topic-links">
                    Wiederholen:{' '}
                    {t.weakChapters.map((w, n) => {
                      const c = chapter(w.chapterId);
                      return (
                        <span key={w.chapterId}>
                          {n > 0 && ', '}
                          <a href={href('kapitel', w.chapterId)}>{c ? `${c.heftId} K${c.number} ${c.title}` : w.chapterId}</a>
                        </span>
                      );
                    })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {wrong.length > 0 && (
        <section aria-labelledby="exam-wrong-h" className="wrong-list">
          <h2 id="exam-wrong-h">Nicht richtig beantwortete Fragen</h2>
          <p>
            Beantwortete, aber falsche Fragen liegen jetzt im <a href={href('wiederholung')}>Fehlerkorb</a>.
          </p>
          <ul>
            {wrong.map((item) => {
              const q = content.question(item);
              if (!q) return null;
              return (
                <li key={item.key}>
                  <p className="q-text">{q.question}</p>
                  <p>{q.explanation}</p>
                  <p className="q-ref">
                    {chapter(item.chapterId)?.title}, Abschnitt {q.sectionRef}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="form-actions">
        <a className="btn btn-primary" href={href('probeklausur')}>
          Neue Probeklausur
        </a>
        <a className="btn btn-quiet" href={href()}>
          Zur Übersicht
        </a>
      </div>
    </div>
  );
}

export function ExamView({ id }: { id?: string }) {
  const { exams } = useApp();
  const content = useExamContent();
  if (!id) return <ExamStart content={content} />;
  const attempt = exams[id];
  if (!attempt) return <p className="notice">Diesen Versuch gibt es nicht. <a href={href('probeklausur')}>Zur Probeklausur</a></p>;
  if (!content.ready) return <p className="loading">Probeklausur wird geladen …</p>;
  if (attempt.phase === 'laeuft') return <ExamRun key={attempt.id} attempt={attempt} content={content} />;
  if (attempt.phase === 'bewerten') return <ExamGrading key={attempt.id} attempt={attempt} content={content} />;
  return <ExamResultView attempt={attempt} content={content} />;
}
