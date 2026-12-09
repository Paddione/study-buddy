import type { QuizQuestion } from '../schema/package';

export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export type QuizAnswer = { type: 'mc'; selected: number[] } | { type: 'short'; text: string; selfMarkedCorrect?: boolean };

/** MC: genau die richtigen Optionen. Kurzantwort: enthält einen akzeptierten Begriff, oder selbst als richtig markiert. */
export function isCorrect(q: QuizQuestion, a: QuizAnswer | undefined): boolean {
  if (!a) return false;
  if (q.type === 'mc' && a.type === 'mc') {
    const sel = [...new Set(a.selected)].sort();
    const cor = [...new Set(q.correct)].sort();
    return sel.length === cor.length && sel.every((v, i) => v === cor[i]);
  }
  if (q.type === 'short' && a.type === 'short') {
    if (a.selfMarkedCorrect) return true;
    const text = ` ${normalizeAnswer(a.text)} `;
    if (!text.trim()) return false;
    return q.accepted.some((acc) => {
      const n = normalizeAnswer(acc);
      return n.length > 0 && text.includes(` ${n} `);
    });
  }
  return false;
}

export function score(questions: QuizQuestion[], answers: Record<string, QuizAnswer>): number {
  if (!questions.length) return 0;
  return questions.filter((q) => isCorrect(q, answers[q.id])).length / questions.length;
}
