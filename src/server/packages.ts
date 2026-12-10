/**
 * Lernpakete als eine Datei austauschen: `<paket-id>.studybuddy.zip` enthält den Paketordner
 * (Manifest, Kapitel, generierte Inhalte, Übungen, Bilder) und die Marker-Datei
 * `study-buddy-package.json`. Persönlicher Fortschritt (`progress*.json`) bleibt draußen.
 *
 * Endpunkte des Vite-Servers (Dev und Preview), nur von diesem Rechner:
 * - `GET  /api/packages`                 Datenwurzel und Paketliste
 * - `GET  /api/packages/<id>/export`     ZIP herunterladen
 * - `POST /api/packages/import[?replace=1]` ZIP als Request-Body; 409, wenn das Paket schon existiert
 */
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { listPackages, updateIndex, type PackageIndexEntry } from '../ingest/package-index.js';
import { validatePackage } from '../ingest/validate.js';
import { ManifestSchema } from '../schema/package.js';
import { moveDir, REMOVE_OPTS } from './fs-retry.js';
import { readZip, writeZip, ZipError, type ZipEntry } from './zip.js';

export const PACKAGE_FORMAT = 'study-buddy-package';
export const PACKAGE_FORMAT_VERSION = 1;
export const MARKER = 'study-buddy-package.json';
export const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
export const MAX_UNPACKED_BYTES = 1024 * 1024 * 1024;
export const MAX_ENTRIES = 20_000;
export const PKG_ID = /^[a-z0-9][a-z0-9-]*$/;

/** Was in ein Paket gehört: feste Dateien und Ordner. Alles andere wird beim Import abgelehnt. */
const TOP_FILES = new Set(['manifest.json', 'exercises.json']);
const TOP_DIRS = new Set(['chapters', 'generated', 'img', 'audio']);
const PERSONAL = /^(progress.*\.json|\.progress.*\.tmp)$/;

export class PackageError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export interface PackageMarker {
  format: typeof PACKAGE_FORMAT;
  version: number;
  id: string;
  title: string;
  chapters: number;
  exportedAt: string;
}

export const archiveName = (id: string) => `${id}.studybuddy.zip`;

function packageDir(root: string, id: string): string {
  if (!PKG_ID.test(id)) throw new PackageError(`Ungültige Paket-ID „${id}“.`);
  const dir = resolve(root, id);
  if (!dir.startsWith(resolve(root) + sep)) throw new PackageError(`Ungültige Paket-ID „${id}“.`);
  return dir;
}

function walk(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(full, base));
    else if (d.isFile()) out.push(relative(base, full).split(sep).join('/'));
  }
  return out.sort();
}

function allowed(name: string): boolean {
  const parts = name.split('/');
  if (parts.length === 1) return TOP_FILES.has(name);
  return TOP_DIRS.has(parts[0]) && parts.every((p) => p !== '' && p !== '.' && p !== '..');
}

/** Packt ein gebautes Paket ohne persönlichen Fortschritt. */
export function exportPackage(root: string, id: string, now = new Date()): { name: string; data: Buffer; marker: PackageMarker } {
  const dir = packageDir(root, id);
  if (!existsSync(join(dir, 'manifest.json'))) throw new PackageError(`Paket „${id}“ gibt es nicht.`, 404);
  const manifest = ManifestSchema.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')));
  const marker: PackageMarker = { format: PACKAGE_FORMAT, version: PACKAGE_FORMAT_VERSION, id: manifest.id, title: manifest.title, chapters: manifest.chapters.length, exportedAt: now.toISOString() };
  const files = walk(dir).filter((f) => allowed(f) && !PERSONAL.test(posix.basename(f)));
  const entries: ZipEntry[] = [
    { name: MARKER, data: Buffer.from(JSON.stringify(marker, null, 2)) },
    ...files.map((f) => ({ name: `${id}/${f}`, data: readFileSync(join(dir, ...f.split('/'))) })),
  ];
  return { name: archiveName(id), data: writeZip(entries, now), marker };
}

export interface ImportResult {
  package: PackageIndexEntry;
  replaced: boolean;
  files: number;
  warnings: number;
}

/**
 * Entpackt ein Paket-ZIP in einen Zwischenordner, prüft es vollständig (`validatePackage`) und
 * übernimmt es erst dann. `replace` ersetzt ein vorhandenes Paket gleicher ID; dessen
 * Fortschrittsdateien bleiben erhalten.
 */
