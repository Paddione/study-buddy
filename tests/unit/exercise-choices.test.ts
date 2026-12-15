import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPackage } from '../../src/ingest/build.js';
import { validatePackage } from '../../src/ingest/validate.js';
import { ExerciseChoiceSchema, ExerciseChoicesFileSchema } from '../../src/schema/package.js';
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
    const positions = new Set(Object.values(demo.exercises).flat().map((c) => c.correct));
    expect(positions.size).toBeGreaterThanOrEqual(3);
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

  it('zählt ohne Datei alle Übungen als fehlend; CLI gibt die Zahl aus', () => {
    rmSync(choicesPath);
    expect(validatePackage(dir, 'full').stats.missingChoices).toBe(6);
    const outText = execFileSync('npx', ['tsx', 'src/cli/validate.ts', '--package', 'demo', '--data', out, '--count-missing-choices'], { encoding: 'utf8' });
    expect(outText.trim()).toBe('6');
  });
});
