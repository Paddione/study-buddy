import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseHeftHtml } from '../../src/ingest/html.js';

const html = readFileSync(new URL('../fixtures/source/DEMO01_0101A01.html', import.meta.url), 'utf8');

function parse() {
  const saved: string[] = [];
  const parsed = parseHeftHtml(html, 'DEMO01_0101A01.html', (_data, ext) => {
    saved.push(ext);
    return `img/${saved.length}.${ext}`;
  });
  return { parsed, saved };
}

describe('parseHeftHtml', () => {
  it('erkennt Heft, nummerierte Kapitel und Abschnitte', () => {
    const { parsed } = parse();
    expect(parsed.heft).toMatchObject({ id: 'DEMO01', title: 'Netze zum Anfassen', sourceFormat: 'html', chapterIds: ['DEMO01-K1', 'DEMO01-K2'] });
    const [k1, k2] = parsed.chapters;
    expect(k1.title).toBe('Pakete und Wege');
    expect(k1.sections.map((s) => s.number)).toEqual(['1.1', '1.1.1', '1.2', '', '']);
    expect(k1.goals).toEqual(['können Sie ein Paket von einem Rahmen unterscheiden,', 'kennen Sie die Aufgabe eines Routers.']);
    expect(k2.sections.map((s) => s.title)).toEqual(['Paketfilter', 'Aufgaben zur Selbstüberprüfung']);
  });

  it('verknüpft alle Aufgabenvarianten mit ihren Lösungen', () => {
    const { parsed } = parse();
    const byLabel = Object.fromEntries(parsed.exercises.map((e) => [e.label, e]));
    expect(Object.keys(byLabel).sort()).toEqual(['Einsendeaufgabe Typ A 1', 'Einsendeaufgabe Typ A 2', 'Selbstüberprüfung 1.1', 'Selbstüberprüfung 2.1', 'Übung 1.1', 'Übung 1.2']);
    expect(byLabel['Übung 1.1'].solutionHtml).toContain('Der Switch liest Rahmen');
    expect(byLabel['Übung 1.2'].questionHtml).toContain('Broadcasts');
    expect(byLabel['Übung 1.2'].kind).toBe('inline');
    expect(byLabel['Selbstüberprüfung 2.1']).toMatchObject({ kind: 'selfcheck', chapterId: 'DEMO01-K2' });
    expect(byLabel['Einsendeaufgabe Typ A 1']).toMatchObject({ kind: 'assignment', points: 10, solutionHtml: null, chapterId: null });
    expect(byLabel['Einsendeaufgabe Typ A 1'].contextHtml).toContain('Beispiel AG');
    expect(parsed.heft.sourceExerciseCount).toBe(6);
    expect(parsed.exercises).toHaveLength(6);
    expect(parsed.warnings).toEqual([]);
  });

  it('speichert nur inhaltliche Bilder und bereinigt das HTML', () => {
    const { parsed, saved } = parse();
    expect(saved).toEqual(['png']);
    const blocks = parsed.chapters[0].blocks;
    expect(blocks.find((b) => b.type === 'figure')).toMatchObject({ src: 'img/1.png', label: 'Abb. 1.1', caption: 'Ein Rahmen umschließt ein Paket' });
    const all = JSON.stringify(parsed);
    expect(all).not.toMatch(/onclick|<script|class=|data:image|Ergebnisse vergleichen/);
    expect(blocks.some((b) => b.type === 'html' && b.kind === 'list' && b.html.includes('<ol><li>Quelladresse</li>'))).toBe(true);
    expect(blocks.some((b) => b.type === 'html' && b.kind === 'table' && b.html.includes('<td colspan="1">3</td>'))).toBe(true);
    expect(blocks.some((b) => b.type === 'box' && b.kind === 'example' && b.title === 'Beispiel 1.1')).toBe(true);
    expect(blocks.some((b) => b.type === 'box' && b.kind === 'note')).toBe(true);
    expect(parsed.chapters[1].blocks.some((b) => b.type === 'html' && b.kind === 'code' && b.html.includes('deny any any'))).toBe(true);
    expect(parsed.chapters[0].wordCount).toBeGreaterThan(40);
  });
});