export function importPackage(root: string, archive: Buffer, opts: { replace?: boolean } = {}): ImportResult {
  let entries: ZipEntry[];
  try {
    entries = readZip(archive, { maxEntries: MAX_ENTRIES, maxTotalBytes: MAX_UNPACKED_BYTES });
  } catch (e) {
    throw new PackageError(e instanceof ZipError ? `Datei ist kein lesbares Lernpaket: ${e.message}` : String(e));
  }
  const markerEntry = entries.find((e) => e.name === MARKER);
  if (!markerEntry) throw new PackageError('Kein study-buddy-Lernpaket (study-buddy-package.json fehlt). Fortschritts-Sicherungen importierst du unter „Fortschritt sichern“.');
  let marker: PackageMarker;
  try {
    marker = JSON.parse(markerEntry.data.toString('utf8'));
  } catch {
    throw new PackageError('study-buddy-package.json ist kein gültiges JSON.');
  }
  if (marker.format !== PACKAGE_FORMAT) throw new PackageError('Kein study-buddy-Lernpaket.');
  if (typeof marker.version !== 'number' || marker.version > PACKAGE_FORMAT_VERSION) throw new PackageError(`Paketformat ${marker.version} ist neuer als diese App. Bitte study-buddy aktualisieren (git pull).`);
  const id = String(marker.id);
  const target = packageDir(root, id);

  const files = entries.filter((e) => e !== markerEntry);
  for (const e of files) {
    const rel = e.name.startsWith(`${id}/`) ? e.name.slice(id.length + 1) : null;
    if (rel === null || !allowed(rel)) throw new PackageError(`Unerwartete Datei im Paket: ${e.name}`);
  }
  if (!files.some((e) => e.name === `${id}/manifest.json`)) throw new PackageError('manifest.json fehlt im Paket.');

  const exists = existsSync(join(target, 'manifest.json'));
  if (exists && !opts.replace) throw new PackageError(`Paket „${id}“ ist schon vorhanden.`, 409);

  mkdirSync(root, { recursive: true });
  const tmp = join(root, `.import-${id}-${randomBytes(4).toString('hex')}`);
  try {
    for (const e of files) {
      const out = join(tmp, ...e.name.slice(id.length + 1).split('/'));
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, e.data);
    }
    const manifest = ManifestSchema.safeParse(JSON.parse(readFileSync(join(tmp, 'manifest.json'), 'utf8')));
    if (!manifest.success) throw new PackageError('manifest.json passt nicht zum Schema dieser App-Version.');
    if (manifest.data.id !== id) throw new PackageError(`Paket-ID im Manifest („${manifest.data.id}“) passt nicht zur Marker-Datei („${id}“).`);
    const v = validatePackage(tmp, 'full');
    if (v.errors.length) throw new PackageError(`Paket ist fehlerhaft (${v.errors.length} Fehler), z. B.: ${v.errors[0]}`);

    if (exists) {
      for (const f of readdirSync(target)) if (PERSONAL.test(f)) copyFileSync(join(target, f), join(tmp, f));
      const old = `${tmp}-alt`;
      moveDir(target, old);
      moveDir(tmp, target);
      rmSync(old, REMOVE_OPTS);
    } else {
      moveDir(tmp, target);
    }
    const pkg = updateIndex(root).find((p) => p.id === id)!;
    return { package: pkg, replaced: exists, files: files.length, warnings: v.warnings.length };
  } finally {
    rmSync(tmp, REMOVE_OPTS);
  }
}

// ---------- HTTP ----------

const PREFIX = '/api/packages';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
type Next = (err?: unknown) => void;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function fromThisMachine(req: IncomingMessage): boolean {
  if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

async function readRaw(req: IncomingMessage, limit: number): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export function packagesMiddleware(dataRoot: string) {
  const root = resolve(dataRoot);
  return async (req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> => {
    const [path, query = ''] = (req.url ?? '').split('?');
    if (path !== PREFIX && !path.startsWith(`${PREFIX}/`)) return next();
    try {
      if (!fromThisMachine(req)) return sendJson(res, 403, { error: 'Nur von diesem Rechner erlaubt.' });
      if (path === PREFIX && req.method === 'GET') return sendJson(res, 200, { dataRoot: root, packages: listPackages(root) });
      if (path === `${PREFIX}/import`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'Methode nicht erlaubt.' });
        const body = await readRaw(req, MAX_ARCHIVE_BYTES);
        if (body === null) return sendJson(res, 413, { error: 'Datei zu groß.' });
        const replace = new URLSearchParams(query).get('replace') === '1';
        return sendJson(res, 200, importPackage(root, body, { replace }));
      }
      const m = /^\/api\/packages\/([^/]+)\/export$/.exec(path);
      if (m && req.method === 'GET') {
        const { name, data } = exportPackage(root, decodeURIComponent(m[1]));
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
        res.setHeader('Content-Length', String(data.length));
        res.setHeader('Cache-Control', 'no-store');
        res.end(data);
        return;
      }
      return sendJson(res, 404, { error: 'Unbekannter Endpunkt.' });
    } catch (e) {
      if (e instanceof PackageError) return sendJson(res, e.status, { error: e.message });
      return sendJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  };
}

export const STALE_IMPORT_MS = 10 * 60 * 1000;

/** Zwischenordner abgebrochener Importe (`.import-*`), die älter als `maxAgeMs` sind, löschen. */
export function removeStaleImports(root: string, now = Date.now(), maxAgeMs = STALE_IMPORT_MS): string[] {
  if (!existsSync(root)) return [];
  const removed: string[] = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('.import-')) continue;
    const dir = join(root, d.name);
    if (now - statSync(dir).mtimeMs < maxAgeMs) continue;
    rmSync(dir, REMOVE_OPTS);
    removed.push(d.name);
  }
  return removed.sort();
}

/**
 * Beim Serverstart: Reste abgebrochener Importe entfernen und bei leerer Datenwurzel `index.json` mit
 * leerer Liste anlegen, damit die App den Import anbietet.
 */
export function ensureDataRoot(root: string): void {
  removeStaleImports(root);
  if (!existsSync(join(root, 'index.json')) || !statSync(join(root, 'index.json')).isFile()) updateIndex(root);
}
