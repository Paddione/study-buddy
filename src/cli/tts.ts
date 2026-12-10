import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { dataRoot } from '../ingest/build.js';
import { formatReport, validatePackage } from '../ingest/validate.js';
import type { AudioMap, Chapter, Exercise, GeneratedChapter, Manifest, TtsScope } from '../schema/package.js';
import { ChapterSchema, ExerciseSchema, GeneratedChapterSchema, ManifestSchema } from '../schema/package.js';
import { collectTtsSlots, parseTtsScopes } from '../tts/slots.js';
import { parseArgs } from './args.js';

const args = parseArgs(process.argv.slice(2));
if (typeof args.package !== 'string') {
  console.error(
    'Aufruf: npm run tts -- --package <paket-id> [--scope explanation,studytext,exercises|both|all] [--chapter ID1,ID2] [--section 2.1] [--voice mann-ruhig] [--backend auto|audiocpp|pytorch] [--device auto|cuda:0|vulkan:0|igpu|cpu] [--model 1.7b|0.6b] [--batch-size 4] [--force] [--dry-run] [--out <datenwurzel>]',
  );
  process.exit(2);
}

const root = resolve(typeof args.out === 'string' ? args.out : dataRoot());
const dir = join(root, args.package);
const manifestPath = join(dir, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error(`Paket nicht gefunden: ${manifestPath}`);
  process.exit(1);
}

const manifest: Manifest = ManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
const chapters: Chapter[] = manifest.chapters.map((ref) => ChapterSchema.parse(JSON.parse(readFileSync(join(dir, 'chapters', `${ref.id}.json`), 'utf8'))));
const exercises: Exercise[] = ExerciseSchema.array().parse(JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf8')));
const generated: Record<string, GeneratedChapter | undefined> = {};
for (const ref of manifest.chapters) {
  const gp = join(dir, 'generated', `${ref.id}.json`);
  if (existsSync(gp)) generated[ref.id] = GeneratedChapterSchema.parse(JSON.parse(readFileSync(gp, 'utf8')));
}

const sectionNumbers = typeof args.section === 'string' ? args.section.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
const chapterIds =
  typeof args.chapter === 'string'
    ? args.chapter.split(',').map((s) => s.trim()).filter(Boolean)
    : manifest.tts?.chapters;

let scopes: TtsScope[];
if (typeof args.scope === 'string') {
  scopes = parseTtsScopes(args.scope);
} else if (sectionNumbers?.length) {
  scopes = ['studytext'];
} else if (manifest.tts?.scopes.length) {
  scopes = manifest.tts.scopes;
} else if (chapterIds?.length) {
  scopes = ['explanation', 'studytext'];
} else {
  console.error('Keine TTS-Bereiche gewählt. Übergib --scope explanation|studytext|exercises|both|all oder lege --tts beim Ingest fest.');
  process.exit(2);
}

const voice = typeof args.voice === 'string' && args.voice.trim() ? args.voice.trim() : (manifest.tts?.voice ?? 'mann-ruhig');
const backend = typeof args.backend === 'string' ? args.backend : 'auto';
const device = typeof args.device === 'string' ? args.device : 'auto';
const model = typeof args.model === 'string' ? args.model : '1.7b';
const batchSize = typeof args['batch-size'] === 'string' ? Math.max(1, Number(args['batch-size']) || 4) : 4;
const force = args.force === true;
const dryRun = args['dry-run'] === true;

const allSlots = collectTtsSlots({ chapters, generated, exercises, scopes, chapterIds, sectionNumbers });
const todo = allSlots.filter((s) => force || !existsSync(join(dir, s.file)));

console.log(`Paket: ${manifest.id} (${dir})`);
console.log(`Bereiche: ${scopes.join(', ')} | Stimme: ${voice} | Slots passend: ${allSlots.length}, zu rendern: ${todo.length}`);
for (const s of allSlots) {
  const mark = todo.includes(s) ? '[RENDER]' : '[VORHANDEN]';
  console.log(`  ${mark} ${s.key} (${s.text.length} Zeichen) -> ${s.file}  (${s.label})`);
}

if (dryRun || !todo.length) {
  if (!dryRun && allSlots.length) {
    // Bereits vorhandene Dateien im Manifest registrieren, falls noch nicht eingetragen
    const audio: AudioMap = { ...(manifest.audio ?? {}) };
    let changed = false;
    for (const s of allSlots) {
      if (existsSync(join(dir, s.file)) && audio[s.key] !== s.file) {
        audio[s.key] = s.file;
        changed = true;
      }
    }
    if (changed) {
      manifest.audio = audio;
      writeFileSync(manifestPath, JSON.stringify(ManifestSchema.parse(manifest), null, 2));
      console.log('manifest.json aktualisiert.');
    }
  }
  process.exit(0);
}

const defaultPython = join(homedir(), 'unsloth-boxes/voice-tts/.venv/bin/python');
const pythonBin = process.env.STUDY_BUDDY_TTS_PYTHON || (existsSync(defaultPython) ? defaultPython : 'python3');
const voicesDir = process.env.STUDY_BUDDY_TTS_VOICES || join(homedir(), 'unsloth-boxes/voice-tts/voices');
const scriptPath = new URL('../../scripts/render-tts.py', import.meta.url).pathname;

mkdirSync(join(dir, 'audio'), { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'sb-tts-'));
const jobFile = join(tmp, 'job.json');
writeFileSync(
  jobFile,
  JSON.stringify(
    {
      voice,
      voicesDir,
      backend,
      device,
      model,
      batchSize,
      language: 'German',
      items: todo.map((s) => ({ key: s.key, outPath: join(dir, s.file), text: s.text })),
    },
    null,
    2,
  ),
);

try {
  const res = spawnSync(pythonBin, [scriptPath, '--job', jobFile], { stdio: 'inherit', env: process.env });
  if (res.error) throw res.error;
  if (res.status !== 0) process.exit(res.status ?? 1);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const audio: AudioMap = { ...(manifest.audio ?? {}) };
for (const s of allSlots) {
  if (existsSync(join(dir, s.file))) audio[s.key] = s.file;
}
manifest.audio = audio;
writeFileSync(manifestPath, JSON.stringify(ManifestSchema.parse(manifest), null, 2));

const v = validatePackage(dir, 'ingest');
console.log(formatReport(v));
process.exit(v.errors.length ? 1 : 0);
