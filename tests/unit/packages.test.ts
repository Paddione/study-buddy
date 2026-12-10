import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPackage } from '../../src/ingest/build.js';
import { LEGACY_DATA_ROOT, resolveDataRoot } from '../../src/server/data-root.js';
import { exportPackage, importPackage, MARKER, PackageError } from '../../src/server/packages.js';
import { readZip, writeZip } from '../../src/server/zip.js';

const SOURCE = new URL('../fixtures/source', import.meta.url).pathname;
const GENERATED = new URL('../fixtures/generated', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'sb-pkg-'));
const src = join(tmp, 'src');
const LIMITS = { maxEntries: 1000, maxTotalBytes: 1e9 };
let archive: Buffer;

beforeAll(async () => {
  const r = await buildPackage({ source: SOURCE, packageId: 'demo', out: src });
  cpSync(GENERATED, join(r.packageDir, 'generated'), { recursive: true });
  writeFileSync(join(r.packageDir, 'progress.json'), '{"persönlich":true}');
  writeFileSync(join(r.packageDir, 'progress.2026-01-01T00-00-00-000Z.json'), '{}');
  archive = exportPackage(src, 'demo', new Date('2026-12-10T12:00:00Z')).data;
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const fresh = (name: string) => join(tmp, name);
function tamper(edit: (entries: { name: string; data: Buffer }[]) => { name: string; data: Buffer }[]): Buffer {
  return writeZip(edit(readZip(archive, LIMITS)));
}

describe('Lernpaket exportieren', () => {
  it('packt Marker und Paketdateien, aber keinen Fortschritt', () => {
    const names = readZip(archive, LIMITS).map((e) => e.name);
    expect(names[0]).toBe(MARKER);
    expect(names).toContain('demo/manifest.json');
    expect(names).toContain('demo/exercises.json');
    expect(names).toContain('demo/generated/DEMO01-K1.json');
    expect(names.some((n) => n.startsWith('demo/img/'))).toBe(true);
    expect(names.filter((n) => n.includes('progress'))).toEqual([]);
    const marker = JSON.parse(readZip(archive, LIMITS)[0].data.toString());
    expect(marker).toMatchObject({ format: 'study-buddy-package', version: 1, id: 'demo', chapters: 2, exportedAt: '2026-12-10T12:00:00.000Z' });
  });

  it('meldet ein fehlendes Paket mit 404', () => {
    expect(() => exportPackage(src, 'gibtsnicht')).toThrow(expect.objectContaining({ status: 404 }));
  });
});

describe('Lernpaket importieren', () => {
  it('übernimmt das Paket in eine leere Datenwurzel und schreibt index.json', () => {
    const root = fresh('leer');
    const r = importPackage(root, archive);
    expect(r).toMatchObject({ replaced: false, package: { id: 'demo', chapters: 2 } });
    expect(JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')).packages).toEqual([r.package]);
    expect(readFileSync(join(root, 'demo', 'manifest.json'), 'utf8')).toBe(readFileSync(join(src, 'demo', 'manifest.json'), 'utf8'));
    expect(readdirSync(root).sort()).toEqual(['demo', 'index.json']);
  });

  it('verlangt replace für ein vorhandenes Paket und behält dabei den Fortschritt', () => {
    const root = fresh('ersetzen');
    importPackage(root, archive);
    writeFileSync(join(root, 'demo', 'progress.json'), '{"mein":"stand"}');
    writeFileSync(join(root, 'demo', 'generated', 'ALT.json'), '{}');
    expect(() => importPackage(root, archive)).toThrow(expect.objectContaining({ status: 409 }));
    const r = importPackage(root, archive, { replace: true });
    expect(r.replaced).toBe(true);
    expect(readFileSync(join(root, 'demo', 'progress.json'), 'utf8')).toBe('{"mein":"stand"}');
    expect(existsSync(join(root, 'demo', 'generated', 'ALT.json'))).toBe(false);
    expect(readdirSync(root).sort()).toEqual(['demo', 'index.json']);
  });

  it.each([
    ['ohne Marker', (e: { name: string }[]) => e.filter((x) => x.name !== MARKER), 'study-buddy-package.json fehlt'],
    ['mit Pfad außerhalb des Pakets', (e: { name: string; data: Buffer }[]) => [...e, { name: 'demo/../boese.json', data: Buffer.from('{}') }], 'Unerwartete Datei'],
    ['mit fremdem Ordner', (e: { name: string; data: Buffer }[]) => [...e, { name: 'demo/skripte/x.js', data: Buffer.from('') }], 'Unerwartete Datei'],
    ['mit fremder Paket-ID', (e: { name: string; data: Buffer }[]) => [...e, { name: 'anders/manifest.json', data: Buffer.from('{}') }], 'Unerwartete Datei'],
    ['ohne generierte Inhalte', (e: { name: string }[]) => e.filter((x) => !x.name.startsWith('demo/generated/')), 'Paket ist fehlerhaft'],
  ])('lehnt ein Archiv %s ab und hinterlässt nichts', (_label, edit, message) => {
    const root = fresh(`kaputt-${_label.replace(/\W+/g, '-')}`);
    expect(() => importPackage(root, tamper(edit as never))).toThrow(message);
    expect(existsSync(join(root, 'demo'))).toBe(false);
    expect(existsSync(root) ? readdirSync(root).filter((n) => n.startsWith('.import')) : []).toEqual([]);
  });

  it('lehnt eine neuere Formatversion und Nicht-ZIP-Dateien verständlich ab', () => {
    const newer = tamper((e) => e.map((x) => (x.name === MARKER ? { ...x, data: Buffer.from(JSON.stringify({ ...JSON.parse(x.data.toString()), version: 99 })) } : x)));
    expect(() => importPackage(fresh('neu'), newer)).toThrow('neuer als diese App');
    expect(() => importPackage(fresh('json'), Buffer.from('{"format":"study-buddy-progress"}'))).toThrow(PackageError);
  });
});

describe('resolveDataRoot', () => {
  it('nimmt STUDY_BUDDY_DATA, sonst F:, sonst _built im Arbeitsverzeichnis', () => {
    expect(resolveDataRoot({ STUDY_BUDDY_DATA: 'daten' }, '/repo', () => true)).toBe(resolve('/repo', 'daten'));
    expect(resolveDataRoot({}, '/repo', (p) => p === LEGACY_DATA_ROOT)).toBe(LEGACY_DATA_ROOT);
    expect(resolveDataRoot({}, '/repo', () => false)).toBe(resolve('/repo', '_built'));
  });
});
