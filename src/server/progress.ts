/**
 * Sicherungs-Endpunkt für den Vite-Server (Dev und Preview): `/api/progress/<paket-id>`.
 * GET liefert `<daten>/<paket-id>/progress.json` (204, wenn noch keine Sicherung existiert),
 * PUT/POST schreibt sie atomar und hält die letzten `KEEP_VERSIONS` Stände als
 * `progress.<zeitstempel>.json`. Nur Anfragen von 127.0.0.1/::1 und, falls der Browser einen
 * Origin mitschickt, nur von localhost-Seiten; Paket-ID muss ein vorhandenes Paket sein.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, promises as fs, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';

export const KEEP_VERSIONS = 5;
export const MAX_BODY_BYTES = 8 * 1024 * 1024;
const PREFIX = '/api/progress/';
const PKG_ID = /^[a-z0-9-]+$/;
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

type Next = (err?: unknown) => void;

function send(res: ServerResponse, status: number, body?: unknown): void {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  if (body === undefined) {
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function fromLocalPage(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const stamp = (d: Date) => d.toISOString().replace(/[:.]/g, '-');

/** Rotierte Stände eines Pakets, neueste zuerst. */
export async function listVersions(dir: string): Promise<string[]> {
  const names = await fs.readdir(dir);
  return names.filter((n) => /^progress\.\d{4}-\d{2}-\d{2}T[\d-]+Z\.json$/.test(n)).sort().reverse();
}

/** Schreibt `progress.json` atomar; der bisherige Stand wandert in die Rotation. */
export async function writeProgress(dir: string, json: string, now = new Date()): Promise<void> {
  const target = join(dir, 'progress.json');
  const tmp = join(dir, `.progress.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  await fs.writeFile(tmp, json, 'utf8');
  try {
    if (existsSync(target)) {
      // eindeutiger Zeitstempel, damit die Reihenfolge auch bei schnellen Folgeschreibvorgängen stimmt
      let t = now.getTime();
      while (existsSync(join(dir, `progress.${stamp(new Date(t))}.json`))) t++;
      const rotated = join(dir, `progress.${stamp(new Date(t))}.json`);
      await fs.copyFile(target, rotated);
    }
    await fs.rename(tmp, target);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
  for (const old of (await listVersions(dir)).slice(KEEP_VERSIONS)) await fs.rm(join(dir, old), { force: true });
}

export function progressMiddleware(dataRoot: string) {
  const root = resolve(dataRoot);
  return async (req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> => {
    const path = (req.url ?? '').split('?')[0];
    if (!path.startsWith(PREFIX)) return next();
    try {
      if (!LOOPBACK.has(req.socket.remoteAddress ?? '') || !fromLocalPage(req)) return send(res, 403, { error: 'Nur von diesem Rechner erlaubt.' });
      let pkg: string;
      try {
        pkg = decodeURIComponent(path.slice(PREFIX.length));
      } catch {
        return send(res, 400, { error: 'Ungültige Paket-ID.' });
      }
      if (!PKG_ID.test(pkg)) return send(res, 400, { error: 'Ungültige Paket-ID.' });
      const dir = resolve(root, pkg);
      if (!dir.startsWith(root + sep) || !existsSync(join(dir, 'manifest.json')) || !statSync(dir).isDirectory()) return send(res, 404, { error: `Paket „${pkg}“ gibt es nicht.` });
      const file = join(dir, 'progress.json');

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (!existsSync(file)) return send(res, 204);
        const text = await fs.readFile(file, 'utf8');
        res.setHeader('Last-Modified', statSync(file).mtime.toUTCString());
        return send(res, 200, req.method === 'HEAD' ? undefined : text);
      }
      if (req.method !== 'PUT' && req.method !== 'POST') {
        res.setHeader('Allow', 'GET, HEAD, PUT, POST');
        return send(res, 405, { error: 'Methode nicht erlaubt.' });
      }
      const body = await readBody(req);
      if (body === null) return send(res, 413, { error: 'Sicherung zu groß.' });
      let data: { format?: unknown; package?: unknown; entries?: unknown; exportedAt?: unknown };
      try {
        data = JSON.parse(body);
      } catch {
        return send(res, 400, { error: 'Kein gültiges JSON.' });
      }
      if (data?.format !== 'study-buddy-progress' || data.package !== pkg || typeof data.entries !== 'object' || !data.entries || typeof data.exportedAt !== 'string') {
        return send(res, 400, { error: 'Kein study-buddy-Export für dieses Paket.' });
      }
      await writeProgress(dir, JSON.stringify(data, null, 1));
      return send(res, 200, { ok: true, savedAt: new Date().toISOString(), exportedAt: data.exportedAt });
    } catch (e) {
      return send(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  };
}
