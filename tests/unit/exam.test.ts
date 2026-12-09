import { describe, expect, it } from 'vitest';
import {
  allocate,
  buildExam,
  EXAM_LENGTHS,
  estimatedMinutes,
  examSize,
  EXERCISE_POINTS,
  gradeExam,
  MINUTES_PER_EXERCISE,
  topicWeights,
  type ExamChapter,
  type ExamItem,
} from '../../src/exam/exam.js';

// Erfundenes Paket: Thema A in 2 Kapiteln, Thema B in 1 Kapitel, ein Kapitel ohne Kernthema.
const chapters: ExamChapter[] = [
  { id: 'K1', coreTopics: ['A'] },
  { id: 'K2', coreTopics: ['A', 'B'] },
  { id: 'K3', coreTopics: ['A'] },
  { id: 'K4', coreTopics: [] },
];
const questions = chapters.flatMap((c) => Array.from({ length: 20 }, (_, i) => ({ chapterId: c.id, questionId: `q${i}` })));
const exercises = chapters.flatMap((c) => Array.from({ length: 8 }, (_, i) => ({ chapterId: c.id, exerciseId: `${c.id}-E${i}` })));
const input = { minutes: 60, seed: 42, chapters, questions, exercises };

const count = (items: ExamItem[], kind: ExamItem['kind'], topic: string | null) => items.filter((i) => i.kind === kind && i.topic === topic).length;

describe('exam: Zusammenstellung', () => {
  it('passt die Länge an die gewählte Dauer an', () => {
    expect(EXAM_LENGTHS).toEqual({ kurz: 30, normal: 60, lang: 90 });
    for (const minutes of Object.values(EXAM_LENGTHS)) {
      const items = buildExam({ ...input, minutes });
      expect(items).toHaveLength(examSize(minutes).total);
      const est = estimatedMinutes(items);
      expect(est).toBeLessThanOrEqual(minutes);
      expect(est).toBeGreaterThan(minutes - MINUTES_PER_EXERCISE);
    }
    expect([30, 60, 90].map((m) => examSize(m).total)).toEqual([10, 21, 31]);
  });

  it('mischt 70 % Quizfragen und 30 % Übungen', () => {
    for (const minutes of [30, 60, 90]) {
      const items = buildExam({ ...input, minutes });
      const q = items.filter((i) => i.kind === 'question').length;
      expect(Math.abs(q / items.length - 0.7)).toBeLessThan(0.05);
      expect(items.slice(0, q).every((i) => i.kind === 'question')).toBe(true);
    }
  });

  it('gewichtet Kernthemen nach Kapitelzahl, Kapitel ohne Kernthema mit Restanteil', () => {
    expect(topicWeights(chapters)).toEqual([
      ['A', 3],
      ['B', 1],
      [null, expect.closeTo(4 / 9, 6)],
    ]);
    const items = buildExam({ ...input, minutes: 90 });
    const alloc = allocate(22, topicWeights(chapters));
    expect([...alloc.values()]).toEqual([15, 5, 2]);
    expect(['A', 'B', null].map((t) => count(items, 'question', t))).toEqual([15, 5, 2]);
    // Thema stimmt mit dem Kapitel überein
    for (const i of items) {
      const c = chapters.find((x) => x.id === i.chapterId)!;
      expect(i.topic === null ? c.coreTopics.length === 0 : c.coreTopics.includes(i.topic)).toBe(true);
    }
  });

  it('enthält keine Dubletten und füllt knappe Themen aus dem Rest auf', () => {
    const items = buildExam({ ...input, minutes: 90 });
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    // Thema B hat nur zwei Übungen: Rest wird aus anderen Kapiteln aufgefüllt
    const scarce = buildExam({ ...input, minutes: 90, exercises: exercises.filter((e) => e.chapterId !== 'K2' || e.exerciseId.endsWith('E0') || e.exerciseId.endsWith('E1')) });
    expect(scarce.filter((i) => i.kind === 'exercise')).toHaveLength(9);
    expect(new Set(scarce.map((i) => i.key)).size).toBe(scarce.length);
  });

  it('ist mit gleichem Seed reproduzierbar', () => {
    expect(buildExam(input)).toEqual(buildExam(input));
    expect(buildExam({ ...input, seed: 43 }).map((i) => i.key)).not.toEqual(buildExam(input).map((i) => i.key));
  });

  it('kürzt bei kleinem Bestand ohne Fehler', () => {
    const items = buildExam({ ...input, questions: questions.slice(0, 3), exercises: exercises.slice(0, 1) });
    expect(items.map((i) => i.kind)).toEqual(['question', 'question', 'question', 'exercise']);
  });
});

describe('exam: Bewertung', () => {
  const items: ExamItem[] = [
    { kind: 'question', key: 'q1', chapterId: 'K1', questionId: 'a', topic: 'A' },
    { kind: 'question', key: 'q2', chapterId: 'K3', questionId: 'b', topic: 'A' },
    { kind: 'question', key: 'q3', chapterId: 'K2', questionId: 'c', topic: 'B' },
    { kind: 'question', key: 'q4', chapterId: 'K4', questionId: 'd', topic: null },
    { kind: 'exercise', key: 'e1', chapterId: 'K1', exerciseId: 'E1', topic: 'A' },
    { kind: 'exercise', key: 'e2', chapterId: 'K2', exerciseId: 'E2', topic: 'B' },
    { kind: 'exercise', key: 'e3', chapterId: 'K4', exerciseId: 'E3', topic: null },
  ];

  it('rechnet Auto- und Selbstbewertung zusammen', () => {
    const r = gradeExam(items, { q1: { correct: true }, q2: { correct: false }, q3: { correct: true }, e1: { grade: 'voll' }, e2: { grade: 'teilweise' }, e3: { grade: 'nicht' } });
    expect(EXERCISE_POINTS).toBe(4);
    expect(r.questions).toEqual({ correct: 2, total: 4 });
    expect(r.exercises).toEqual({ points: 6, max: 12 });
    expect(r.points).toBe(8);
    expect(r.max).toBe(16);
    expect(r.ratio).toBe(0.5);
  });

  it('wertet je Kernthema aus, schwächstes Thema zuerst, mit Kapiteln der verlorenen Punkte', () => {
    const r = gradeExam(items, { q1: { correct: true }, q2: { correct: false }, q3: { correct: true }, e1: { grade: 'voll' }, e2: { grade: 'teilweise' } });
    expect(r.byTopic.map((t) => [t.topic, t.points, t.max])).toEqual([
      [null, 0, 5],
      ['B', 3, 5],
      ['A', 5, 6],
    ]);
    expect(r.byTopic[0].weakChapters).toEqual([{ chapterId: 'K4', lost: 5 }]);
    expect(r.byTopic[2].weakChapters).toEqual([{ chapterId: 'K3', lost: 1 }]);
    expect(r.byTopic[1].ratio).toBeCloseTo(0.6);
  });
});
