import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { isInsideDataRoot, nativeProjectRoot, resolveDataRoot } from './src/server/data-root';
import { ensureDataRoot, packagesMiddleware } from './src/server/packages';
import { progressMiddleware } from './src/server/progress';

const DATA_ROOT = resolveDataRoot();
const TYPES: Record<string, string> = { '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

/** Liefert gebaute Lernpakete unter /data/ aus, ohne sie ins Bundle zu kopieren. */
function dataMiddleware(): Connect.NextHandleFunction {
  return (req, res, next) => {
    const url = decodeURIComponent((req.url ?? '').split('?')[0]);
    if (!url.startsWith('/data/')) return next();
    const file = resolve(DATA_ROOT, `.${url.slice('/data'.length)}`);
    if (!(file === DATA_ROOT || file.startsWith(DATA_ROOT + sep)) || !existsSync(file) || !statSync(file).isFile()) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(res);
  };
}

function studyData(): Plugin {
  return {
    name: 'study-buddy-data',
    configureServer(server) {
      ensureDataRoot(DATA_ROOT);
      server.middlewares.use(packagesMiddleware(DATA_ROOT));
      server.middlewares.use(progressMiddleware(DATA_ROOT));
      server.middlewares.use(dataMiddleware());
    },
    configurePreviewServer(server) {
      ensureDataRoot(DATA_ROOT);
      server.middlewares.use(packagesMiddleware(DATA_ROOT));
      server.middlewares.use(progressMiddleware(DATA_ROOT));
      server.middlewares.use(dataMiddleware());
    },
  };
}

export default defineConfig({
  // Langpfad statt Windows-Kurzpfad, sonst findet Vite seinen Client nicht (404 auf /@vite/client)
  root: nativeProjectRoot(process.cwd()),
  plugins: [react(), studyData()],
  // Datenwurzel nicht beobachten: liegt sie im Repo (_built/), sperrt der Watcher unter Windows den Paketimport
  server: { port: 5181, watch: { ignored: [isInsideDataRoot(DATA_ROOT)] } },
  preview: { port: 5182 },
});
