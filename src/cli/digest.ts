// Gibt ein Kapitel als Klartext aus (Abschnittsnummern, Text, Abbildungen, Aufgaben mit Lösung).
// Grundlage für die Generierung von Erklärung, Merkkarten und Quiz nach Skill study-package.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as cheerio from 'cheerio';
import type { Chapter, Exercise } from '../schema/package.js';
import { dataRoot } from '../ingest/build.js';
import { parseArgs } from './args.js';

const args = parseArgs(process.argv.slice(2));
if (typeof args.package !== 'string' || typeof args.chapter !== 'string') {
  console.error('Aufruf: npm run digest -- --package <id> --chapter <kapitel-id> [--data <wurzel>] [--max-words <n>]');
  process.exit(2);
}
const dir = join(resolve(typeof args.data === 'string' ? args.data : dataRoot()), args.package);
const chapter = JSON.parse(readFileSync(join(dir, 'chapters', `${args.chapter}.json`), 'utf8')) as Chapter;
const exercises = new Map((JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf8')) as Exercise[]).map((e) => [e.id, e]));
const max = typeof args['max-words'] === 'string' ? Number(args['max-words']) : Infinity;

const text = (html: string) => {
  const $ = cheerio.load(html);
  $('li').each((_, li) => {
    $(li).prepend('- ');
    $(li).append('\n');
  });
  $('p, tr').each((_, p) => {
    $(p).append('\n');
  });
  $('td, th').each((_, c) => {
    $(c).append(' | ');
  });
  return $.root().text().replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
};
const cut = (s: string) => {
  const words = s.split(/\s+/);
  return words.length > max ? `${words.slice(0, max).join(' ')} …` : s;
};

const out: string[] = [`# ${chapter.heftId} Kapitel ${chapter.number}: ${chapter.title} (${chapter.wordCount} Wörter)`];
if (chapter.goals.length) out.push(`Lernziele: ${chapter.goals.join(' / ')}`);
for (const b of chapter.blocks) {
  if (b.type === 'heading') out.push(`\n${'#'.repeat(b.level)} ${b.number} ${b.text}`);
  else if (b.type === 'html' && b.kind !== 'goals') out.push(b.kind === 'text' ? cut(text(b.html)) : text(b.html));
  else if (b.type === 'figure') out.push(`[${b.label}: ${b.caption}]`);
  else if (b.type === 'box') out.push(`[${b.title}] ${cut(text(b.html))}`);
  else if (b.type === 'exercise') {
    const e = exercises.get(b.exerciseId);
    if (e) out.push(`[${e.label}] ${text(e.questionHtml)}\n  Lösung: ${e.solutionHtml ? text(e.solutionHtml) : '–'}`);
  }
}
console.log(out.join('\n'));
