import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Chapter, Exercise, Manifest } from '../schema/package.js';
import { ChapterSchema, ExerciseChoicesFileSchema, ExerciseSchema, GeneratedChapterSchema, ManifestSchema, isInteractiveVisual } from '../schema/package.js';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  stats: {
    hefte: { id: string; format: string; chapters: number; exercises: number; withSolution: number; sourceExerciseCount: number; images: number }[];
    chapters: number;
    exercises: number;
    generated: number;
    /** Kapitel ohne interaktives Visual (sequence/reveal), fehlende generierte Inhalte eingeschlossen */
    missingInteractive: number;
    /** Übungen ohne Multiple-Choice-Fragen (generated/exercises/<heftId>.json) */
    missingChoices: number;
    choiceQuestions: number;
    audioCount: number;
    coreTopics: string[];
    aids: string[];
  };
}

export type Stage = 'ingest' | 'full';

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function zodMsg(e: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return e.issues.slice(0, 5).map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ');
}

export function validatePackage(dir: string, stage: Stage = 'full'): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const result: ValidationResult = { errors, warnings, stats: { hefte: [], chapters: 0, exercises: 0, generated: 0, missingInteractive: 0, missingChoices: 0, choiceQuestions: 0, audioCount: 0, coreTopics: [], aids: [] } };
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    errors.push(`manifest.json fehlt in ${dir}`);
    return result;
  }
  const mParsed = ManifestSchema.safeParse(readJson(manifestPath));
  if (!mParsed.success) {
    errors.push(`manifest.json: ${zodMsg(mParsed.error)}`);
    return result;
  }
  const manifest: Manifest = mParsed.data;
  result.stats.coreTopics = manifest.exam.coreTopics;
  result.stats.aids = manifest.exam.aids;

  const exParsed = ExerciseSchema.array().safeParse(existsSync(join(dir, 'exercises.json')) ? readJson(join(dir, 'exercises.json')) : null);
  if (!exParsed.success) {
    errors.push(`exercises.json: ${zodMsg(exParsed.error)}`);
    return result;
  }
  const exercises: Exercise[] = exParsed.data;
  const exById = new Map(exercises.map((e) => [e.id, e]));
  if (exById.size !== exercises.length) errors.push('exercises.json enthält doppelte IDs');

  const chapters: Chapter[] = [];
  for (const ref of manifest.chapters) {
    const p = join(dir, 'chapters', `${ref.id}.json`);
    if (!existsSync(p)) {
      errors.push(`Kapiteldatei fehlt: ${ref.id}`);
      continue;
    }
    const c = ChapterSchema.safeParse(readJson(p));
    if (!c.success) {
      errors.push(`${ref.id}: ${zodMsg(c.error)}`);
      continue;
    }
    chapters.push(c.data);
    for (const id of c.data.exerciseIds) {
      if (!exById.has(id)) errors.push(`${ref.id}: Aufgabe ${id} fehlt in exercises.json`);
    }
    if (!c.data.blocks.length) errors.push(`${ref.id}: Kapitel ohne Inhalt`);
    const raw = readFileSync(p, 'utf8');
    if (raw.includes('data:image')) errors.push(`${ref.id}: eingebettetes Bild (data:image) statt Datei`);
    for (const m of raw.matchAll(/img\/[0-9a-f]{16}\.[a-z]+/g)) {
      if (!existsSync(join(dir, m[0]))) errors.push(`${ref.id}: Bilddatei ${m[0]} fehlt`);
    }
  }
  result.stats.chapters = chapters.length;
  result.stats.exercises = exercises.length;

  for (const heft of manifest.hefte) {
    const own = exercises.filter((e) => e.heftId === heft.id);
    const withSolution = own.filter((e) => e.solutionHtml).length;
    const assignments = own.filter((e) => e.kind === 'assignment').length;
    result.stats.hefte.push({ id: heft.id, format: heft.sourceFormat, chapters: heft.chapterIds.length, exercises: own.length, withSolution, sourceExerciseCount: heft.sourceExerciseCount, images: heft.imageCount });
    if (!heft.chapterIds.length) errors.push(`${heft.id}: keine Kapitel erkannt`);
    if (heft.sourceFormat === 'html') {
      if (own.length !== heft.sourceExerciseCount) errors.push(`${heft.id}: ${own.length} Aufgaben erfasst, Quelle hat ${heft.sourceExerciseCount} (Abweichung ${own.length - heft.sourceExerciseCount})`);
      const missing = own.filter((e) => e.kind !== 'assignment' && !e.solutionHtml);
      if (missing.length) errors.push(`${heft.id}: ${missing.length} Aufgaben ohne Musterlösung (${missing.slice(0, 3).map((e) => e.label).join(', ')})`);
    } else {
      const linked = heft.sourceExerciseCount - assignments;
      const ratio = linked ? withSolution / linked : 0;
      if (ratio < 0.9) errors.push(`${heft.id} (PDF): nur ${withSolution}/${linked} Aufgaben mit Lösung (< 90 %)`);
      else if (ratio < 1) warnings.push(`${heft.id} (PDF): ${withSolution}/${linked} Aufgaben mit Lösung`);
    }
  }
  if (!manifest.exam.coreTopics.length) warnings.push('Keine Kernthemen in den Vorgaben');

  const genDir = join(dir, 'generated');
  const genFiles = existsSync(genDir) ? new Set(readdirSync(genDir)) : new Set<string>();
  for (const c of chapters) {
    const f = `${c.id}.json`;
    result.stats.missingInteractive++;
    if (!genFiles.has(f)) {
      if (stage === 'full') errors.push(`${c.id}: generierte Inhalte fehlen (generated/${f})`);
      continue;
    }
    const g = GeneratedChapterSchema.safeParse(readJson(join(genDir, f)));
    if (!g.success) {
      errors.push(`generated/${f}: ${zodMsg(g.error)}`);
      continue;
    }
    if (g.data.chapterId !== c.id) errors.push(`generated/${f}: chapterId ${g.data.chapterId} passt nicht`);
    const numbers = new Set([String(c.number), ...c.sections.map((s) => s.number).filter(Boolean)]);
    for (const q of g.data.quiz) {
      if (!numbers.has(q.sectionRef)) errors.push(`generated/${f}: Frage ${q.id} verweist auf unbekannten Abschnitt ${q.sectionRef}`);
    }
    const interactive = g.data.visuals.filter(isInteractiveVisual);
    for (const v of interactive) {
      if (!numbers.has(v.sectionRef)) errors.push(`generated/${f}: Visual „${v.title}“ verweist auf unbekannten Abschnitt ${v.sectionRef}`);
    }
    if (interactive.length) result.stats.missingInteractive--;
    else warnings.push(`${c.id}: kein interaktives Visual (sequence oder reveal)`);
    result.stats.generated++;
  }

  validateChoices(dir, manifest, chapters, exercises, result);

  if (manifest.audio) {
    for (const [slot, rel] of Object.entries(manifest.audio)) {
      const full = join(dir, rel);
      if (!existsSync(full) || !statSync(full).isFile() || statSync(full).size === 0) {
        errors.push(`Audio für ${slot} fehlt oder ist leer (${rel})`);
      } else {
        result.stats.audioCount++;
      }
    }
  }
  return result;
}

