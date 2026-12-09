import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { isCorrect, normalizeAnswer, score } from '../../src/app/grading.js';
import { store } from '../../src/app/store.js';
import type { QuizQuestion } from '../../src/schema/package.js';

const mc: QuizQuestion = { id: 'a', type: 'mc', question: 'Welche?', options: ['x', 'y', 'z'], correct: [0, 2], explanation: 'weil so', sectionRef: '1' };
const short: QuizQuestion = { id: 'b', type: 'short', question: 'Wer trennt Broadcasts?', accepted: ['Router', 'Layer-3-Switch'], explanation: 'weil so', sectionRef: '1' };

describe('Quiz-Bewertung', () => {
  it('verlangt bei MC genau die richtigen Optionen', () => {
    expect(isCorrect(mc, { type: 'mc', selected: [2, 0] })).toBe(true);
    expect(isCorrect(mc, { type: 'mc', selected: [0] })).toBe(false);
    expect(isCorrect(mc, { type: 'mc', selected: [0, 1, 2] })).toBe(false);
  });

  it('akzeptiert Kurzantworten mit Schlüsselbegriff, unabhängig von Schreibweise', () => {
    expect(normalizeAnswer('Layer-3 Switch!')).toBe('layer 3 switch');
    expect(isCorrect(short, { type: 'short', text: 'ein ROUTER natürlich' })).toBe(true);
    expect(isCorrect(short, { type: 'short', text: 'layer 3 switch' })).toBe(true);
    expect(isCorrect(short, { type: 'short', text: 'Routerkonfiguration' })).toBe(false);
    expect(isCorrect(short, { type: 'short', text: 'Bridge', selfMarkedCorrect: true })).toBe(true);
    expect(score([mc, short], { a: { type: 'mc', selected: [0, 2] }, b: { type: 'short', text: 'Hub' } })).toBe(0.5);
  });
});

describe('Fortschrittsspeicher', () => {
  it('exportiert und importiert den Stand eines Pakets verlustfrei', async () => {
    await store.setExercise('p1', 'E1', { status: 'geloest', answer: 'x', updatedAt: '2027-01-01T00:00:00Z' });
    await store.addQuizAttempt('p1', 'K1', { date: '2027-01-01', score: 0.5, correct: 4, total: 8 });
    await store.addQuizAttempt('p1', 'K1', { date: '2027-01-02', score: 0.875, correct: 7, total: 8 });
    await store.setSettings('p1', { examDate: '2027-03-01', hoursPerWeek: 6, studyDays: [1, 3] });
    await store.setExercise('p2', 'E9', { status: 'offen', answer: '', updatedAt: '2027-01-01T00:00:00Z' });
    const exported = await store.exportProgress('p1');
    expect(Object.keys(exported.entries)).toHaveLength(3);
    expect((await store.getQuizzes('p1')).K1.best).toBe(0.875);

    await store.setExercise('p1', 'E1', { status: 'offen', answer: '', updatedAt: '2027-02-01T00:00:00Z' });
    await store.setExercise('p1', 'E2', { status: 'versucht', answer: 'neu', updatedAt: '2027-02-01T00:00:00Z' });
    expect(await store.importProgress('p1', JSON.parse(JSON.stringify(exported)))).toBe(3);
    expect(await store.getExercises('p1')).toEqual({ E1: { status: 'geloest', answer: 'x', updatedAt: '2027-01-01T00:00:00Z' } });
    expect(await store.getSettings('p1')).toEqual({ examDate: '2027-03-01', hoursPerWeek: 6, studyDays: [1, 3] });
    expect(Object.keys(await store.getExercises('p2'))).toEqual(['E9']);
    await expect(store.importProgress('p2', exported)).rejects.toThrow(/gehört zu Paket „p1“/);
    await expect(store.importProgress('p1', { foo: 1 })).rejects.toThrow(/kein study-buddy-Export/);
  });
});
