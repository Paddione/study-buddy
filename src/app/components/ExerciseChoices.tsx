import { useId, useState, type FormEvent } from 'react';
import type { ExerciseChoice, ExerciseMatch, ExerciseNumeric, ExerciseQuestion, ExerciseText } from '../../schema/package';
import { formatNumber, isAnswered, isCorrect, parseNumber, type QuestionAnswer } from '../exercise-answers';

const LETTERS = ['A', 'B', 'C', 'D'];

type OnAnswer = (index: number, answer: QuestionAnswer) => void;

/**
 * Interaktive Fragen einer Übung (je Teilaufgabe eine), sofort ausgewertet:
 * Einfachauswahl, Zuordnung (Auswahlliste je Element), Zahlen- und Texteingabe.
 */
/** `retry = false` blendet „Nochmal“ aus (Karteikasten: eine Antwort je Abfrage). */
export function ExerciseChoices({ questions, selected, onSelect, retry = true, label = 'Selbsttest' }: { questions: ExerciseQuestion[]; selected: QuestionAnswer[]; onSelect: OnAnswer; retry?: boolean; label?: string }) {
  const base = useId();
  const answered = questions.filter((q, i) => isAnswered(q, selected[i]));
  const right = questions.filter((q, i) => isCorrect(q, selected[i])).length;
  return (
    <section className="ex-mc" aria-label={label}>
      <p className="ex-mc-head">
        <span>{label}</span>
        {answered.length > 0 && (
          <span className="ex-mc-score">
            {right} von {questions.length} richtig
          </span>
        )}
      </p>
      {questions.map((q, i) => {
        const qid = `${base}-q${i}`;
        const a = selected[i] ?? null;
        return (
          <div key={i} className="ex-mc-item">
            {q.context && <p className="ex-mc-context">{q.context}</p>}
            <p id={qid} className="ex-mc-question">
              {q.part && <span className="ex-mc-part">{q.part})</span>} {q.question}
            </p>
            {q.type === 'match' ? (
              <MatchQuestion q={q} qid={qid} answer={a} onAnswer={(v) => onSelect(i, v)} />
            ) : q.type === 'numeric' || q.type === 'text' ? (
              <InputQuestion key={a == null ? 'open' : 'done'} q={q} qid={qid} answer={a} onAnswer={(v) => onSelect(i, v)} />
            ) : (
              <ChoiceQuestion q={q} qid={qid} answer={a} onAnswer={(v) => onSelect(i, v)} />
            )}
            <div className="ex-mc-feedback" role="status">
              {isAnswered(q, a) && <Feedback q={q} answer={a} onReset={retry ? () => onSelect(i, null) : undefined} />}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function ChoiceQuestion({ q, qid, answer, onAnswer }: { q: ExerciseChoice; qid: string; answer: QuestionAnswer; onAnswer: (v: number) => void }) {
  const pick = typeof answer === 'number' ? answer : null;
  const done = pick != null;
  return (
    <div role="group" aria-labelledby={qid} className="ex-mc-options">
      {q.options.map((o, j) => {
        const state = !done ? '' : j === q.correct ? 'right' : j === pick ? 'wrong' : 'muted';
        return (
          <button key={j} type="button" className={`ex-mc-option ${state}`} aria-disabled={done} aria-pressed={done ? j === pick : undefined} onClick={() => !done && onAnswer(j)}>
            <span className="ex-mc-letter" aria-hidden="true">
              {LETTERS[j]}
            </span>
            <span>{o}</span>
            {done && j === q.correct && <span className="sr-only"> (richtige Antwort)</span>}
          </button>
        );
      })}
    </div>
  );
}

function MatchQuestion({ q, qid, answer, onAnswer }: { q: ExerciseMatch; qid: string; answer: QuestionAnswer; onAnswer: (v: (number | null)[]) => void }) {
  const picks = Array.isArray(answer) ? answer : [];
  const choose = (k: number, value: string) => {
    if (value === '') return;
    onAnswer(q.items.map((_, j) => (j === k ? Number(value) : (picks[j] ?? null))));
  };
  return (
    <div role="group" aria-labelledby={qid} className="ex-match">
      {q.items.map((it, k) => {
        const pick = picks[k] ?? null;
        const done = pick != null;
        const ok = pick === it.answer;
        const sid = `${qid}-i${k}`;
        return (
          <div key={k} className={`ex-match-row ${done ? (ok ? 'right' : 'wrong') : ''}`}>
            <label htmlFor={sid} className="ex-match-label">
              {it.label}
            </label>
            <select id={sid} className="ex-match-select" value={pick ?? ''} disabled={done} onChange={(e) => choose(k, e.target.value)}>
              <option value="">– zuordnen –</option>
              {q.options.map((o, j) => (
                <option key={j} value={j}>
                  {o}
                </option>
              ))}
            </select>
            {done && (
              <span className="ex-match-verdict">
                {ok ? (
                  <>
                    <span aria-hidden="true">✓</span>
                    <span className="sr-only">richtig</span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">✗</span> <span className="sr-only">falsch, </span>richtig: {q.options[it.answer]}
                  </>
                )}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function InputQuestion({ q, qid, answer, onAnswer }: { q: ExerciseNumeric | ExerciseText; qid: string; answer: QuestionAnswer; onAnswer: (v: string) => void }) {
  const done = typeof answer === 'string' && answer.trim() !== '';
  const [draft, setDraft] = useState(done ? answer : '');
  const [hint, setHint] = useState('');
  const iid = `${qid}-input`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (done || !draft.trim()) return;
    if (q.type === 'numeric' && parseNumber(draft) == null) {
      setHint('Bitte eine Zahl eingeben, z. B. 18,88.');
      return;
    }
    setHint('');
    onAnswer(draft.trim());
  };
  const state = !done ? '' : isCorrect(q, answer) ? 'right' : 'wrong';
  return (
    <form className={`ex-input ${state}`} onSubmit={submit} aria-labelledby={qid}>
      <label htmlFor={iid} className="sr-only">
        Deine Eingabe
      </label>
      <input
        id={iid}
        className="ex-input-field"
        type="text"
        inputMode={q.type === 'numeric' ? 'decimal' : 'text'}
        autoComplete="off"
        spellCheck={false}
        placeholder={q.type === 'text' ? q.placeholder : 'Zahl'}
        value={draft}
        readOnly={done}
        onChange={(e) => setDraft(e.target.value)}
      />
      {q.type === 'numeric' && q.unit && <span className="ex-input-unit">{q.unit}</span>}
      {!done && (
        <button type="submit" className="btn btn-quiet">
          Prüfen
        </button>
      )}
      {hint && <p className="ex-input-hint">{hint}</p>}
    </form>
  );
}

export function solutionText(q: ExerciseQuestion): string {
  if (q.type === 'match') return q.items.map((it) => `${it.label} → ${q.options[it.answer]}`).join('; ');
  if (q.type === 'numeric') return `${formatNumber(q.answer)}${q.unit ? ` ${q.unit}` : ''}`;
  if (q.type === 'text') return q.accept[0];
  return `${LETTERS[q.correct]}: ${q.options[q.correct]}`;
}

function Feedback({ q, answer, onReset }: { q: ExerciseQuestion; answer: QuestionAnswer; onReset?: () => void }) {
  const ok = isCorrect(q, answer);
  const wrongItems = q.type === 'match' && Array.isArray(answer) ? q.items.filter((it, k) => answer[k] !== it.answer).length : 0;
  const verdict = ok
    ? 'Richtig.'
    : q.type === 'match'
      ? `${q.items.length - wrongItems} von ${q.items.length} richtig zugeordnet.`
      : `Falsch. Richtig ist ${solutionText(q)}`;
  return (
    <div className={`feedback ${ok ? 'right' : 'wrong'}`}>
      <p className="feedback-verdict">{verdict}</p>
      <p>{q.explanation}</p>
      {q.sectionRef && <p className="q-ref">Im Heft: Abschnitt {q.sectionRef}</p>}
      {onReset && (
        <button type="button" className="btn btn-quiet" onClick={onReset}>
          Nochmal
        </button>
      )}
    </div>
  );
}
