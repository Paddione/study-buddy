import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { isInsideDataRoot } from '../../src/server/data-root.js';
import { removeStaleImports } from '../../src/server/packages.js';

describe('isInsideDataRoot (Vite-Watcher darf die Datenwurzel nicht sperren)', () => {
  const root = resolve('/repo/_built');
  it('erkennt die Datenwurzel und alles darunter', () => {
    expect(isInsideDataRoot(root)(root)).toBe(true);
    expect(isInsideDataRoot(root)(join(root, 'srn2ps', 'manifest.json'))).toBe(true);
    expect(isInsideDataRoot(root)(join(root, '.import-x-1'))).toBe(true);
  });
  it('lässt den übrigen Repo-Ordner und Namensvettern durch', () => {
    expect(isInsideDataRoot(root)(resolve('/repo/src/app/App.tsx'))).toBe(false);
    expect(isInsideDataRoot(root)(resolve('/repo/_built-alt/x.json'))).toBe(false);
  });
});

describe('removeStaleImports (Reste abgebrochener Importe)', () => {
  const root = mkdtempSync(join(tmpdir(), 'sb-stale-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('löscht alte .import-Ordner, behält frische und Pakete', () => {
    const now = Date.now();
    for (const d of ['.import-srn2ps-alt', '.import-rbwps-frisch', 'srn2ps']) {
      mkdirSync(join(root, d, 'chapters'), { recursive: true });
      writeFileSync(join(root, d, 'manifest.json'), '{}');
    }
    const old = new Date(now - 60 * 60 * 1000);
    utimesSync(join(root, '.import-srn2ps-alt'), old, old);
    expect(removeStaleImports(root, now)).toEqual(['.import-srn2ps-alt']);
    expect(readdirSync(root).sort()).toEqual(['.import-rbwps-frisch', 'srn2ps']);
  });

  it('verträgt eine fehlende Datenwurzel', () => {
    expect(removeStaleImports(join(root, 'gibtsnicht'))).toEqual([]);
  });
});

describe('nativeProjectRoot (Windows-Kurzpfade wie C:\\Users\\PATRIC~1)', () => {
  it('löst das Projektverzeichnis über realpath.native auf', async () => {
    const { nativeProjectRoot } = await import('../../src/server/data-root.js');
    const seen: string[] = [];
    const real = (p: string) => (seen.push(p), p.replace('PATRIC~1', 'PatrickKorczewski'));
    expect(nativeProjectRoot('C:\\Users\\PATRIC~1\\Temp\\sb', real)).toBe('C:\\Users\\PatrickKorczewski\\Temp\\sb');
    expect(seen).toEqual(['C:\\Users\\PATRIC~1\\Temp\\sb']);
  });
  it('behält den Pfad, wenn realpath scheitert', async () => {
    const { nativeProjectRoot } = await import('../../src/server/data-root.js');
    expect(nativeProjectRoot('/repo', () => { throw new Error('ENOENT'); })).toBe('/repo');
  });
});
