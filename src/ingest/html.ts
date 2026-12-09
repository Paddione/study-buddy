import * as cheerio from 'cheerio';
import type { CheerioAPI, Cheerio } from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type { Block, Chapter, Exercise, Section } from '../schema/package.js';
import type { ImageSink, ParsedHeft } from './types.js';

/**
 * Parser für den HTML-Export der Studienhefte (semantische CSS-Klassen des Verlagswerkzeugs).
 * Kapitel = h1.h1, Abschnitte = h2/h3/h4, Übungen = Elemente mit Link `p.verweis-aufg-lsg`
 * auf eine Lösung `div.lsg`, Einsendeaufgaben = `div.aufgabeha`.
 */

const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'sub', 'sup', 'br', 'code', 'span', 'a', 'small', 'img']);
const KEEP_TAGS = new Set(['p', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'pre', 'caption', 'blockquote', 'h5', 'h6', ...INLINE_TAGS]);
const DECORATIVE_ALTS = new Set(['aufgabe', 'beispiel', 'hinweis', 'merksatz', 'definition', 'lernziel', 'übung']);

export function normalizeSpace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function decodeDataUri(src: string): { data: Buffer; ext: string } | null {
  const m = /^data:image\/([a-z0-9+]+);base64,(.*)$/s.exec(src);
  if (!m) return null;
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1] === 'svg+xml' ? 'svg' : m[1];
  return { data: Buffer.from(m[2], 'base64'), ext };
}

class HeftParser {
  private warnings: string[] = [];
  private exercises = new Map<string, Exercise>();
  private solutions = new Map<string, string>();
  private imageCount = 0;
  private currentChapterId: string | null = null;
  private currentSectionId: string | null = null;

  constructor(private $: CheerioAPI, private heftId: string, private sink: ImageSink) {}

  /* ---------- Bereinigung ---------- */

  private isDecorative(el: Element): boolean {
    const alt = (el.attribs?.alt ?? '').trim().toLowerCase();
    if (DECORATIVE_ALTS.has(alt)) return true;
    return this.$(el).closest('.bild10r, .bild10l').length > 0;
  }

  private saveImage(el: Element): string | null {
    const src = el.attribs?.src ?? '';
    const decoded = decodeDataUri(src);
    if (!decoded) {
      if (src) this.warnings.push(`Bild ohne data-URI übersprungen: ${src.slice(0, 60)}`);
      return null;
    }
    this.imageCount++;
    return this.sink(decoded.data, decoded.ext);
  }

  /** Wandelt Quell-HTML in bereinigtes HTML (Whitelist, keine Attribute außer Bildquelle und Tabellen-Spans). */
  clean(nodes: Cheerio<AnyNode> | AnyNode[]): string {
    const list = Array.isArray(nodes) ? nodes : nodes.toArray();
    return list.map((n) => this.cleanNode(n)).join('');
  }

  private cleanNode(node: AnyNode): string {
    if (node.type === 'text') return escapeHtml((node as unknown as { data: string }).data);
    if (node.type !== 'tag' && node.type !== 'script' && node.type !== 'style') return '';
    const el = node as Element;
    const tag = el.name.toLowerCase();
    const cls = el.attribs?.class ?? '';
    if (tag === 'script' || tag === 'style') return '';
    if (/\b(verweis-aufg-lsg|verweis-lsg-aufg|lsgtitel|bild10r|bild10l|clear)\b/.test(cls)) return '';
    if (tag === 'img') {
      if (this.isDecorative(el)) return '';
      const path = this.saveImage(el);
      return path ? `<img src="${path}" alt="${escapeHtml(el.attribs?.alt ?? '')}">` : '';
    }
    if (tag === 'ul' && /\bliste\b/.test(cls)) return this.cleanList(el);
    const inner = this.clean(el.children);
    if (tag === 'a' || tag === 'span' || tag === 'small') return inner;
    if (tag === 'td' || tag === 'th') {
      const attrs = ['colspan', 'rowspan'].filter((a) => el.attribs?.[a]).map((a) => ` ${a}="${escapeHtml(el.attribs[a])}"`).join('');
      return `<${tag}${attrs}>${inner}</${tag}>`;
    }
    if (KEEP_TAGS.has(tag)) return `<${tag}>${inner}</${tag}>`;
    return inner;
  }

