import { describe, expect, it } from 'vitest';
import { GeneratedChapterSchema, VisualSchema, isInteractiveVisual } from '../../src/schema/package';
import demo from '../fixtures/generated/DEMO01-K1.json';

const seq = {
  type: 'sequence',
  title: 'Handshake',
  sectionRef: '1.2',
  actors: ['Client', 'Server'],
  steps: [
    { from: 0, to: 1, label: 'Hallo', detail: 'Der Client beginnt den Austausch.' },
    { from: 1, to: 1, label: 'prüfen', detail: 'Der Server prüft die Anfrage lokal.' },
  ],
};
const rev = { type: 'reveal', title: 'Schichten', sectionRef: '1', parts: [{ label: 'Oben', detail: 'Die obere Schicht.' }, { label: 'Unten', detail: 'Die untere Schicht.' }] };

describe('VisualSchema: interaktive Typen', () => {
  it('akzeptiert sequence und reveal, reveal-Layout fällt auf stack zurück', () => {
    expect(VisualSchema.parse(seq).type).toBe('sequence');
    const r = VisualSchema.parse(rev);
    expect(r.type === 'reveal' && r.layout).toBe('stack');
    expect(isInteractiveVisual(r)).toBe(true);
    expect(isInteractiveVisual(VisualSchema.parse({ type: 'table', title: 'T', columns: ['a', 'b'], rows: [['1', '2']] }))).toBe(false);
  });

  it('verlangt sectionRef, gültige Akteure und Mindestumfang', () => {
    const { sectionRef: _s, ...noRef } = seq;
    expect(VisualSchema.safeParse(noRef).success).toBe(false);
    const bad = VisualSchema.safeParse({ ...seq, steps: [...seq.steps, { from: 0, to: 2, label: 'x', detail: 'Akteur 2 fehlt hier.' }] });
    expect(bad.success).toBe(false);
    expect(JSON.stringify(bad.error?.issues)).toContain('Akteur 2 gibt es nicht');
    expect(VisualSchema.safeParse({ ...seq, actors: ['nur einer'] }).success).toBe(false);
    expect(VisualSchema.safeParse({ ...rev, parts: rev.parts.slice(0, 1) }).success).toBe(false);
    expect(VisualSchema.safeParse({ ...seq, steps: seq.steps.map((s) => ({ ...s, label: 'x'.repeat(41) })) }).success).toBe(false);
  });

  it('ältere Kapitel ohne interaktive Visuals bleiben gültig, das Fixture enthält beide Typen', () => {
    const old = { ...demo, visuals: demo.visuals.filter((v) => v.type === 'mermaid' || v.type === 'table') };
    expect(GeneratedChapterSchema.safeParse(old).success).toBe(true);
    const types = GeneratedChapterSchema.parse(demo).visuals.map((v) => v.type);
    expect(types).toEqual(expect.arrayContaining(['sequence', 'reveal']));
  });
});
