import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { Chapter, Exam, Exercise, Heft, Manifest } from '../schema/package.js';
import { ChapterSchema, ExerciseSchema, ManifestSchema } from '../schema/package.js';
import { parseHeftHtml } from './html.js';
import { parseHeftPdf } from './pdf.js';
import { matchCoreTopics, parseVorgaben } from './vorgaben.js';

export const DEFAULT_DATA_ROOT = '/mnt/f/study-buddy-content/_built';

export function dataRoot(): string {
  return process.env.STUDY_BUDDY_DATA || DEFAULT_DATA_ROOT;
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
  // Ingest-Ergebnisse neu schreiben, generierte Inhalte (generated/) behalten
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
  });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  updateIndex(opts.out);
  return { packageDir: dir, hefte: report, warnings };
}

/** `index.json` im Datenwurzelverzeichnis listet alle Pakete für die App. */
export function updateIndex(root: string): void {
  const packages = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'manifest.json')))
    .map((d) => {
      const m = JSON.parse(readFileSync(join(root, d.name, 'manifest.json'), 'utf8')) as Manifest;
      return { id: m.id, title: m.title, chapters: m.chapters.length };
    });
  writeFileSync(join(root, 'index.json'), JSON.stringify({ packages }, null, 2));
}
