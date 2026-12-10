import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataRoot } from '../ingest/build.js';
import { listPackages } from '../ingest/package-index.js';
import { exportPackage, importPackage, PackageError } from '../server/packages.js';
import { parseArgs } from './args.js';

const USAGE = `Aufruf:
  npm run package -- list                                   Pakete der Datenwurzel anzeigen
  npm run package -- export --package <id> [--out <datei>]  Paket als <id>.studybuddy.zip exportieren
  npm run package -- import --file <datei> [--replace]      Paket-ZIP importieren (--replace ersetzt, Fortschritt bleibt)
Optional überall: --data <datenwurzel> (sonst STUDY_BUDDY_DATA, F: oder _built/ im Repo)`;

const [cmd, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
const root = resolve(typeof args.data === 'string' ? args.data : dataRoot());

try {
  if (cmd === 'list') {
    console.log(`Datenwurzel: ${root}`);
    const pkgs = listPackages(root);
    if (!pkgs.length) console.log('(noch keine Pakete)');
    for (const p of pkgs) console.log(`${p.id}\t${p.chapters} Kapitel\t${p.title}`);
  } else if (cmd === 'export' && typeof args.package === 'string') {
    const { name, data, marker } = exportPackage(root, args.package);
    const out = resolve(typeof args.out === 'string' ? args.out : name);
    writeFileSync(out, data);
    console.log(`${marker.title}: ${marker.chapters} Kapitel, ${(data.length / 1024 / 1024).toFixed(1)} MB → ${out}`);
  } else if (cmd === 'import' && typeof args.file === 'string') {
    if (!existsSync(args.file)) throw new PackageError(`Datei ${args.file} gibt es nicht.`);
    const r = importPackage(root, readFileSync(args.file), { replace: args.replace === true });
    console.log(`${r.replaced ? 'Ersetzt' : 'Importiert'}: ${r.package.title} (${r.package.id}, ${r.package.chapters} Kapitel, ${r.files} Dateien) nach ${root}`);
  } else {
    console.error(USAGE);
    process.exit(2);
  }
} catch (e) {
  console.error(e instanceof PackageError && e.status === 409 ? `${e.message} Mit --replace ersetzen (Fortschritt bleibt erhalten).` : e instanceof Error ? e.message : String(e));
  process.exit(1);
}
