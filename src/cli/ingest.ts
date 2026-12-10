import { resolve } from 'node:path';
import { buildPackage, dataRoot } from '../ingest/build.js';
import { formatReport, validatePackage } from '../ingest/validate.js';
import { parseTtsScopes } from '../tts/slots.js';
import { parseArgs } from './args.js';

const args = parseArgs(process.argv.slice(2));
if (typeof args.source !== 'string' || typeof args.package !== 'string') {
  console.error(
    'Aufruf: npm run ingest -- --source <ordner> --package <paket-id> [--out <datenwurzel>] [--format auto|html|pdf] [--only A,B] [--title "…"] [--tts none|explanation|studytext|exercises|both|all] [--tts-chapters A,B] [--tts-voice mann-ruhig]',
  );
  process.exit(2);
}
const out = resolve(typeof args.out === 'string' ? args.out : dataRoot());
const tts =
  typeof args.tts === 'string' || typeof args['tts-chapters'] === 'string' || typeof args['tts-voice'] === 'string'
    ? {
        scopes: typeof args.tts === 'string' ? parseTtsScopes(args.tts) : [],
        ...(typeof args['tts-chapters'] === 'string' ? { chapters: args['tts-chapters'].split(',').map((s) => s.trim()).filter(Boolean) } : {}),
        voice: typeof args['tts-voice'] === 'string' && args['tts-voice'].trim() ? args['tts-voice'].trim() : 'mann-ruhig',
      }
    : undefined;
const report = await buildPackage({
  source: resolve(args.source),
  packageId: args.package,
  out,
  format: (typeof args.format === 'string' ? args.format : 'auto') as 'auto' | 'html' | 'pdf',
  only: typeof args.only === 'string' ? args.only.split(',') : undefined,
  title: typeof args.title === 'string' ? args.title : undefined,
  tts,
});
for (const w of report.warnings) console.log(`Hinweis: ${w}`);
const v = validatePackage(report.packageDir, 'ingest');
console.log(`Paket: ${report.packageDir}`);
if (tts) {
  console.log(
    `Vertonung vorgemerkt: ${tts.scopes.length ? tts.scopes.join(', ') : 'keine'} (Stimme: ${tts.voice}${tts.chapters?.length ? `, Kapitel: ${tts.chapters.join(', ')}` : ''})`,
  );
}
console.log(formatReport(v));
process.exit(v.errors.length ? 1 : 0);
