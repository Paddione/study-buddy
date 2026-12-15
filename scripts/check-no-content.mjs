#!/usr/bin/env node
// Verhindert, dass urheberrechtlich geschütztes Studienmaterial ins öffentliche Repo gelangt.
// Prüft alle versionierten und nicht ignorierten neuen Dateien. `--count` gibt nur die Zahl der Verstöße aus.
import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const FIXTURES = /^tests\/fixtures\//;
const MARKERS = ['SEUME Publishing', 'Wilhelm Büchner Hochschule', '© HfB', 'HTML Tools 10.'];
// Doku darf die Quelle beschreiben; Inhalte (HTML/JSON/Text/Bilder) nicht.
const MARKER_EXEMPT = (f) => f.endsWith('.md') || f === 'scripts/check-no-content.mjs';
const RASTER = /\.(jpe?g|png|gif|tiff?|bmp|webp)$/i;
const AUDIO = /\.(ogg|opus|mp3|wav|m4a|flac)$/i;
const MAX_BYTES = 1024 * 1024;

const violations = [];
for (const f of files) {
  const abs = join(root, f);
  if (!existsSync(abs)) continue;
  const lower = f.toLowerCase();
  if (lower.endsWith('.pdf')) violations.push(`${f}: PDF-Dateien sind verboten`);
  if (/\.html?$/.test(lower) && f !== 'index.html' && !FIXTURES.test(f)) violations.push(`${f}: HTML außerhalb tests/fixtures/`);
  if (RASTER.test(lower)) violations.push(`${f}: Rasterbild (mögliche Originalabbildung)`);
  if (AUDIO.test(lower) && !FIXTURES.test(f)) violations.push(`${f}: Audiodatei außerhalb tests/fixtures/`);
  if (/(^|\/)(_built|content)\//.test(f)) violations.push(`${f}: gebautes Paket oder Quellordner`);
  if (/(^|\/)audio\//.test(f) && !FIXTURES.test(f)) violations.push(`${f}: Audio-Ordner außerhalb tests/fixtures/`);
  if (/(^|\/)(chapters|generated)\/(?:[^/]+\/)*[^/]+\.json$/.test(f) && !FIXTURES.test(f)) violations.push(`${f}: Paketdaten außerhalb tests/fixtures/`);
  if (/(^|\/)(exercises|manifest)\.json$/.test(f) && !FIXTURES.test(f)) violations.push(`${f}: Paketdaten außerhalb tests/fixtures/`);
  if (/\.studybuddy\.zip$/.test(lower) || (lower.endsWith('.zip') && !FIXTURES.test(f))) violations.push(`${f}: Paket- oder ZIP-Archiv (enthält Studienmaterial)`);
  if (/(^|\/)\.?progress[^/]*\.(json|tmp)$/.test(f)) violations.push(`${f}: Fortschrittssicherung (persönlicher Lernstand)`);
  const st = lstatSync(abs);
  if (!st.isFile()) continue;
  const size = st.size;
  if (size > MAX_BYTES) violations.push(`${f}: ${size} Bytes (> 1 MiB)`);
  if (!MARKER_EXEMPT(f) && size <= MAX_BYTES * 4) {
    const text = readFileSync(abs, 'utf8');
    for (const m of MARKERS) if (text.includes(m)) violations.push(`${f}: enthält Quellkennzeichen „${m}“`);
  }
}

if (process.argv.includes('--count')) {
  console.log(violations.length);
} else {
  for (const v of violations) console.error(`VERSTOSS ${v}`);
  console.log(violations.length ? `${violations.length} Verstöße` : 'ok: kein Studienmaterial im Repo');
}
process.exit(violations.length && !process.argv.includes('--count') ? 1 : 0);
