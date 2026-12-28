import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPackage } from '../../src/ingest/build.js';
import { validatePackage } from '../../src/ingest/validate.js';
import { ExerciseChoiceSchema, ExerciseChoicesFileSchema, ExerciseMatchSchema, ExerciseNumericSchema, type ExerciseQuestion } from '../../src/schema/package.js';
import { isAnswered, isCorrect, parseNumber } from '../../src/app/exercise-answers.js';
import demo from '../fixtures/generated/exercises/DEMO01.json';

const SOURCE = new URL('../fixtures/source', import.meta.url).pathname;
const GENERATED = new URL('../fixtures/generated', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'sb-mc-'));
const dir = join(out, 'demo');
const choicesPath = join(dir, 'generated', 'exercises', 'DEMO01.json');
afterAll(() => rmSync(out, { recursive: true, force: true }));
beforeAll(async () => {
  await buildPackage({ source: SOURCE, packageId: 'demo', out });
  cpSync(GENERATED, join(dir, 'generated'), { recursive: true });
});

const base = { part: null, question: 'Welches Gerät liest Pakete?', options: ['Router', 'Switch', 'Hub', 'Repeater'], correct: 0, explanation: 'Der Router liest Pakete.' };

describe('ExerciseChoiceSchema', () => {
  it('akzeptiert genau 4 Optionen mit einer richtigen', () => {
    expect(ExerciseChoiceSchema.safeParse(base).success).toBe(true);
    expect(ExerciseChoicesFileSchema.safeParse(demo).success).toBe(true);
  });
  it('lehnt falsche Optionszahl, Index außerhalb und doppelte Optionen ab', () => {
    expect(ExerciseChoiceSchema.safeParse({ ...base, options: ['a', 'b', 'c'] }).success).toBe(false);
    expect(ExerciseChoiceSchema.safeParse({ ...base, options: [...base.options, 'Bridge'] }).success).toBe(false);
    expect(ExerciseChoiceSchema.safeParse({ ...base, correct: 4 }).success).toBe(false);
    expect(ExerciseChoiceSchema.safeParse({ ...base, options: ['Router', ' router ', 'Hub', 'Repeater'] }).success).toBe(false);
  });
  it('variiert die Position der richtigen Option im Fixture', () => {
    const positions = new Set(Object.values(demo.exercises).flat().flatMap((c) => ('correct' in c ? [c.correct] : [])));
    expect(positions.size).toBeGreaterThanOrEqual(3);
  });
});

const match = { type: 'match' as const, part: null, question: 'Welche Schicht?', options: ['Schicht 2', 'Schicht 3'], items: [{ label: 'Switch', answer: 0 }, { label: 'Router', answer: 1 }], explanation: 'Switch: MAC, Router: IP.' };
const numeric = { type: 'numeric' as const, part: null, question: 'Wie viele Hosts hat ein /24-Netz?', answer: 254, tolerance: 0, explanation: '2^8 − 2.' };

