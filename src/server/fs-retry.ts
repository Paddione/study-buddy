/**
 * Ordner verschieben, robust gegen Windows: Virenscanner und Indexdienst halten frisch geschriebene
 * Dateien kurz offen, `rename` scheitert dann mit EPERM/EACCES/EBUSY. Wie graceful-fs wird
 * wiederholt; reicht die Wartezeit nicht, wird kopiert und die Quelle gelöscht.
 */
import { cpSync, renameSync, rmSync } from 'node:fs';

export interface MoveDeps {
  rename: (from: string, to: string) => void;
  copyDir: (from: string, to: string) => void;
  remove: (path: string) => void;
  sleep: (ms: number) => void;
  now: () => number;
}

const RETRYABLE = new Set(['EPERM', 'EACCES', 'EBUSY']);
export const MOVE_BUDGET_MS = 8000;

export const REMOVE_OPTS = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 } as const;

const nodeDeps: MoveDeps = {
  rename: renameSync,
  copyDir: (from, to) => cpSync(from, to, { recursive: true, errorOnExist: true, force: false }),
  remove: (p) => rmSync(p, REMOVE_OPTS),
  sleep: (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
  now: () => Date.now(),
};

export function moveDir(from: string, to: string, deps: MoveDeps = nodeDeps, budgetMs = MOVE_BUDGET_MS): void {
  const start = deps.now();
  let wait = 50;
  for (;;) {
    try {
      deps.rename(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? '';
      if (!RETRYABLE.has(code)) throw e;
      if (deps.now() - start >= budgetMs) break;
      deps.sleep(wait);
      wait = Math.min(wait * 2, 500);
    }
  }
  deps.copyDir(from, to);
  deps.remove(from);
}
