import { test as base } from '@playwright/test';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export { expect } from '@playwright/test';

export const DATA_DIR = 'tests/.tmp/data/demo';

/** Entfernt Sicherungen im Testdatenverzeichnis, damit kein Test den Stand eines anderen wiederherstellt. */
export function removeBackups(): void {
  for (const f of readdirSync(DATA_DIR)) if (/^\.?progress/.test(f)) rmSync(join(DATA_DIR, f), { force: true });
}

export const test = base.extend<{ cleanBackups: void }>({
  cleanBackups: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      removeBackups();
      await use();
      // späte Sicherungen beim Schließen der Seite (pagehide) abwarten, dann aufräumen
      await new Promise((r) => setTimeout(r, 300));
      removeBackups();
    },
    { auto: true },
  ],
});
