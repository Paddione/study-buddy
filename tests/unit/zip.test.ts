import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readZip, writeZip, ZipError } from '../../src/server/zip.js';

const LIMITS = { maxEntries: 100, maxTotalBytes: 10_000_000 };

describe('zip', () => {
  const entries = [
    { name: 'a.json', data: Buffer.from(JSON.stringify({ x: 'ä'.repeat(500) })) },
    { name: 'ordner/bild.bin', data: Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 37) % 256)) },
    { name: 'leer.txt', data: Buffer.alloc(0) },
    { name: 'Übung ß/€.txt', data: Buffer.from('Umlaute im Namen') },
  ];

  it('liest zurück, was es schreibt (Deflate und Stored, UTF-8-Namen, leere Datei)', () => {
    const back = readZip(writeZip(entries), LIMITS);
    expect(back.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    back.forEach((e, i) => expect(e.data.equals(entries[i].data)).toBe(true));
  });

  it('erzeugt Dateien, die unzip fehlerfrei prüft', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-zip-'));
    try {
      writeFileSync(join(dir, 't.zip'), writeZip(entries));
      expect(execFileSync('unzip', ['-tq', join(dir, 't.zip')], { encoding: 'utf8' })).toContain('No errors detected');
      execFileSync('unzip', ['-q', join(dir, 't.zip'), '-d', join(dir, 'x')]);
      expect(readFileSync(join(dir, 'x', 'Übung ß', '€.txt'), 'utf8')).toBe('Umlaute im Namen');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('lehnt Nicht-ZIP, beschädigte Daten und Größenüberschreitung ab', () => {
    expect(() => readZip(Buffer.from('kein zip'), LIMITS)).toThrow(ZipError);
    const z = writeZip([{ name: 'a.txt', data: Buffer.from('hallo hallo hallo hallo') }]);
    const bad = Buffer.from(z);
    bad[30 + 'a.txt'.length + 2] ^= 0xff;
    expect(() => readZip(bad, LIMITS)).toThrow(ZipError);
    expect(() => readZip(writeZip(entries), { maxEntries: 2, maxTotalBytes: 1e9 })).toThrow('Zu viele Einträge');
    expect(() => readZip(writeZip(entries), { maxEntries: 100, maxTotalBytes: 100 })).toThrow('Entpackt zu groß');
  });
});
