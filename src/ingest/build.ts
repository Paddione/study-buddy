import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { AudioMap, Chapter, Exam, Exercise, Heft, Manifest, TtsConfig } from '../schema/package.js';
import { ChapterSchema, ExerciseSchema, ManifestSchema } from '../schema/package.js';
import { parseHeftHtml } from './html.js';
import { parseHeftPdf } from './pdf.js';
import { matchCoreTopics, parseVorgaben } from './vorgaben.js';

import { updateIndex } from './package-index.js';
import { resolveDataRoot } from '../server/data-root.js';

export { updateIndex };

/** Datenwurzel für die CLI, siehe `resolveDataRoot`. */
export function dataRoot(): string {
  return resolveDataRoot();
}

export interface BuildOptions {
  source: string;
  packageId: string;
  out: string;
  /** auto: HTML bevorzugt, sonst PDF */
  format?: 'auto' | 'html' | 'pdf';
  /** nur diese Dateien (Basisnamen ohne Endung) */
  only?: string[];
  title?: string;
  /** Optionale TTS-Auswahl beim Ingest (was vertont werden soll). */
  tts?: TtsConfig;
}

export interface BuildReport {
  packageDir: string;
  hefte: { id: string; format: string; chapters: number; exercises: number; withSolution: number; sourceExerciseCount: number; images: number }[];
  warnings: string[];
}

const VORGABEN_NAMES = ['vorgaben.txt', 'klausurvorgaben.txt', 'pruefungsvorgaben.txt'];

/** Gruppiert Quelldateien nach Basisnamen und wählt das Format. */
export function selectSources(source: string, format: BuildOptions['format'] = 'auto', only?: string[]): { base: string; file: string; format: 'html' | 'pdf' }[] {
  const files = readdirSync(source).filter((f) => !f.startsWith('_') && !f.startsWith('.'));
  const groups = new Map<string, { html?: string; pdf?: string }>();
  for (const f of files) {
    const ext = extname(f).toLowerCase();
    if (ext !== '.html' && ext !== '.htm' && ext !== '.pdf') continue;
    const base = basename(f, extname(f));
    const g = groups.get(base) ?? {};
    if (ext === '.pdf') g.pdf = f;
    else g.html = f;
    groups.set(base, g);
  }
  const out: { base: string; file: string; format: 'html' | 'pdf' }[] = [];
  for (const [base, g] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (only && !only.includes(base)) continue;
    const pick = format === 'pdf' ? (g.pdf ? 'pdf' : null) : format === 'html' ? (g.html ? 'html' : null) : g.html ? 'html' : g.pdf ? 'pdf' : null;
    if (pick) out.push({ base, file: pick === 'html' ? g.html! : g.pdf!, format: pick });
  }
  return out;
}

export async function buildPackage(opts: BuildOptions): Promise<BuildReport> {
  const dir = join(opts.out, opts.packageId);
  mkdirSync(dir, { recursive: true });
  // Bestehende TTS-Wahl und Audio-Zuordnung vor dem Überschreiben sichern (generated/ und audio/ bleiben erhalten)
  let prevManifest: Manifest | null = null;
  const prevPath = join(dir, 'manifest.json');
  if (existsSync(prevPath)) {
    const parsed = ManifestSchema.safeParse(JSON.parse(readFileSync(prevPath, 'utf8')));
    if (parsed.success) prevManifest = parsed.data;
  }
  // Ingest-Ergebnisse neu schreiben, generierte Inhalte (generated/) und Audio (audio/) behalten
  for (const sub of ['chapters', 'img']) rmSync(join(dir, sub), { recursive: true, force: true });
  mkdirSync(join(dir, 'chapters'), { recursive: true });
  mkdirSync(join(dir, 'img'), { recursive: true });
  mkdirSync(join(dir, 'generated'), { recursive: true });

  const sink = (data: Buffer, ext: string): string => {
    const name = `${createHash('sha256').update(data).digest('hex').slice(0, 16)}.${ext}`;
    const path = join(dir, 'img', name);
    if (!existsSync(path)) writeFileSync(path, data);
    return `img/${name}`;
  };

  const vorgabenFile = readdirSync(opts.source).find((f) => VORGABEN_NAMES.includes(f.toLowerCase()));
  const exam: Exam = vorgabenFile
    ? parseVorgaben(readFileSync(join(opts.source, vorgabenFile), 'utf8'))
    : { module: opts.packageId.toUpperCase(), title: opts.title ?? opts.packageId, relevantHefte: [], coreTopics: [], aids: [], notes: [] };

  const warnings: string[] = vorgabenFile ? [] : ['Keine Vorgaben-Datei gefunden (Kernthemen/Hilfsmittel leer)'];
  const hefte: Heft[] = [];
  const chapters: Chapter[] = [];
  const exercises: Exercise[] = [];
  const report: BuildReport['hefte'] = [];

  for (const src of selectSources(opts.source, opts.format, opts.only)) {
    const raw = readFileSync(join(opts.source, src.file));
    const parsed = src.format === 'html' ? parseHeftHtml(raw.toString('utf8'), src.file, sink) : await parseHeftPdf(new Uint8Array(raw), src.file);
    if (exam.relevantHefte.length && !exam.relevantHefte.includes(parsed.heft.id)) {
      warnings.push(`${parsed.heft.id} steht nicht in den prüfungsrelevanten Heften (${exam.relevantHefte.join(', ')})`);
    }
    hefte.push(parsed.heft);
    chapters.push(...parsed.chapters);
    exercises.push(...parsed.exercises);
    warnings.push(...parsed.warnings.map((w) => `${parsed.heft.id}: ${w}`));
    report.push({
      id: parsed.heft.id,
      format: src.format,
      chapters: parsed.chapters.length,
      exercises: parsed.exercises.length,
      withSolution: parsed.exercises.filter((e) => e.solutionHtml).length,
      sourceExerciseCount: parsed.heft.sourceExerciseCount,
      images: parsed.heft.imageCount,
    });
  }

  for (const c of chapters) writeFileSync(join(dir, 'chapters', `${c.id}.json`), JSON.stringify(ChapterSchema.parse(c)));
  writeFileSync(join(dir, 'exercises.json'), JSON.stringify(exercises.map((e) => ExerciseSchema.parse(e))));

  const keptAudio: AudioMap = {};
  if (prevManifest?.audio) {
    for (const [k, rel] of Object.entries(prevManifest.audio)) {
      if (existsSync(join(dir, rel))) keptAudio[k] = rel;
    }
  }
  const tts = opts.tts ?? prevManifest?.tts;

  const manifest: Manifest = ManifestSchema.parse({
    schemaVersion: 1,
    id: opts.packageId,
    title: opts.title ?? (exam.title ? `${exam.module} – ${exam.title}` : opts.packageId),
    createdAt: new Date().toISOString(),
    exam,
    hefte,
    chapters: chapters.map((c) => ({
      id: c.id,
      heftId: c.heftId,
      number: c.number,
      title: c.title,
      wordCount: c.wordCount,
      exerciseCount: c.exerciseIds.length,
      coreTopics: matchCoreTopics(exam.coreTopics, [c.title, ...c.sections.map((s) => s.title)]),
    })),
    ...(tts ? { tts } : {}),
    ...(Object.keys(keptAudio).length ? { audio: keptAudio } : {}),
  });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  updateIndex(opts.out);
  return { packageDir: dir, hefte: report, warnings };
}
