import { existsSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/** Paketordner der Entwicklungsumgebung des Repo-Eigners (Laufwerk F: unter WSL). */
export const LEGACY_DATA_ROOT = '/mnt/f/study-buddy-content/_built';
/** Standard auf jedem anderen Rechner: `_built/` im Repo-Ordner (per `.gitignore` ausgeschlossen). */
export const LOCAL_DATA_ROOT = '_built';

/**
 * Datenwurzel mit allen gebauten Lernpaketen: `STUDY_BUDDY_DATA`, sonst F: (falls vorhanden),
 * sonst `_built/` im aktuellen Arbeitsverzeichnis (Repo-Ordner).
 */
export function resolveDataRoot(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd(), exists: (p: string) => boolean = existsSync): string {
  if (env.STUDY_BUDDY_DATA) return resolve(cwd, env.STUDY_BUDDY_DATA);
  if (exists(LEGACY_DATA_ROOT)) return LEGACY_DATA_ROOT;
  return resolve(cwd, LOCAL_DATA_ROOT);
}

/**
 * Filter für `server.watch.ignored`: Vite soll die Datenwurzel nicht beobachten. Unter Windows hält der
 * Watcher sonst Handles auf die Paketordner, und der Paketimport kann sie nicht umbenennen.
 */
export function isInsideDataRoot(dataRoot: string): (path: string) => boolean {
  const root = resolve(dataRoot);
  return (path) => {
    const p = resolve(path);
    return p === root || p.startsWith(root + sep);
  };
}

/**
 * Projektverzeichnis als echter Pfad. Unter Windows kann das Arbeitsverzeichnis ein 8.3-Kurzpfad sein
 * (`C:\Users\PATRIC~1\…`); Vite löst `node_modules` dann über den Langpfad auf und liefert
 * `/@vite/client` mit 404 aus. `realpath.native` macht daraus den Langpfad.
 */
export function nativeProjectRoot(dir: string, realpath: (p: string) => string = realpathSync.native): string {
  try {
    return realpath(dir);
  } catch {
    return dir;
  }
}
