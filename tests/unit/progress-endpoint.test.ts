import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KEEP_VERSIONS, listVersions, progressMiddleware } from '../../src/server/progress.js';

let root: string;
let server: Server;
let base: string;
const pkgDir = () => join(root, 'demo');
const exportFor = (pkg: string, n: number) => ({ format: 'study-buddy-progress', version: 2, package: pkg, exportedAt: `2027-01-0${n}T10:00:00.000Z`, entries: { [`${pkg}|exercise|E1`]: { status: 'geloest', n } } });
const put = (pkg: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/progress/${pkg}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'sb-progress-'));
  mkdirSync(join(root, 'demo'));
  writeFileSync(join(root, 'demo', 'manifest.json'), '{}');
  mkdirSync(join(root, 'leer'));
  writeFileSync(join(root, 'geheim.json'), '{"x":1}');
  const mw = progressMiddleware(root);
  server = createServer((req, res) => void mw(req, res, () => {
    res.statusCode = 418;
    res.end();
  }));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

beforeEach(() => {
  for (const f of readdirSync(pkgDir())) if (f.startsWith('progress') || f.startsWith('.progress')) rmSync(join(pkgDir(), f));
});

describe('Sicherungs-Endpunkt', () => {
  it('meldet fehlende Sicherung mit 204, schreibt und liest den Stand', async () => {
    expect((await fetch(`${base}/api/progress/demo`)).status).toBe(204);
    const res = await put('demo', exportFor('demo', 1));
    expect(res.status).toBe(200);
    expect(JSON.parse(readFileSync(join(pkgDir(), 'progress.json'), 'utf8'))).toEqual(exportFor('demo', 1));
    const got = await fetch(`${base}/api/progress/demo`);
    expect(got.status).toBe(200);
    expect(await got.json()).toEqual(exportFor('demo', 1));
    expect((await fetch(`${base}/anderes`)).status).toBe(418);
  });

  it('schreibt atomar ohne Reste und rotiert auf die letzten 5 Stände', async () => {
    for (let n = 1; n <= 8; n++) expect((await put('demo', exportFor('demo', n))).status).toBe(200);
    const files = readdirSync(pkgDir());
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([]);
    const versions = await listVersions(pkgDir());
    expect(versions).toHaveLength(KEEP_VERSIONS);
    expect(KEEP_VERSIONS).toBe(5);
    // aktuelle Datei = letzter Stand, neueste Rotation = vorletzter, älteste behaltene = dritter Stand
    expect(JSON.parse(readFileSync(join(pkgDir(), 'progress.json'), 'utf8')).entries['demo|exercise|E1'].n).toBe(8);
    expect(JSON.parse(readFileSync(join(pkgDir(), versions[0]), 'utf8')).entries['demo|exercise|E1'].n).toBe(7);
    expect(JSON.parse(readFileSync(join(pkgDir(), versions[4]), 'utf8')).entries['demo|exercise|E1'].n).toBe(3);
  });

  it('lehnt unbekannte Paket-IDs, Pfad-Traversal und fremde Inhalte ab', async () => {
    expect((await put('fremd', exportFor('fremd', 1))).status).toBe(404);
    expect((await put('leer', exportFor('leer', 1))).status).toBe(404);
    for (const evil of ['..%2Fgeheim.json', '%2E%2E', 'demo%2F..%2F..', '..', 'Demo', '%E0%A4%A']) {
      const res = await fetch(`${base}/api/progress/${evil}`, { method: 'PUT', body: JSON.stringify(exportFor('demo', 1)) });
      // 418 = URL-Normalisierung hat den Pfad schon vor dem Endpunkt aufgelöst, er greift gar nicht
      expect([400, 404, 418], evil).toContain(res.status);
    }
    expect(readFileSync(join(root, 'geheim.json'), 'utf8')).toBe('{"x":1}');
    expect((await put('demo', exportFor('fremd', 1))).status).toBe(400);
    expect((await put('demo', '{kein json')).status).toBe(400);
    expect((await put('demo', { format: 'anders', package: 'demo', entries: {}, exportedAt: 'x' })).status).toBe(400);
    expect((await fetch(`${base}/api/progress/demo`, { method: 'DELETE' })).status).toBe(405);
    expect(readdirSync(pkgDir()).filter((f) => f.startsWith('progress'))).toEqual([]);
  });

  it('lehnt Anfragen fremder Seiten ab, auch wenn sie über localhost kommen', async () => {
    expect((await put('demo', exportFor('demo', 1), { Origin: 'https://example.org' })).status).toBe(403);
    expect((await put('demo', exportFor('demo', 1), { Origin: 'http://localhost:5181' })).status).toBe(200);
  });

  it('lehnt Nicht-Loopback-Anfragen ab', async () => {
    const mw = progressMiddleware(root);
    for (const remoteAddress of ['192.168.1.20', '10.0.0.5', '::ffff:172.20.0.1', undefined]) {
      const req = Object.assign(Readable.from([JSON.stringify(exportFor('demo', 1))]), { url: '/api/progress/demo', method: 'PUT', headers: {}, socket: { remoteAddress } }) as unknown as IncomingMessage;
      const out: { status?: number; body?: string } = {};
      const res = { statusCode: 0, setHeader() {}, end(this: { statusCode: number }, b?: string) { out.status = this.statusCode; out.body = b; } } as unknown as ServerResponse;
      await mw(req, res, () => {});
      expect(out.status, String(remoteAddress)).toBe(403);
    }
    expect(readdirSync(pkgDir()).filter((f) => f.startsWith('progress'))).toEqual([]);
  });
});
