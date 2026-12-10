import type { Block, Chapter, Exercise, Section } from '../schema/package.js';
import type { ParsedHeft } from './types.js';

/**
 * Rückfall-Parser für Studienhefte nur als PDF. Arbeitet auf Textzeilen (pdfjs-dist):
 * Struktur kommt aus dem Inhaltsverzeichnis, Übungen aus „Übung X.Y:“, Selbstüberprüfung
 * aus nummerierten Punkten nach „Aufgaben zur Selbstüberprüfung“, Lösungen aus den
 * Anhängen „Lösungen der Übungen im Text“ / „… der Aufgaben zur Selbstüberprüfung“.
 * Bilder werden nicht extrahiert; Abbildungsunterschriften bleiben als Text erhalten.
 */

export interface PdfLine {
  text: string;
  page: number;
  /** größerer vertikaler Abstand zur Vorzeile auf derselben Seite (Absatzgrenze) */
  gap: boolean;
  /** Position der Zeile innerhalb der Seite (0-basiert) */
  pos: number;
}

interface TocEntry {
  number: string;
  title: string;
  page: number;
}

export async function extractPdfLines(data: Uint8Array): Promise<PdfLine[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data, verbosity: 0, useSystemFonts: false }).promise;
  const out: PdfLine[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const raw: { text: string; y: number }[] = [];
    let text = '';
    let y: number | null = null;
    const flush = () => {
      if (text.trim() && y !== null) raw.push({ text: text.replace(/\s+/g, ' ').trim(), y });
      text = '';
    };
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const iy = item.transform[5];
      if (y !== null && Math.abs(iy - y) > 2) flush();
      if (!text) y = iy;
      text += item.str;
      if (item.hasEOL) {
        flush();
        y = null;
      }
    }
    flush();
    const diffs = raw.slice(1).map((l, i) => raw[i].y - l.y).filter((d) => d > 0).sort((a, b) => a - b);
    const leading = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 12;
    raw.forEach((l, i) => {
      const d = i > 0 ? raw[i - 1].y - l.y : 0;
      out.push({ text: l.text, page: p, gap: i > 0 && (d > leading * 1.45 || d < 0), pos: i });
    });
  }
  await doc.cleanup?.();
  return out;
}

const WATERMARK = /^©\s/;
const PAGE_HEADER = /^(\d+\s+[A-Z]{2,}\d+[A-Z]?|[A-Z]{2,}\d+[A-Z]?\s+\d+)$/;
const TOC_LINE = /^((?:\d+(?:\.\d+)*)|[A-Z]\.)\s+(.+?)\s*\.{3,}\s*(\d+)$/;
const TOC_PLAIN = /^(.+?)\s*\.{3,}\s*(\d+)$/;
const BULLET = /^(•|–|-|\d+\.|\d+\.\d+|[a-z]\))\s+/;

function joinLines(lines: string[]): string {
  let out = '';
  for (const line of lines) {
    if (!out) out = line;
    else if (/[A-Za-zäöüß]-$/.test(out) && /^[a-zäöüß]/.test(line)) out = out.slice(0, -1) + line;
    else out += ` ${line}`;
  }
  return out;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Absätze aus Zeilen: Grenze bei Abstandssprung oder Aufzählungsbeginn. */
function paragraphs(lines: PdfLine[]): string[][] {
  const out: string[][] = [];
  for (const l of lines) {
    if (!out.length || l.gap || BULLET.test(l.text)) out.push([l.text]);
    else out[out.length - 1].push(l.text);
  }
  return out;
}

function paragraphsToHtml(paras: string[][]): string {
  const html: string[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length) html.push(`<ul>${list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`);
    list = [];
  };
  for (const p of paras) {
    const text = joinLines(p);
    if (/^•\s+/.test(text)) list.push(text.replace(/^•\s+/, ''));
    else {
      flushList();
      html.push(`<p>${esc(text)}</p>`);
    }
  }
  flushList();
  return html.join('');
}

