/**
 * Wiederholung: Leitner-Kasten für die Übungsfragen (Selbsttest) und Fehlerkorb für Quizfragen.
 * Reine Funktionen, Datumsangaben als ISO-Tag (YYYY-MM-DD).
 */

/** Abstand in Tagen je Fach (Fach 1 … 5). */
export const BOX_INTERVALS = [1, 2, 4, 8, 16] as const;
export const MAX_BOX = BOX_INTERVALS.length;
export const ROUND_LIMIT = 20;
/** Richtige Antworten in Folge, nach denen eine Frage den Fehlerkorb verlässt. */
export const MISTAKE_EXIT_STREAK = 2;

export interface CardState {
  box: number;
  due: string;
  reviewedAt: string;
}

export interface MistakeState {
  chapterId: string;
  questionId: string;
  /** richtige Antworten in Folge seit dem letzten Fehler */
  streak: number;
  addedAt: string;
  updatedAt: string;
}

/** Karteikarte = eine Selbsttest-Frage einer Übung (Index der Frage innerhalb der Übung). */
export const cardKey = (exerciseId: string, index: number) => `ex:${exerciseId}#${index}`;
export const mistakeKey = (chapterId: string, questionId: string) => `${chapterId}#${questionId}`;

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Neuer Kartenstand nach einer Abfrage. Neue Karten starten in Fach 1. */
export function reviewCard(prev: CardState | undefined, known: boolean, today: string): CardState {
  const from = prev?.box ?? 1;
  const box = known ? Math.min(MAX_BOX, from + 1) : 1;
  return { box, due: addDays(today, BOX_INTERVALS[box - 1]), reviewedAt: today };
}

export interface DueCard {
  key: string;
  chapterId: string;
  box: number;
}

/**
 * Fällige Karten: neue Karten geöffneter Kapitel sowie Karten, deren Termin erreicht ist.
 * `items` in Paketreihenfolge, je Karte mit dem Kapitel, dem sie zugeordnet ist.
 */
export function dueCards(input: { items: { key: string; chapterId: string }[]; opened: Record<string, unknown>; cards: Record<string, CardState>; today: string }): DueCard[] {
  const out: DueCard[] = [];
  for (const it of input.items) {
    const s = input.cards[it.key];
    if (s ? s.due <= input.today : it.chapterId in input.opened) out.push({ key: it.key, chapterId: it.chapterId, box: s?.box ?? 1 });
  }
  return out;
}

/**
 * Fehlerkorb nach einer Antwort. Rückgabe `null` heißt: Frage liegt nicht (mehr) im Korb.
 * Falsch → in den Korb, Serie 0. Richtig → Serie + 1, ab `MISTAKE_EXIT_STREAK` raus.
 */
export function applyAnswer(prev: MistakeState | undefined, correct: boolean, ref: { chapterId: string; questionId: string }, now: string): MistakeState | null {
  if (!correct) return { chapterId: ref.chapterId, questionId: ref.questionId, streak: 0, addedAt: prev?.addedAt ?? now, updatedAt: now };
  if (!prev) return null;
  const streak = prev.streak + 1;
  return streak >= MISTAKE_EXIT_STREAK ? null : { ...prev, streak, updatedAt: now };
}

export type RoundItem = { kind: 'card'; key: string; chapterId: string } | { kind: 'question'; key: string; chapterId: string; questionId: string };

/**
 * Wiederholungsrunde: Kernthemen-Kapitel zuerst (in Paketreihenfolge), innerhalb jeder Gruppe
 * Karten und Fehlerkorb-Fragen abwechselnd, höchstens `limit` Elemente.
 */
export function buildRound(input: {
  cards: { key: string; chapterId: string }[];
  questions: { key: string; chapterId: string; questionId: string }[];
  chapters: { id: string; core: boolean }[];
  limit?: number;
}): RoundItem[] {
  const order = new Map(input.chapters.map((c, i) => [c.id, i]));
  const core = new Set(input.chapters.filter((c) => c.core).map((c) => c.id));
  const rank = (chapterId: string) => order.get(chapterId) ?? Number.MAX_SAFE_INTEGER;
  const cards: RoundItem[] = input.cards.map((c) => ({ kind: 'card', key: c.key, chapterId: c.chapterId }));
  const questions: RoundItem[] = input.questions.map((q) => ({ kind: 'question', key: q.key, chapterId: q.chapterId, questionId: q.questionId }));
  const byChapter = (a: RoundItem, b: RoundItem) => rank(a.chapterId) - rank(b.chapterId);

  const mix = (isCore: boolean) => {
    const cs = cards.filter((x) => core.has(x.chapterId) === isCore).sort(byChapter);
    const qs = questions.filter((x) => core.has(x.chapterId) === isCore).sort(byChapter);
    const out: RoundItem[] = [];
    for (let i = 0; i < Math.max(cs.length, qs.length); i++) {
      if (i < qs.length) out.push(qs[i]);
      if (i < cs.length) out.push(cs[i]);
    }
    return out;
  };
  return [...mix(true), ...mix(false)].slice(0, input.limit ?? ROUND_LIMIT);
}
