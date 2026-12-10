import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Manifest } from '../schema/package.js';

export interface PackageIndexEntry {
  id: string;
  title: string;
  chapters: number;
}

/** Pakete der Datenwurzel (Unterordner mit `manifest.json`), nach ID sortiert. */
export function listPackages(root: string): PackageIndexEntry[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && existsSync(join(root, d.name, 'manifest.json')))
    .map((d) => {
      const m = JSON.parse(readFileSync(join(root, d.name, 'manifest.json'), 'utf8')) as Manifest;
      return { id: m.id, title: m.title, chapters: m.chapters.length };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** `index.json` im Datenwurzelverzeichnis listet alle Pakete für die App. */
export function updateIndex(root: string): PackageIndexEntry[] {
  mkdirSync(root, { recursive: true });
  const packages = listPackages(root);
  writeFileSync(join(root, 'index.json'), JSON.stringify({ packages }, null, 2));
  return packages;
}