export function parseHeftPdfLines(all: PdfLine[], sourceFile: string): ParsedHeft {
  const warnings: string[] = [];
  const heftId = (/^([A-Z]{2,}\d+[A-Z]?)/.exec(sourceFile.toUpperCase())?.[1] ?? sourceFile).toUpperCase();

  // Titel: Zeilen nach der Heft-ID auf der ersten Seite, die sie allein enthält.
  const idLine = all.findIndex((l) => l.text === heftId);
  const titleLines: string[] = [];
  for (let i = idLine + 1; idLine >= 0 && i < all.length && all[i].page === all[idLine].page; i++) {
    if (/^\d{4}[A-Z]\d{2}$/.test(all[i].text)) break;
    titleLines.push(all[i].text);
  }
  const heftTitle = titleLines.join(' ') || heftId;

  // Inhaltsverzeichnis (kann sich über mehrere aufeinanderfolgende Seiten erstrecken)
  const tocPages = new Set(all.filter((l) => l.text === 'Inhaltsverzeichnis').map((l) => l.page));
  if (tocPages.size) {
    const byPage = new Map<number, PdfLine[]>();
    for (const l of all) {
      const list = byPage.get(l.page) ?? [];
      list.push(l);
      byPage.set(l.page, list);
    }
    for (let p = Math.max(...tocPages) + 1; ; p++) {
      const pageLines = byPage.get(p);
      if (!pageLines) break;
      const dotted = pageLines.filter((l) => /\.{3,}\s*\d+$/.test(l.text)).length;
      if (dotted < 2) break;
      tocPages.add(p);
    }
  }
  const toc: TocEntry[] = [];
  const tocPlain: TocEntry[] = [];
  const tocLines = all.filter((l) => tocPages.has(l.page));
  for (let i = 0; i < tocLines.length; i++) {
    const l = tocLines[i];
    const m = TOC_LINE.exec(l.text);
    if (m) {
      toc.push({ number: m[1], title: m[2], page: Number(m[3]) });
      continue;
    }
    const p = TOC_PLAIN.exec(l.text);
    if (p) {
      tocPlain.push({ number: '', title: p[1], page: Number(p[2]) });
      continue;
    }
    // Umbrochene TOC-Einträge (Nummer + Titelbeginn auf Zeile i, Fortsetzung + Punktlinie + Seite auf Folgezelle)
    if (/^((?:\d+(?:\.\d+)*)|[A-Z]\.)\s+\S/.test(l.text) && !/^\d{4}\s+[A-Z]\d{2}$/.test(l.text)) {
      const parts = [l.text];
      for (let j = i + 1; j < Math.min(tocLines.length, i + 4); j++) {
        parts.push(tocLines[j].text);
        const joined = joinLines(parts);
        const jm = TOC_LINE.exec(joined);
        if (jm) {
          toc.push({ number: jm[1], title: jm[2], page: Number(jm[3]) });
          i = j;
          break;
        }
        if (TOC_LINE.test(tocLines[j].text) || TOC_PLAIN.test(tocLines[j].text)) break;
      }
    }
  }
  const chaptersToc = toc.filter((e) => /^\d+$/.test(e.number));
  const appendixToc = toc.filter((e) => /^[A-Z]\.$/.test(e.number));
  if (!chaptersToc.length) warnings.push('Kein Inhaltsverzeichnis mit Kapiteln gefunden');

  // Seitenkopf, Wasserzeichen, Lauftitel entfernen
  const runningHeads = new Set<string>();
  for (const c of chaptersToc) {
    runningHeads.add(`${c.number} ${c.title}`);
    runningHeads.add(`${c.title} ${c.number}`);
  }
  for (const a of appendixToc) runningHeads.add(a.number.replace('.', ''));
  const body: PdfLine[] = [];
  const seenHeads = new Set<string>();
  for (const l of all) {
    if (tocPages.has(l.page) || WATERMARK.test(l.text) || PAGE_HEADER.test(l.text)) continue;
    if (l.pos <= 2 && /^(\d{1,2}|[A-Z])$/.test(l.text)) continue;
    if (l.pos <= 3 && runningHeads.has(l.text)) {
      // erste Fundstelle einer Kapitelüberschrift ist der echte Kapitelanfang
      if (seenHeads.has(l.text) || /^[A-Z]$/.test(l.text) || /\s\d+$/.test(l.text)) continue;
      seenHeads.add(l.text);
    }
    body.push(l);
  }

  // Kapitelgrenzen
  const starts: number[] = [];
  const startSpans: number[] = [];
  let from = 0;
  for (const c of chaptersToc) {
    const want = `${c.number} ${c.title}`;
    // Überschrift kann über zwei oder drei Zeilen umbrechen
    let idx = -1;
    let span = 1;
    for (let i = from; i < body.length; i++) {
      if (body[i].text === want) {
        idx = i;
        span = 1;
        break;
      }
      if (want.startsWith(body[i].text.replace(/-$/, ''))) {
        if (i + 1 < body.length && joinLines([body[i].text, body[i + 1].text]) === want) {
          idx = i;
          span = 2;
          break;
        }
        if (i + 2 < body.length && joinLines([body[i].text, body[i + 1].text, body[i + 2].text]) === want) {
          idx = i;
          span = 3;
          break;
        }
      }
    }
    if (idx < 0) warnings.push(`Kapitelanfang ${c.number} nicht gefunden`);
    starts.push(idx);
    startSpans.push(span);
    if (idx >= 0) from = idx + span;
  }
  const endOfChapters = (() => {
    const idx = body.findIndex((l, i) => i > from && (l.text === 'Schlussbetrachtung' || /^A\.\s+L(ö|oe)sungen/.test(l.text)));
    return idx < 0 ? body.length : idx;
  })();

  // Lösungen aus den Anhängen (Anhangsbuchstabe variabel, z. B. A. für Selbstüberprüfung ohne Text-Übungen)
  const solutionsInline = new Map<string, string>();
  const solutionsSelf = new Map<string, string>();
  const appendixStart = (re: RegExp) => body.findIndex((l, i) => i >= endOfChapters && re.test(l.text));
  const aIdx = appendixStart(/^[A-Z]\.\s+L(ö|oe)sungen der Übungen/);
  const bIdx = appendixStart(/^[A-Z]\.\s+L(ö|oe)sungen der Aufgaben/);
  const laterAppendix = appendixToc.filter((a) => !/^L(ö|oe)sungen/.test(a.title)).map((a) => `${a.number} ${a.title}`);
  const cIdx = body.findIndex((l, i) => i > Math.max(aIdx, bIdx) && laterAppendix.includes(l.text));
  const collect = (start: number, end: number, target: Map<string, string>) => {
    if (start < 0) return;
    let current: string | null = null;
    let buf: PdfLine[] = [];
    const flush = () => {
      if (current) target.set(current, paragraphsToHtml(paragraphs(buf)));
      buf = [];
    };
    for (let i = start + 1; i < end; i++) {
      const m = /^(\d+\.\d+)\s+(.*)$/.exec(body[i].text);
      if (m && (!current || compareNum(m[1], current) > 0)) {
        flush();
        current = m[1];
        buf = [{ ...body[i], text: m[2], gap: true }];
      } else if (current) buf.push(body[i]);
    }
    flush();
  };
  collect(aIdx, bIdx > aIdx ? bIdx : cIdx > 0 ? cIdx : body.length, solutionsInline);
  collect(bIdx, cIdx > bIdx ? cIdx : body.length, solutionsSelf);

  const exercises: Exercise[] = [];
  const chapters: Chapter[] = [];
  chaptersToc.forEach((c, ci) => {
    const s = starts[ci];
    if (s < 0) return;
    const nextStart = starts.slice(ci + 1).find((x) => x >= 0);
    const end = nextStart ?? endOfChapters;
    const lines = body.slice(s + startSpans[ci], end);
    const chapterId = `${heftId}-K${c.number}`;
    const sectionToc = toc.filter((e) => e.number.startsWith(`${c.number}.`));
    const sections: Section[] = [];
    const blocks: Block[] = [];
    const goals: string[] = [];
    const exerciseIds: string[] = [];
    let buf: PdfLine[] = [];
    let sectionId: string | null = null;
    let inSelfCheck = false;
    let inGoals = false;

    const pushExercise = (kind: 'inline' | 'selfcheck', num: string, text: string) => {
      const id = `${heftId}-${kind === 'inline' ? 'U' : 'S'}${num}`;
      if (exercises.some((e) => e.id === id)) {
        warnings.push(`${kind === 'inline' ? 'Übung' : 'Selbstüberprüfung'} ${num} doppelt erkannt, zweite Fundstelle verworfen`);
        return;
      }
      const sol = (kind === 'inline' ? solutionsInline : solutionsSelf).get(num) ?? null;
      if (!sol) warnings.push(`Keine Lösung für ${kind === 'inline' ? 'Übung' : 'Selbstüberprüfung'} ${num}`);
      exercises.push({ id, heftId, chapterId, kind, label: kind === 'inline' ? `Übung ${num}` : `Selbstüberprüfung ${num}`, questionHtml: `<p>${esc(text)}</p>`, solutionHtml: sol, points: null, contextHtml: null, sectionId });
      exerciseIds.push(id);
      blocks.push({ type: 'exercise', exerciseId: id });
    };

    const flush = () => {
      if (!buf.length) return;
      const paras = paragraphs(buf);
      buf = [];
      let pending: string[][] = [];
      const flushPending = () => {
        if (pending.length) blocks.push({ type: 'html', kind: 'text', html: paragraphsToHtml(pending) });
        pending = [];
      };
      for (let i = 0; i < paras.length; i++) {
        const text = joinLines(paras[i]);
        if (inGoals) {
          if (/^•\s/.test(text)) {
            goals.push(text.replace(/^•\s+/, ''));
            continue;
          }
          inGoals = false;
        }
        if (/^Nach Durcharbeiten dieses Kapitels/.test(text)) {
          inGoals = true;
          continue;
        }
        const ue = /^Übung\s+(\d+\.\d+):?\s*(.*)$/.exec(text);
        if (ue) {
          flushPending();
          let q = ue[2];
          if (!q && i + 1 < paras.length) q = joinLines(paras[++i]);
          pushExercise('inline', ue[1], q);
          continue;
        }
        const scm = inSelfCheck ? /^(\d+\.\d+)\s+(.*)$/.exec(text) : null;
        const sc = scm && scm[1].startsWith(`${c.number}.`) ? scm : null;
        if (sc) {
          flushPending();
          pushExercise('selfcheck', sc[1], sc[2]);
          continue;
        }
        if (inSelfCheck && exercises.length && exercises[exercises.length - 1].chapterId === chapterId) {
          const last = exercises[exercises.length - 1];
          last.questionHtml += `<p>${esc(text)}</p>`;
          continue;
        }
        const fig = /^(Abb\.|Tab\.)\s+\d+\.\d+:/.test(text);
        if (fig) {
          flushPending();
          blocks.push({ type: 'html', kind: 'text', html: `<p><em>${esc(text)}</em></p>` });
          continue;
        }
        pending.push(paras[i]);
      }
      flushPending();
    };

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const sec = sectionToc.find((e) => l.text === `${e.number} ${e.title}` || (l.text.startsWith(`${e.number} `) && `${e.title}`.startsWith(l.text.slice(e.number.length + 1)) && i + 1 < lines.length && `${l.text.slice(e.number.length + 1)} ${lines[i + 1].text}`.replace(/- /, '') .startsWith(e.title.slice(0, 20))));
      const plain = l.text === 'Zusammenfassung' || l.text === 'Aufgaben zur Selbstüberprüfung';
      if (sec || plain) {
        flush();
        const number = sec?.number ?? '';
        const title = sec?.title ?? l.text;
        const level = number ? Math.min(4, number.split('.').length) : 2;
        sectionId = `${chapterId}-${number || title.replace(/\W+/g, '-')}`;
        sections.push({ id: sectionId, number, title, level });
        blocks.push({ type: 'heading', level, number, text: title, sectionId });
        inSelfCheck = l.text === 'Aufgaben zur Selbstüberprüfung';
        if (sec && l.text !== `${sec.number} ${sec.title}`) i++; // umbrochene Überschrift
        continue;
      }
      buf.push(l);
    }
    flush();
    const wordCount = blocks.reduce((n, b) => n + ('html' in b ? b.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length : 0), 0);
    chapters.push({ id: chapterId, heftId, number: Number(c.number), title: c.title, wordCount, goals, sections, blocks, exerciseIds });
  });

  // Einsendeaufgaben
  const eaIdx = body.findIndex((l, i) => i >= endOfChapters && /^[A-Z]\.\s+Einsendeaufgabe/.test(l.text));
  if (eaIdx >= 0) {
    const heading = body[eaIdx].text.replace(/^[A-Z]\.\s+/, '');
    const ctxStart = body.findIndex((l, i) => i > eaIdx && l.text === 'Ausgangssituation');
    const items: { nr: string; lines: PdfLine[]; points: number | null }[] = [];
    const ctx: PdfLine[] = [];
    for (let i = (ctxStart >= 0 ? ctxStart : eaIdx) + 1; i < body.length; i++) {
      const l = body[i];
      const m = /^(\d+)\.\s+(.*)$/.exec(l.text);
      const pts = /^(\d+(?:,\d+)?)\s*Pkt\.?$/.exec(l.text);
      if (pts && items.length) items[items.length - 1].points = Number(pts[1].replace(',', '.'));
      else if (m && (!items.length || Number(m[1]) === Number(items[items.length - 1].nr) + 1)) items.push({ nr: m[1], lines: [{ ...l, text: m[2] }], points: null });
      else if (items.length) items[items.length - 1].lines.push(l);
      else ctx.push(l);
    }
    const contextHtml = ctx.length ? paragraphsToHtml(paragraphs(ctx)) : null;
    for (const it of items) {
      exercises.push({ id: `${heftId}-EA${it.nr}`, heftId, chapterId: null, kind: 'assignment', label: `${heading} ${it.nr}`, questionHtml: paragraphsToHtml(paragraphs(it.lines)), solutionHtml: null, points: it.points, contextHtml, sectionId: null });
    }
  }

  const assignments = exercises.filter((e) => e.kind === 'assignment').length;
  return {
    heft: {
      id: heftId,
      title: heftTitle,
      sourceFile,
      sourceFormat: 'pdf',
      chapterIds: chapters.map((c) => c.id),
      sourceExerciseCount: solutionsInline.size + solutionsSelf.size + assignments,
      imageCount: 0,
    },
    chapters,
    exercises,
    warnings,
  };
}

function compareNum(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export async function parseHeftPdf(data: Uint8Array, sourceFile: string): Promise<ParsedHeft> {
  return parseHeftPdfLines(await extractPdfLines(data), sourceFile);
}