/** Formulierungen, die Inhalte voraussetzen, die in der Übung nicht stehen: dann muss `context` sie mitliefern. */
const HEFT_REFERENCE = /laut (Musterl|L)ösung|laut Heft|im Heft|\b(der|die) Lösung\b|Fallbeispiel|Abb\.|Abbildung|Schaubild|\bFall \d|Beispiel \d|Tabelle \d|Aufgabe \d/i;

function validateChoices(dir: string, manifest: Manifest, chapters: Chapter[], exercises: Exercise[], result: ValidationResult): void {
  const { errors, warnings } = result;
  const choiceDir = join(dir, 'generated', 'exercises');
  for (const heft of manifest.hefte) {
    const own = exercises.filter((e) => e.heftId === heft.id);
    const f = `generated/exercises/${heft.id}.json`;
    const path = join(choiceDir, `${heft.id}.json`);
    if (!existsSync(path)) {
      result.stats.missingChoices += own.length;
      if (own.length) warnings.push(`${heft.id}: keine Multiple-Choice-Fragen zu Übungen (${f})`);
      continue;
    }
    const parsed = ExerciseChoicesFileSchema.safeParse(readJson(path));
    if (!parsed.success) {
      errors.push(`${f}: ${zodMsg(parsed.error)}`);
      result.stats.missingChoices += own.length;
      continue;
    }
    if (parsed.data.heftId !== heft.id) errors.push(`${f}: heftId ${parsed.data.heftId} passt nicht`);
    const ownById = new Map(own.map((e) => [e.id, e]));
    const numbers = new Set(chapters.filter((c) => c.heftId === heft.id).flatMap((c) => [String(c.number), ...c.sections.map((s) => s.number).filter(Boolean)]));
    for (const [id, list] of Object.entries(parsed.data.exercises)) {
      const ex = ownById.get(id);
      if (!ex) {
        errors.push(`${f}: unbekannte Übung ${id}`);
        continue;
      }
      list.forEach((c, i) => {
        result.stats.choiceQuestions++;
        if (c.sectionRef && !numbers.has(c.sectionRef)) errors.push(`${f}: ${id}[${i}] verweist auf unbekannten Abschnitt ${c.sectionRef}`);
        if (!ex.solutionHtml && !c.sectionRef) errors.push(`${f}: ${id}[${i}] ohne Musterlösung braucht sectionRef`);
        if (!c.context && HEFT_REFERENCE.test(c.question)) errors.push(`${f}: ${id}[${i}] verweist auf Heftinhalt („${c.question.match(HEFT_REFERENCE)?.[0]}“) ohne context`);
      });
      const parts = list.map((c) => c.part ?? '');
      if (new Set(parts).size !== parts.length) errors.push(`${f}: ${id} hat doppelte Teilaufgaben`);
    }
    const missing = own.filter((e) => !parsed.data.exercises[e.id]);
    result.stats.missingChoices += missing.length;
    if (missing.length) warnings.push(`${heft.id}: ${missing.length} Übungen ohne Multiple-Choice (${missing.slice(0, 3).map((e) => e.label).join(', ')})`);
  }
}

