import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchCoreTopics, parseVorgaben, topicStems } from '../../src/ingest/vorgaben.js';

describe('parseVorgaben', () => {
  it('liest Modul, Hefte, umbrochene Kernthemen und Hilfsmittel', () => {
    const exam = parseVorgaben(readFileSync(new URL('../fixtures/source/Vorgaben.txt', import.meta.url), 'utf8'));
    expect(exam.module).toBe('DEMO');
    expect(exam.title).toBe('Netze zum Anfassen');
    expect(exam.relevantHefte).toEqual(['DEMO01']);
    expect(exam.coreTopics).toEqual(['Router und Switches', 'Paketfilter-Firewalls', 'Grundlagen der Adressierung']);
    expect(exam.aids).toEqual(['Lineal', 'Taschenrechner, bspw. Modell A oder B']);
    expect(exam.notes).toEqual(['Diese Vorgaben sind erfunden.']);
  });
});

describe('Kernthemen-Zuordnung', () => {
  it('ignoriert Kompositum-Reste und normalisiert ph/f', () => {
    expect(topicStems('Firewalltechnologien und -architekturen')).toEqual(['firewal']);
    expect(matchCoreTopics(['Grundlagen der Kryptographie'], ['Kryptografische Verfahren'])).toEqual(['Grundlagen der Kryptographie']);
    expect(matchCoreTopics(['Firewalltechnologien und -architekturen'], ['Schichtenarchitektur'])).toEqual([]);
  });
});
