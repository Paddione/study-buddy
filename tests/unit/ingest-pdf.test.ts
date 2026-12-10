import { describe, expect, it } from 'vitest';
import { parseHeftPdf } from '../../src/ingest/pdf.js';
import { DEMO_PDF_PAGES, makePdf } from '../helpers/make-pdf.js';

describe('parseHeftPdf', () => {
  it('liest Kapitel, Übungen, Selbstüberprüfung und Lösungen aus einem Text-PDF', async () => {
    const parsed = await parseHeftPdf(makePdf(DEMO_PDF_PAGES), 'DEMO02_0101A01.pdf');
    expect(parsed.heft).toMatchObject({ id: 'DEMO02', title: 'Netze als PDF', sourceFormat: 'pdf', chapterIds: ['DEMO02-K1', 'DEMO02-K2'], sourceExerciseCount: 6 });
    const [k1, k2] = parsed.chapters;
    expect(k1.title).toBe('Pakete und Wege');
    expect(k1.goals).toEqual(['können Sie Rahmen und Pakete unterscheiden.']);
    expect(k1.sections.map((s) => s.title)).toEqual(['Rahmen und Pakete', 'Zusammenfassung', 'Aufgaben zur Selbstüberprüfung']);
    expect(k2.sections.map((s) => s.number)).toEqual(['2.1', '']);
    const byLabel = Object.fromEntries(parsed.exercises.map((e) => [e.label, e]));
    expect(byLabel['Übung 1.1'].solutionHtml).toContain('Der Switch liest Rahmen.');
    expect(byLabel['Selbstüberprüfung 1.1'].questionHtml).toContain('Nennen Sie zwei Felder eines Paketkopfs.');
    expect(byLabel['Selbstüberprüfung 1.2'].solutionHtml).toContain('Pakete.');
    expect(byLabel['Selbstüberprüfung 2.1']).toMatchObject({ chapterId: 'DEMO02-K2' });
    expect(byLabel['Einsendeaufgabe Typ A 2']).toMatchObject({ kind: 'assignment', points: 5 });
    const text = JSON.stringify(parsed.chapters);
    expect(text).not.toContain('Muster, Max');
    expect(text).not.toContain('DEMO02 3');
    expect(text).toContain('Ein Paket trägt Daten durch ein Netz und besteht aus Kopf und Nutzlast.');
    expect(parsed.warnings).toEqual([]);
  });

  it('erkennt mehrseitiges Inhaltsverzeichnis, umbrochene TOC-Titel und A. Lösungen der Aufgaben', async () => {
    const pages: string[][] = [
      ['DEMO03', 'Prozesse als PDF', '0101A01'],
      [
        'Inhaltsverzeichnis',
        '1 Grundlagen der Prozesssteuerung und',
        'wichtige Grundbegriffe ................................ 1',
        '1.1 Ablauf und Rollen .................................. 1',
        'Aufgaben zur Selbstüberprüfung ...................... 1',
      ],
      [
        '2 Vertiefung ........................................... 2',
        '2.1 Kennzahlen ......................................... 2',
        'Aufgaben zur Selbstüberprüfung ...................... 2',
        'A. Lösungen der Aufgaben zur Selbstüberprüfung ...... 3',
        'B. Literaturverzeichnis ................................ 4',
      ],
      [
        '1',
        'DEMO03 1',
        '1 Grundlagen der Prozesssteuerung und',
        'wichtige Grundbegriffe',
        '',
        'Ein Prozess verbindet Eingaben mit Ergebnissen.',
        '',
        '1.1 Ablauf und Rollen',
        '',
        'Rollen trennen Verantwortung.',
        '',
        'Aufgaben zur Selbstüberprüfung',
        '',
        '1.1 Was verbindet ein Prozess?',
      ],
      [
        '2',
        'DEMO03 2',
        '2 Vertiefung',
        '',
        '2.1 Kennzahlen',
        '',
        'Durchlaufzeit misst die Dauer.',
        '',
        'Aufgaben zur Selbstüberprüfung',
        '',
        '2.1 Was misst die Durchlaufzeit?',
      ],
      [
        '3 DEMO03',
        'A',
        'A. Lösungen der Aufgaben zur Selbstüberprüfung',
        '',
        '1.1 Eingaben und Ergebnisse.',
        '2.1 Die Dauer eines Durchlaufs.',
      ],
      ['4 DEMO03', 'B. Literaturverzeichnis', 'Musterbuch (2025).'],
    ];
    const parsed = await parseHeftPdf(makePdf(pages), 'DEMO03_0101A01.pdf');
    expect(parsed.heft.chapterIds).toEqual(['DEMO03-K1', 'DEMO03-K2']);
    expect(parsed.chapters[0].title).toBe('Grundlagen der Prozesssteuerung und wichtige Grundbegriffe');
    expect(parsed.exercises).toHaveLength(2);
    expect(parsed.exercises.every((e) => e.solutionHtml)).toBe(true);
    expect(parsed.exercises[1].solutionHtml).not.toContain('Musterbuch');
    expect(parsed.warnings).toEqual([]);
  });
});