export function formatReport(r: ValidationResult): string {
  const lines = ['Heft    Format  Kapitel  Aufgaben  mit Lösung  Quelle  Bilder'];
  for (const h of r.stats.hefte) {
    lines.push(`${h.id.padEnd(8)}${h.format.padEnd(8)}${String(h.chapters).padStart(7)}${String(h.exercises).padStart(10)}${String(h.withSolution).padStart(12)}${String(h.sourceExerciseCount).padStart(8)}${String(h.images).padStart(8)}`);
  }
  lines.push(
    `Kapitel gesamt: ${r.stats.chapters}, Aufgaben gesamt: ${r.stats.exercises}, generiert: ${r.stats.generated}/${r.stats.chapters}, interaktiv: ${r.stats.chapters - r.stats.missingInteractive}/${r.stats.chapters}, Übungen mit MC: ${r.stats.exercises - r.stats.missingChoices}/${r.stats.exercises} (${r.stats.choiceQuestions} Fragen)${r.stats.audioCount ? `, Audio: ${r.stats.audioCount}` : ''}`,
  );
  lines.push(`Kernthemen: ${r.stats.coreTopics.join(' | ') || '–'}`);
  lines.push(`Hilfsmittel: ${r.stats.aids.join(' | ') || '–'}`);
  for (const w of r.warnings) lines.push(`WARNUNG ${w}`);
  for (const e of r.errors) lines.push(`FEHLER ${e}`);
  lines.push(r.errors.length ? `UNGÜLTIG (${r.errors.length} Fehler)` : 'GÜLTIG');
  return lines.join('\n');
}
