import { useId } from 'react';
import type { ExerciseChoice } from '../../schema/package';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Multiple-Choice-Fragen einer Übung (je Teilaufgabe eine). Ein Klick wertet sofort aus:
 * die gewählte Option wird grün oder rot, bei falscher Wahl ist die richtige Option markiert.
 */
export function ExerciseChoices({ questions, selected, onSelect }: { questions: ExerciseChoice[]; selected: (number | null)[]; onSelect: (index: number, option: number | null) => void }) {
  const base = useId();
  const answered = questions.filter((_, i) => selected[i] != null);
  const right = questions.filter((q, i) => selected[i] === q.correct).length;
  return (
    <section className="ex-mc" aria-label="Multiple Choice">
      <p className="ex-mc-head">
        <span>Multiple Choice</span>
        {answered.length > 0 && (
          <span className="ex-mc-score">
            {right} von {questions.length} richtig
          </span>
        )}
      </p>
      {questions.map((q, i) => {
        const pick = selected[i] ?? null;
        const done = pick != null;
        const ok = pick === q.correct;
        const qid = `${base}-q${i}`;
        return (
          <div key={i} className="ex-mc-item">
            <p id={qid} className="ex-mc-question">
              {q.part && <span className="ex-mc-part">{q.part})</span>} {q.question}
            </p>
            <div role="group" aria-labelledby={qid} className="ex-mc-options">
              {q.options.map((o, j) => {
                const state = !done ? '' : j === q.correct ? 'right' : j === pick ? 'wrong' : 'muted';
                return (
                  <button
                    key={j}
                    type="button"
                    className={`ex-mc-option ${state}`}
                    aria-disabled={done}
                    aria-pressed={done ? j === pick : undefined}
                    onClick={() => !done && onSelect(i, j)}
                  >
                    <span className="ex-mc-letter" aria-hidden="true">
                      {LETTERS[j]}
                    </span>
                    <span>{o}</span>
                    {done && j === q.correct && <span className="sr-only"> (richtige Antwort)</span>}
                  </button>
                );
              })}
            </div>
            <div className="ex-mc-feedback" role="status">
              {done && (
                <div className={`feedback ${ok ? 'right' : 'wrong'}`}>
                  <p className="feedback-verdict">{ok ? 'Richtig.' : `Falsch. Richtig ist ${LETTERS[q.correct]}: ${q.options[q.correct]}`}</p>
                  <p>{q.explanation}</p>
                  {q.sectionRef && <p className="q-ref">Im Heft: Abschnitt {q.sectionRef}</p>}
                  <button type="button" className="btn btn-quiet" onClick={() => onSelect(i, null)}>
                    Nochmal
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
