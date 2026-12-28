import type { QuizQuestion } from '../../schema/package';
import type { QuizAnswer } from '../grading';

export function hasAnswer(a: QuizAnswer | undefined): boolean {
  if (!a) return false;
  return a.type === 'mc' ? a.selected.length > 0 : a.text.trim().length > 0;
}

/** Eine Quizfrage als Formularfeld: Mehrfachauswahl oder Kurzantwort. */
export function QuizQuestionField({ q, answer, setAnswer, checked }: { q: QuizQuestion; answer: QuizAnswer | undefined; setAnswer: (a: QuizAnswer) => void; checked: boolean }) {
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

/** Rückmeldung nach dem Prüfen; bei Kurzantworten kann man sich selbst als richtig werten. */
export function QuizFeedback({ q, correct, onSelfMark, xp = 0, multiplier = 1 }: { q: QuizQuestion; correct: boolean; onSelfMark: () => void; xp?: number; multiplier?: number }) {
  return (
    <div className={`feedback ${correct ? 'right' : 'wrong'}`} role="status">
      <p className="feedback-verdict">{correct ? 'Richtig.' : 'Nicht ganz.'}</p>
      {correct && xp > 0 && (
        <p className="feedback-xp" data-testid="feedback-xp">
          +{xp} XP{multiplier > 1 ? ` · Combo ×${multiplier}` : ''}
        </p>
      )}
      {q.type === 'short' && !correct && <p>Erwartet wird zum Beispiel: {q.accepted.join(', ')}</p>}
      <p>{q.explanation}</p>
      <p className="q-ref">Im Heft: Abschnitt {q.sectionRef}</p>
      {q.type === 'short' && !correct && (
        <button type="button" className="btn btn-quiet" onClick={onSelfMark}>
          Meine Antwort war sinngemäß richtig
        </button>
      )}
    </div>
  );
}