  /** WBH-Listen: li.vortext = Einleitung, li.listeitem mit span.listenr (• oder 1.) und p.listetext. */
  private cleanList(ul: Element): string {
    const $ = this.$;
    let intro = '';
    const items: string[] = [];
    let ordered = false;
    $(ul).children('li').each((_, li) => {
      const $li = $(li);
      if ($li.hasClass('vortext')) {
        intro += `<p>${this.clean($li.children().toArray().flatMap((c) => (c as Element).children ?? []))}</p>`;
        return;
      }
      const nr = normalizeSpace($li.children('.listenr').text());
      if (/^\d+[.)]$|^[a-z][.)]$/.test(nr)) ordered = true;
      const body = $li.children().not('.listenr').toArray();
      const parts = body.map((c) => {
        const tag = (c as Element).name;
        return tag === 'p' ? this.clean((c as Element).children) : this.cleanNode(c);
      });
      items.push(`<li>${parts.filter(Boolean).join('<br>')}</li>`);
    });
    const tag = ordered ? 'ol' : 'ul';
    return `${intro}${items.length ? `<${tag}>${items.join('')}</${tag}>` : ''}`;
  }

  /* ---------- Lösungen und Übungen ---------- */

  collectSolutions(): void {
    const $ = this.$;
    $('div.lsg[id]').each((_, el) => {
      const html = this.clean($(el).children().not('.lsgtitel, .verweis-lsg-aufg'));
      this.solutions.set(el.attribs.id, html);
    });
  }

  sourceExerciseCount(): number {
    return this.$('p.verweis-aufg-lsg a[href^="#"]').length + this.$('div.aufgabeha').length;
  }

  private exerciseFromLinked(container: Element, kind: 'inline' | 'selfcheck'): string | null {
    const $ = this.$;
    const $c = $(container);
    const link = $c.find('p.verweis-aufg-lsg a[href^="#"]').first();
    if (!link.length) {
      this.warnings.push(`Aufgabe ohne Lösungsverweis in ${this.currentChapterId}`);
      return null;
    }
    const solId = link.attr('href')!.slice(1);
    // Varianten: div.aufgabe > div.aufgabeinh > div.aufgabetab[id] oder div.aufgabe[id] > div.aufgabeinh
    const tabEl = $c.find('.aufgabetab').first();
    const tab = kind === 'inline' ? (tabEl.length ? tabEl : $c.find('.aufgabeinh').first()) : $c;
    const qId = tab.attr('id') ?? $c.attr('id') ?? solId;
    let label: string;
    let questionNodes: AnyNode[];
    if (kind === 'inline') {
      label = normalizeSpace(tab.children('.aufgabetitel').text()).replace(/:$/, '');
      questionNodes = tab.children().not('.aufgabetitel, .verweis-aufg-lsg').toArray();
    } else {
      label = `Selbstüberprüfung ${normalizeSpace($c.children('.aufgabenr').text())}`;
      questionNodes = $c.children().not('.aufgabenr, .verweis-aufg-lsg').toArray();
    }
    const id = `${this.heftId}-${qId}`;
    const solution = this.solutions.get(solId);
    if (solution === undefined) this.warnings.push(`Lösung ${solId} für ${label} fehlt`);
    this.exercises.set(id, {
      id,
      heftId: this.heftId,
      chapterId: this.currentChapterId,
      kind,
      label,
      questionHtml: this.clean(questionNodes),
      solutionHtml: solution ?? null,
      points: null,
      contextHtml: null,
      sectionId: this.currentSectionId,
    });
    return id;
  }

  /* ---------- Kapitel ---------- */

  private headingInfo(h: Element): { number: string; text: string } {
    const $h = this.$(h);
    const number = normalizeSpace($h.find('[class$="nr"]').first().text());
    const clone = $h.clone();
    clone.find('[class$="nr"]').remove();
    return { number, text: normalizeSpace(clone.text()) };
  }

  parseChapter(h1: Element): Chapter | null {
    const $ = this.$;
    const { number, text } = this.headingInfo(h1);
    const num = Number.parseInt(number, 10);
    if (!Number.isFinite(num)) return null;
    const id = `${this.heftId}-K${num}`;
    this.currentChapterId = id;
    this.currentSectionId = null;
    const blocks: Block[] = [];
    const sections: Section[] = [];
    const goals: string[] = [];
    const exerciseIds: string[] = [];
    const container = $(h1).parent();
    const walk = (nodes: AnyNode[]): void => {
      for (const node of nodes) {
        if (node.type !== 'tag') continue;
        const el = node as Element;
        if (el === h1) continue;
        const tag = el.name.toLowerCase();
        const $el = $(el);
        const cls = el.attribs?.class ?? '';
        if (/^h[2-4]$/.test(tag)) {
          if (/bsptitel/.test(cls)) continue;
          const info = this.headingInfo(el);
          const level = Number(tag[1]);
          const sectionId = el.attribs.id ?? `${id}-S${sections.length + 1}`;
          sections.push({ id: sectionId, number: info.number, title: info.text, level });
          this.currentSectionId = sectionId;
          blocks.push({ type: 'heading', level, number: info.number, text: info.text, sectionId });
          continue;
        }
        if (tag === 'section' && $el.hasClass('bsp')) {
          const title = normalizeSpace($el.find('.bsptitel').text()).replace(/:$/, '');
          blocks.push({ type: 'box', kind: 'example', title: title || 'Beispiel', html: this.clean($el.find('.bspinh').first().children()) });
          continue;
        }
        if (tag === 'section' || tag === 'main' || tag === 'article') {
          walk(el.children);
          continue;
        }
        if (/\blernziel\b/.test(cls)) {
          $el.find('li.listeitem').each((_, li) => {
            goals.push(normalizeSpace($(li).find('.listetext').text()));
          });
          blocks.push({ type: 'html', kind: 'goals', html: this.clean(el.children) });
          continue;
        }
        if (/\baufgabe\b/.test(cls) && $el.find('p.verweis-aufg-lsg').length) {
          const ex = this.exerciseFromLinked(el, 'inline');
          if (ex) {
            exerciseIds.push(ex);
            blocks.push({ type: 'exercise', exerciseId: ex });
          }
          continue;
        }
        if (/\baufgabetxt\b/.test(cls)) {
          const ex = this.exerciseFromLinked(el, 'selfcheck');
          if (ex) {
            exerciseIds.push(ex);
            blocks.push({ type: 'exercise', exerciseId: ex });
          }
          continue;
        }
        if ($el.is('div.figure') || tag === 'figure') {
          const img = $el.find('img').toArray().find((i) => !this.isDecorative(i));
          const src = img ? this.saveImage(img) : null;
          const cap = $el.find('figcaption').first();
          const label = normalizeSpace(cap.find('.bildnr').text()).replace(/:$/, '');
          const capClone = cap.clone();
          capClone.find('.bildnr').remove();
          if (src) blocks.push({ type: 'figure', src, caption: normalizeSpace(capClone.text()), label });
          else if ($el.find('table').length) blocks.push({ type: 'html', kind: 'table', html: this.clean(el.children) });
          continue;
        }
        if (/\b(hinweis|merksatz)\b/.test(cls)) {
          const kind = /merksatz/.test(cls) ? 'definition' : 'note';
          const titleEl = $el.find('.merksatztitel, .pseudotitel, .hinweistitel').first();
          const title = normalizeSpace(titleEl.text()) || (kind === 'definition' ? 'Merksatz' : 'Hinweis');
          titleEl.remove();
          blocks.push({ type: 'box', kind, title, html: this.clean(el.children) });
          continue;
        }
        if (/\bprimaertext\b/.test(cls)) {
          blocks.push({ type: 'html', kind: 'quote', html: this.clean(el.children) });
          continue;
        }
        if (tag === 'table' || $el.is('div.tabelle')) {
          blocks.push({ type: 'html', kind: 'table', html: this.clean(tag === 'table' ? [el] : el.children) });
          continue;
        }
        if (tag === 'pre' || /\bcode\b/.test(cls)) {
          blocks.push({ type: 'html', kind: 'code', html: `<pre>${escapeHtml($el.text())}</pre>` });
          continue;
        }
        if (tag === 'ul' || tag === 'ol') {
          blocks.push({ type: 'html', kind: 'list', html: this.clean([el]) });
          continue;
        }
        if (tag === 'p') {
          const html = this.clean(el.children).trim();
          if (html) blocks.push({ type: 'html', kind: this.currentSectionTitleIs(sections, 'Zusammenfassung') ? 'summary' : 'text', html: `<p>${html}</p>` });
          continue;
        }
        if (tag === 'div') {
          walk(el.children);
          continue;
        }
      }
    };
    walk(container.children().toArray());
    const words = blocks
      .map((b) => ('html' in b ? cheerio.load(b.html).text() : b.type === 'heading' ? b.text : b.type === 'figure' ? b.caption : ''))
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    return { id, heftId: this.heftId, number: num, title: text, wordCount: words, goals, sections, blocks, exerciseIds };
  }

  private currentSectionTitleIs(sections: Section[], title: string): boolean {
    return sections.length > 0 && sections[sections.length - 1].title === title;
  }

  parseAssignments(): void {
    const $ = this.$;
    const items = $('div.aufgabeha').toArray();
    if (!items.length) return;
    const section = $(items[0]).parent();
    const heading = normalizeSpace(section.children('h2').first().text()).replace(/^[A-Z]\.\s*/, '');
    const contextNodes: AnyNode[] = [];
    for (const child of section.children().toArray()) {
      if ((child as Element).attribs?.class?.includes('aufgabeha')) break;
      if (/^h[1-6]$/.test((child as Element).name) || /eacode/.test((child as Element).attribs?.class ?? '')) continue;
      contextNodes.push(child);
    }
    const contextHtml = this.clean(contextNodes).trim() || null;
    this.currentChapterId = null;
    items.forEach((el, i) => {
      const $el = $(el);
      const nr = normalizeSpace($el.children('.aufgabehanr').text()).replace(/\.$/, '') || String(i + 1);
      const pointsText = normalizeSpace($el.children('.punktzahl').text());
      const points = pointsText ? Number.parseFloat(pointsText.replace(',', '.')) : null;
      const id = `${this.heftId}-EA${nr}`;
      this.exercises.set(id, {
        id,
        heftId: this.heftId,
        chapterId: null,
        kind: 'assignment',
        label: `${heading || 'Einsendeaufgabe'} ${nr}`,
        questionHtml: this.clean($el.children().not('.aufgabehanr, .punktzahl')),
        solutionHtml: null,
        points: Number.isFinite(points) ? points : null,
        contextHtml,
        sectionId: null,
      });
    });
  }

  result(): { exercises: Exercise[]; warnings: string[]; imageCount: number } {
    return { exercises: [...this.exercises.values()], warnings: this.warnings, imageCount: this.imageCount };
  }
}

export function parseHeftHtml(html: string, sourceFile: string, sink: ImageSink): ParsedHeft {
  const $ = cheerio.load(html);
  const title = normalizeSpace($('title').text());
  const m = /^([A-Z]{2,}\d+[A-Z]?)\s*[-–]\s*(.+)$/.exec(title);
  const heftId = m ? m[1] : sourceFile.replace(/[_.].*$/, '').toUpperCase();
  const heftTitle = m ? m[2] : title;
  const parser = new HeftParser($, heftId, sink);
  parser.collectSolutions();
  const chapters: Chapter[] = [];
  $('h1.h1').each((_, h1) => {
    const ch = parser.parseChapter(h1);
    if (ch) chapters.push(ch);
  });
  parser.parseAssignments();
  const { exercises, warnings, imageCount } = parser.result();
  return {
    heft: {
      id: heftId,
      title: heftTitle,
      sourceFile,
      sourceFormat: 'html',
      chapterIds: chapters.map((c) => c.id),
      sourceExerciseCount: parser.sourceExerciseCount(),
      imageCount,
    },
    chapters,
    exercises,
    warnings,
  };
}
