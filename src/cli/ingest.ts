import { resolve } from 'node:path';
import { buildPackage, dataRoot } from '../ingest/build.js';
import { formatReport, validatePackage } from '../ingest/validate.js';
import { parseArgs } from './args.js';

const args = parseArgs(process.argv.slice(2));
if (typeof args.source !== 'string' || typeof args.package !== 'string') {
  console.error('Aufruf: npm run ingest -- --source <ordner> --package <paket-id> [--out <datenwurzel>] [--format auto|html|pdf] [--only A,B] [--title "…"]');
  process.exit(2);
}
const out = resolve(typeof args.out === 'string' ? args.out : dataRoot());
const report = await buildPackage({
  source: resolve(args.source),
  packageId: args.package,
  out,
  format: (typeof args.format === 'string' ? args.format : 'auto') as 'auto' | 'html' | 'pdf',
  only: typeof args.only === 'string' ? args.only.split(',') : undefined,
  title: typeof args.title === 'string' ? args.title : undefined,
});
for (const w of report.warnings) console.log(`Hinweis: ${w}`);
const v = validatePackage(report.packageDir, 'ingest');
console.log(`Paket: ${report.packageDir}`);
console.log(formatReport(v));
process.exit(v.errors.length ? 1 : 0);