describe('Zuordnung, Zahl, Text', () => {
  it('Schema: Zuordnung braucht gültige, eindeutige Kategorien und Elemente', () => {
    expect(ExerciseMatchSchema.safeParse(match).success).toBe(true);
    expect(ExerciseMatchSchema.safeParse({ ...match, items: [{ label: 'Switch', answer: 2 }, { label: 'Router', answer: 1 }] }).success).toBe(false);
    expect(ExerciseMatchSchema.safeParse({ ...match, items: [{ label: 'Switch', answer: 0 }, { label: 'switch', answer: 1 }] }).success).toBe(false);
    expect(ExerciseNumericSchema.safeParse({ ...numeric, tolerance: -1 }).success).toBe(false);
  });
  it('parseNumber liest deutsche und englische Schreibweisen', () => {
    expect(parseNumber('18,88 %')).toBe(18.88);
    expect(parseNumber('1.380')).toBe(1380);
    expect(parseNumber('1.380,5 t')).toBe(1380.5);
    expect(parseNumber('0.67')).toBe(0.67);
    expect(parseNumber('-3')).toBe(-3);
    expect(parseNumber('abc')).toBeNull();
  });
  it('isCorrect wertet je Form aus', () => {
    const qs: ExerciseQuestion[] = [match, numeric, { type: 'text', part: null, question: 'Maske zu /24?', accept: ['255.255.255.0'], explanation: '24 Netzbits.' }, base];
    expect(isCorrect(qs[0], [0, 1])).toBe(true);
    expect(isCorrect(qs[0], [1, 1])).toBe(false);
    expect(isAnswered(qs[0], [0, null])).toBe(false);
    expect(isCorrect(qs[1], '254')).toBe(true);
    expect(isCorrect(qs[1], '253')).toBe(false);
    expect(isCorrect({ ...numeric, answer: 18.88, tolerance: 0.01 }, '18,875')).toBe(true);
    expect(isCorrect(qs[2], ' 255.255.255.0 ')).toBe(true);
    expect(isCorrect(qs[3], 0)).toBe(true);
    expect(isAnswered(qs[3], null)).toBe(false);
  });
});

describe('validatePackage: Multiple Choice zu Übungen', () => {
  it('zählt alle Übungen als abgedeckt', () => {
    const r = validatePackage(dir, 'full');
    expect(r.errors).toEqual([]);
    expect(r.stats.missingChoices).toBe(0);
    expect(r.stats.choiceQuestions).toBe(7);
  });

  it('meldet fehlende Übungen, unbekannte IDs, Abschnitte und fehlenden sectionRef ohne Musterlösung', () => {
    const f = JSON.parse(readFileSync(choicesPath, 'utf8'));
    delete f.exercises['DEMO01-IDU12'];
    f.exercises['DEMO01-XX9'] = [base];
    f.exercises['DEMO01-IDS11'][0].sectionRef = '9.9';
    delete f.exercises['DEMO01-EA1'][0].sectionRef;
    writeFileSync(choicesPath, JSON.stringify(f));
    const r = validatePackage(dir, 'full');
    expect(r.stats.missingChoices).toBe(1);
    expect(r.warnings.some((w) => w.includes('1 Übungen ohne Multiple-Choice'))).toBe(true);
    expect(r.errors).toEqual([
      'generated/exercises/DEMO01.json: DEMO01-IDS11[0] verweist auf unbekannten Abschnitt 9.9',
      'generated/exercises/DEMO01.json: DEMO01-EA1[0] ohne Musterlösung braucht sectionRef',
      'generated/exercises/DEMO01.json: unbekannte Übung DEMO01-XX9',
    ]);
  });

  it('verlangt context, wenn die Frage auf Heftinhalt verweist', () => {
    const f = structuredClone(demo) as { exercises: Record<string, { question: string; context?: string }[]> };
    f.exercises['DEMO01-IDU12'][0].question = 'Was zeigt Abb. 1.2 zum Router?';
    writeFileSync(choicesPath, JSON.stringify(f));
    expect(validatePackage(dir, 'full').errors).toContain('generated/exercises/DEMO01.json: DEMO01-IDU12[0] verweist auf Heftinhalt („Abb.“) ohne context');
    f.exercises['DEMO01-IDU12'][0].context = 'Abb. 1.2 zeigt einen Router zwischen zwei Netzen.';
    writeFileSync(choicesPath, JSON.stringify(f));
    expect(validatePackage(dir, 'full').errors).toEqual([]);
  });

  it('zählt ohne Datei alle Übungen als fehlend; CLI gibt die Zahl aus', () => {
    rmSync(choicesPath);
    expect(validatePackage(dir, 'full').stats.missingChoices).toBe(6);
    const outText = execFileSync('npx', ['tsx', 'src/cli/validate.ts', '--package', 'demo', '--data', out, '--count-missing-choices'], { encoding: 'utf8' });
    expect(outText.trim()).toBe('6');
  }, 30_000); // npx/tsx-Kaltstart sprengt unter Host-Last das 5s-Default-Timeout
});
