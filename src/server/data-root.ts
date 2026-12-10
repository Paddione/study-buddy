import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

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
