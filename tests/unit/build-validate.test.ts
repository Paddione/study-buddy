import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildPackage } from '../../src/ingest/build.js';
import { validatePackage } from '../../src/ingest/validate.js';

const SOURCE = new URL('../fixtures/source', import.meta.url).pathname;
const GENERATED = new URL('../fixtures/generated', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'sb-build-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('buildPackage + validatePackage', () => {
  it('baut ein gültiges Paket und verlangt erst im Stadium full generierte Inhalte', async () => {
    const report = await buildPackage({ source: SOURCE, packageId: 'demo', out });
    expect(report.hefte).toEqual([{ id: 'DEMO01', format: 'html', chapters: 2, exercises: 6, withSolution: 4, sourceExerciseCount: 6, images: 1 }]);
    const dir = join(out, 'demo');
    expect(validatePackage(dir, 'ingest').errors).toEqual([]);
    const full = validatePackage(dir, 'full');
    expect(full.errors).toEqual(['DEMO01-K1: generierte Inhalte fehlen (generated/DEMO01-K1.json)', 'DEMO01-K2: generierte Inhalte fehlen (generated/DEMO01-K2.json)']);
    cpSync(GENERATED, join(dir, 'generated'), { recursive: true });
    const ok = validatePackage(dir, 'full');
    expect(ok.errors).toEqual([]);
    expect(ok.stats.generated).toBe(2);
    // DEMO01-K1 hat Ablauf und Aufbau, DEMO01-K2 nur statische Visuals
    expect(ok.stats.missingInteractive).toBe(1);
    expect(ok.warnings).toContain('DEMO01-K2: kein interaktives Visual (sequence oder reveal)');
    expect(full.stats.missingInteractive).toBe(2);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    expect(manifest.exam.coreTopics).toHaveLength(3);
    expect(manifest.chapters[0].coreTopics).toEqual(['Router und Switches']);
    expect(manifest.chapters[1].coreTopics).toEqual(['Paketfilter-Firewalls']);
    expect(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).packages).toEqual([{ id: 'demo', title: 'DEMO – Netze zum Anfassen', chapters: 2 }]);
  });

  it('erkennt fehlende Bilder, falsche Abschnittsverweise und ungültige Quizfragen', () => {
    const dir = join(out, 'demo');
    for (const f of readdirSync(join(dir, 'img'))) rmSync(join(dir, 'img', f));
    const gen = JSON.parse(readFileSync(join(dir, 'generated', 'DEMO01-K2.json'), 'utf8'));
    gen.quiz[0].sectionRef = '9.9';
    gen.quiz[1] = { ...gen.quiz[0], id: 'q2', type: 'mc', correct: [7] };
    writeFileSync(join(dir, 'generated', 'DEMO01-K2.json'), JSON.stringify(gen));
    const k1 = JSON.parse(readFileSync(join(dir, 'generated', 'DEMO01-K1.json'), 'utf8'));
    k1.visuals.find((v: { type: string }) => v.type === 'reveal').sectionRef = '7.7';
    writeFileSync(join(dir, 'generated', 'DEMO01-K1.json'), JSON.stringify(k1));
    const r = validatePackage(dir, 'full');
    expect(r.errors.some((e) => e.includes('Bilddatei img/'))).toBe(true);
    expect(r.errors.some((e) => e.includes('Index außerhalb der Optionen'))).toBe(true);
    expect(r.errors).toContain('generated/DEMO01-K1.json: Visual „Wer liest welche Adresse?“ verweist auf unbekannten Abschnitt 7.7');
  });

  it('meldet Abweichungen zwischen Quell- und erfasster Aufgabenzahl', () => {
    const dir = join(out, 'demo');
    const ex = JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf8'));
    writeFileSync(join(dir, 'exercises.json'), JSON.stringify(ex.slice(1)));
    const r = validatePackage(dir, 'ingest');
    expect(r.errors.some((e) => e.includes('5 Aufgaben erfasst, Quelle hat 6'))).toBe(true);
  });
});
