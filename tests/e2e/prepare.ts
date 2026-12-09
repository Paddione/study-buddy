// Baut das Fixture-Paket für E2E-Läufe nach tests/.tmp/data (kein Originalmaterial).
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildPackage } from '../../src/ingest/build.js';
import { validatePackage } from '../../src/ingest/validate.js';

const root = new URL('../..', import.meta.url).pathname;
const out = join(root, 'tests/.tmp/data');
rmSync(out, { recursive: true, force: true });
const report = await buildPackage({ source: join(root, 'tests/fixtures/source'), packageId: 'demo', out });
cpSync(join(root, 'tests/fixtures/generated'), join(report.packageDir, 'generated'), { recursive: true });
const v = validatePackage(report.packageDir, 'full');
if (v.errors.length) {
  console.error(v.errors.join('\n'));
  process.exit(1);
}
console.log(`E2E-Paket bereit: ${report.packageDir}`);
