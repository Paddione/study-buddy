import { describe, expect, it } from 'vitest';
import { addDays, applyAnswer, BOX_INTERVALS, buildRound, cardKey, dueCards, reviewCard, ROUND_LIMIT, type CardState } from '../../src/review/review.js';

const today = '2027-01-10';

describe('review: Leitner-Kasten', () => {
  it('schiebt gewusste Karten ein Fach höher und plant nach dem Abstand des neuen Fachs', () => {
    const first = reviewCard(undefined, true, today);
    expect(first).toEqual({ box: 2, due: addDays(today, 2), reviewedAt: today });
    let s: CardState = first;
    for (const box of [3, 4, 5]) {
      s = reviewCard(s, true, today);
      expect(s.box).toBe(box);
      expect(s.due).toBe(addDays(today, BOX_INTERVALS[box - 1]));
    }
    s = reviewCard(s, true, today);
    expect(s).toMatchObject({ box: 5, due: addDays(today, 16) });
  });

  it('schickt nicht gewusste Karten zurück in Fach 1', () => {
    expect(reviewCard({ box: 4, due: today, reviewedAt: '2027-01-02' }, false, today)).toEqual({ box: 1, due: '2027-01-11', reviewedAt: today });
    expect(reviewCard(undefined, false, today).box).toBe(1);
  });

  it('kennt die Abstände 1, 2, 4, 8 und 16 Tage', () => {
    expect([...BOX_INTERVALS]).toEqual([1, 2, 4, 8, 16]);
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });

  it('macht neue Karten erst fällig, wenn das Kapitel geöffnet wurde, und alte nach ihrem Termin', () => {
    const items = [
      { key: cardKey('K1-U1', 0), chapterId: 'K1' },
      { key: cardKey('K1-U1', 1), chapterId: 'K1' },
      { key: cardKey('K2-U1', 0), chapterId: 'K2' },
    ];
    expect(dueCards({ items, opened: {}, cards: {}, today })).toEqual([]);
    const opened = { K1: { at: today } };
    expect(dueCards({ items, opened, cards: {}, today }).map((c) => c.key)).toEqual([cardKey('K1-U1', 0), cardKey('K1-U1', 1)]);
    const cards: Record<string, CardState> = {
      [cardKey('K1-U1', 0)]: { box: 2, due: '2027-01-11', reviewedAt: '2027-01-09' },
      [cardKey('K1-U1', 1)]: { box: 3, due: '2027-01-10', reviewedAt: '2027-01-06' },
      [cardKey('K2-U1', 0)]: { box: 1, due: '2027-01-09', reviewedAt: '2027-01-08' },
    };
    expect(dueCards({ items, opened, cards, today }).map((c) => [c.key, c.box])).toEqual([
      [cardKey('K1-U1', 1), 3],
      [cardKey('K2-U1', 0), 1],
    ]);
    expect(dueCards({ items, opened, cards, today: '2027-01-11' })).toHaveLength(3);
  });
});

describe('review: Fehlerkorb', () => {
  const ref = { chapterId: 'K1', questionId: 'q3' };

  it('legt falsche Antworten in den Korb und ignoriert richtige außerhalb des Korbs', () => {
    expect(applyAnswer(undefined, true, ref, today)).toBeNull();
    expect(applyAnswer(undefined, false, ref, today)).toEqual({ ...ref, streak: 0, addedAt: today, updatedAt: today });
  });

  it('entlässt eine Frage erst nach zwei richtigen Antworten in Folge', () => {
    let s = applyAnswer(undefined, false, ref, '2027-01-01');
    s = applyAnswer(s!, true, ref, '2027-01-02');
    expect(s).toMatchObject({ streak: 1, addedAt: '2027-01-01' });
    s = applyAnswer(s!, false, ref, '2027-01-03');
    expect(s).toMatchObject({ streak: 0, addedAt: '2027-01-01', updatedAt: '2027-01-03' });
    s = applyAnswer(s!, true, ref, '2027-01-04');
    expect(s?.streak).toBe(1);
    expect(applyAnswer(s!, true, ref, '2027-01-05')).toBeNull();
  });
});

describe('review: Rundenzusammenstellung', () => {
  const chapters = [
    { id: 'A', core: false },
    { id: 'B', core: true },
    { id: 'C', core: true },
  ];
  const cards = (chapterId: string, n: number) => Array.from({ length: n }, (_, i) => ({ key: cardKey(`${chapterId}-U1`, i), chapterId }));
  const question = (chapterId: string, questionId: string) => ({ key: `${chapterId}#${questionId}`, chapterId, questionId });

  it('nimmt Kernthemen-Kapitel zuerst und mischt Karten mit Fehlerkorb-Fragen', () => {
    const round = buildRound({ cards: [...cards('A', 2), ...cards('C', 2), ...cards('B', 1)], questions: [question('A', 'q1'), question('C', 'q2')], chapters });
    expect(round.map((r) => `${r.kind[0]}:${r.chapterId}`)).toEqual(['q:C', 'c:B', 'c:C', 'c:C', 'q:A', 'c:A', 'c:A']);
  });

  it('begrenzt die Runde auf 20 Elemente und füllt sie mit Kernthemen zuerst', () => {
    const round = buildRound({ cards: [...cards('A', 30), ...cards('B', 15)], questions: [question('B', 'q1'), question('A', 'q9')], chapters });
    expect(ROUND_LIMIT).toBe(20);
    expect(round).toHaveLength(20);
    expect(round.slice(0, 16).every((r) => r.chapterId === 'B')).toBe(true);
    expect(round.filter((r) => r.kind === 'question').map((r) => r.chapterId)).toEqual(['B', 'A']);
    expect(new Set(round.map((r) => r.key)).size).toBe(20);
  });

  it('liefert eine leere Runde, wenn nichts fällig ist', () => {
    expect(buildRound({ cards: [], questions: [], chapters })).toEqual([]);
  });
});
