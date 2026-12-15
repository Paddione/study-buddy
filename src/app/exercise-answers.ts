import type { ExerciseQuestion } from '../schema/package';

/**
 * Antwort auf eine interaktive Übungsfrage:
 * Einfachauswahl → Optionsindex, Zuordnung → Kategorie je Element, Zahl/Text → geprüfte Eingabe.
 */
export type QuestionAnswer = number | (number | null)[] | string | null;

/** Deutsche und englische Zahlschreibweisen: "18,88", "1.380", "2.480 t", "0.67 %", "-3". */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, '').replace(/[^0-9,.\-+]/g, '');
  if (!/\d/.test(s)) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Vergleichsform für Texteingaben: Groß-/Kleinschreibung und Leerzeichen egal. */
export const normText = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');

export function isAnswered(q: ExerciseQuestion, a: QuestionAnswer | undefined): boolean {
  if (a == null) return false;
  if (q.type === 'match') return Array.isArray(a) && q.items.every((_, i) => a[i] != null);
  if (q.type === 'numeric' || q.type === 'text') return typeof a === 'string' && a.trim() !== '';
  return typeof a === 'number';
}

export function isCorrect(q: ExerciseQuestion, a: QuestionAnswer | undefined): boolean {
  if (!isAnswered(q, a)) return false;
  if (q.type === 'match') return q.items.every((it, i) => (a as (number | null)[])[i] === it.answer);
  if (q.type === 'numeric') {
    const n = parseNumber(a as string);
    return n != null && Math.abs(n - q.answer) <= q.tolerance + 1e-9;
  }
  if (q.type === 'text') return q.accept.some((v) => normText(v) === normText(a as string));
  return a === q.correct;
}

export const formatNumber = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 6 });
