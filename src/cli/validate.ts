import { join, resolve } from 'node:path';
import { dataRoot } from '../ingest/build.js';
import { formatReport, validatePackage, type Stage } from '../ingest/validate.js';
import { parseArgs } from './args.js';

const args = parseArgs(process.argv.slice(2));
if (typeof args.package !== 'string') {
  console.error('Aufruf: npm run validate -- --package <paket-id> [--data <datenwurzel>] [--stage ingest|full] [--count | --count-missing-interactive | --count-missing-choices]');
  process.exit(2);
}
const root = resolve(typeof args.data === 'string' ? args.data : dataRoot());
const stage = (args.stage === 'ingest' ? 'ingest' : 'full') as Stage;
const r = validatePackage(join(root, args.package), stage);
if (args['count-missing-choices']) console.log(r.stats.missingChoices);
else if (args['count-missing-interactive']) console.log(r.stats.missingInteractive);
else if (args.count) console.log(r.errors.length);
else console.log(formatReport(r));
process.exit(r.errors.length ? 1 : 0);
