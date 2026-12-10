import type { Block, Chapter, Exercise, GeneratedChapter, TtsScope } from '../schema/package.js';

/** Ab dieser Klartext-Länge (Zeichen) gilt ein Abschnitt als längerer Prosatext mit Vorlese-Button. */
export const MIN_TTS_CHARS = 200;

export const ALL_TTS_SCOPES: readonly TtsScope[] = ['explanation', 'studytext', 'exercises'] as const;

export interface TtsSlot {
  /** Eindeutiger Schlüssel im Manifest (`audio`-Map), z. B. `text:BWI01-K2:BWI01-K2-S1`. */
  key: string;
  /** Relativer Dateipfad im Lernpaket (`audio/<safe>.ogg`). */
  file: string;
  scope: TtsScope;
  chapterId?: string;
  sectionNumber?: string;
  label: string;
  text: string;
}

export interface StudytextSection {
  id: string;
  number: string;
  heading: Extract<Block, { type: 'heading' }> | null;
  blocks: Block[];
  spokenText: string;
}

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&ndash;': '–',
  '&mdash;': '—',
  '&bdquo;': '„',
  '&ldquo;': '“',
  '&sbquo;': '‚',
  '&lsquo;': '‘',
  '&rsquo;': '’',
  '&sect;': '§',
  '&hellip;': '…',
};

/** Entfernt HTML-Tags, Glossarpfeile und Steuerzeichen für flüssiges Vorlesen. */
export function htmlToSpeechText(html: string): string {
  const withBreaks = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '.\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|bdquo|ldquo|sbquo|lsquo|rsquo|sect|hellip);/gi, (m) => ENTITIES[m.toLowerCase()] ?? ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[↱↰]/g, '');
  return normalizeSpeechText(withBreaks);
}

/** Bereinigt RichText-Markdown (`**fett**`, `` `code` ``, Listen) für flüssiges Vorlesen. */
export function markdownToSpeechText(md: string): string {
  const cleaned = md
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*(?:-\s+|\d+\.\s+)/gm, '')
    .replace(/[↱↰]/g, '')
    .replace(/\n{2,}/g, '.\n');
  return normalizeSpeechText(cleaned);
}

export function normalizeSpeechText(raw: string): string {
  return raw
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\.\s*\./g, '.')
    .replace(/([.!?:;])\.\s*/g, '$1 ')
    .replace(/\n+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isLongProse(text: string, minChars = MIN_TTS_CHARS): boolean {
  return text.trim().length >= minChars;
}

export function slotToAudioFile(key: string, ext: 'ogg' | 'mp3' | 'wav' = 'ogg'): string {
  const safe = key.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `audio/${safe}.${ext}`;
}

export const explanationSummaryKey = (chapterId: string) => `exp:${chapterId}:summary`;
export const explanationSectionKey = (chapterId: string, index: number) => `exp:${chapterId}:s${index}`;
export const studytextSectionKey = (chapterId: string, sectionId: string) => `text:${chapterId}:${sectionId}`;
export const exerciseContextKey = (exerciseId: string) => `ex:${exerciseId}:context`;
export const exerciseQuestionKey = (exerciseId: string) => `ex:${exerciseId}:question`;
export const exerciseSolutionKey = (exerciseId: string) => `ex:${exerciseId}:solution`;
export const helpSectionKey = (sectionId: string) => `help:${sectionId}`;

const PROSE_HTML_KINDS = new Set(['text', 'list', 'quote', 'summary']);

/** Gruppiert Studientext-Blöcke nach Überschriften und berechnet den vorlesbaren Prosatext je Abschnitt. */
export function groupStudytextSections(blocks: Block[]): StudytextSection[] {
  const sections: StudytextSection[] = [];
  let current: { id: string; number: string; heading: Extract<Block, { type: 'heading' }> | null; blocks: Block[] } | null = null;

  for (const b of blocks) {
    if (b.type === 'heading') {
      if (current) sections.push(finalizeSection(current));
      current = { id: b.sectionId, number: b.number, heading: b, blocks: [] };
    } else {
      if (!current) current = { id: 'intro', number: '', heading: null, blocks: [] };
      current.blocks.push(b);
    }
  }
  if (current) sections.push(finalizeSection(current));
  return sections;
}

function finalizeSection(sec: { id: string; number: string; heading: Extract<Block, { type: 'heading' }> | null; blocks: Block[] }): StudytextSection {
  const parts: string[] = [];
  if (sec.heading) {
    const h = normalizeSpeechText(sec.heading.text.replace(/[↱↰]/g, ''));
    if (h) parts.push(h.endsWith('.') || h.endsWith('?') || h.endsWith('!') ? h : `${h}.`);
  }
  for (const b of sec.blocks) {
    if (b.type === 'html' && PROSE_HTML_KINDS.has(b.kind)) {
      const t = htmlToSpeechText(b.html);
      if (t) parts.push(t);
    } else if (b.type === 'box') {
      const title = normalizeSpeechText(b.title);
      const body = htmlToSpeechText(b.html);
      if (title && body) parts.push(`${title}: ${body}`);
      else if (body) parts.push(body);
    }
  }
  return { ...sec, spokenText: normalizeSpeechText(parts.join(' ')) };
}

/** Parst das CLI-Flag `--tts` (`none`, `all`, `both` oder kommaseparierte Scopes). */
export function parseTtsScopes(raw: string): TtsScope[] {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'none' || trimmed === 'off' || trimmed === 'false') return [];
  if (trimmed === 'all') return [...ALL_TTS_SCOPES];
  if (trimmed === 'both') return ['explanation', 'studytext'];
  const out = new Set<TtsScope>();
  for (const part of trimmed.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (part === 'explanation' || part === 'erklaerung') out.add('explanation');
    else if (part === 'studytext' || part === 'studientext' || part === 'text') out.add('studytext');
    else if (part === 'exercises' || part === 'uebungen') out.add('exercises');
    else if (part === 'both') {
      out.add('explanation');
      out.add('studytext');
    } else if (part === 'all') {
      for (const s of ALL_TTS_SCOPES) out.add(s);
    } else {
      throw new Error(`Unbekannter TTS-Bereich „${part}“. Erlaubt: none, explanation, studytext, exercises, both, all`);
    }
  }
  return [...out];
}

/** Sammelt alle vorlesbaren Prosatext-Slots eines Pakets nach gewählten Bereichen und Filtern. */
export function collectTtsSlots(input: {
  chapters: Chapter[];
  generated: Record<string, GeneratedChapter | undefined>;
  exercises: Exercise[];
  scopes: TtsScope[];
  chapterIds?: string[];
  sectionNumbers?: string[];
  minChars?: number;
}): TtsSlot[] {
  const minChars = input.minChars ?? MIN_TTS_CHARS;
  const scopeSet = new Set(input.scopes);
  const chapterFilter = input.chapterIds?.length ? new Set(input.chapterIds) : null;
  const sectionFilter = input.sectionNumbers?.length ? new Set(input.sectionNumbers) : null;
  const slots: TtsSlot[] = [];

  for (const ch of input.chapters) {
    if (chapterFilter && !chapterFilter.has(ch.id)) continue;

    if (scopeSet.has('explanation') && !sectionFilter) {
      const gen = input.generated[ch.id];
      if (gen) {
        const sum = markdownToSpeechText(gen.summary);
        if (isLongProse(sum, minChars)) {
          const key = explanationSummaryKey(ch.id);
          slots.push({ key, file: slotToAudioFile(key), scope: 'explanation', chapterId: ch.id, label: `${ch.id} Erklärung: Zusammenfassung`, text: sum });
        }
        gen.explanation.forEach((sec, idx) => {
          const heading = normalizeSpeechText(sec.heading);
          const body = markdownToSpeechText(sec.body);
          const spoken = heading ? `${heading}. ${body}` : body;
          if (isLongProse(spoken, minChars)) {
            const key = explanationSectionKey(ch.id, idx);
            slots.push({ key, file: slotToAudioFile(key), scope: 'explanation', chapterId: ch.id, label: `${ch.id} Erklärung: ${sec.heading}`, text: spoken });
          }
        });
      }
    }

    if (scopeSet.has('studytext')) {
      for (const sec of groupStudytextSections(ch.blocks)) {
        if (sectionFilter && !sectionFilter.has(sec.number) && !sectionFilter.has(sec.id)) continue;
        if (!isLongProse(sec.spokenText, minChars)) continue;
        const key = studytextSectionKey(ch.id, sec.id);
        const title = sec.heading ? `${sec.number} ${sec.heading.text}`.trim() : 'Einleitung';
        slots.push({ key, file: slotToAudioFile(key), scope: 'studytext', chapterId: ch.id, sectionNumber: sec.number || undefined, label: `${ch.id} Studientext: ${title}`, text: sec.spokenText });
      }
    }
  }

  if (scopeSet.has('exercises') && !sectionFilter) {
    for (const ex of input.exercises) {
      if (chapterFilter && (!ex.chapterId || !chapterFilter.has(ex.chapterId))) continue;
      if (ex.contextHtml) {
        const text = htmlToSpeechText(ex.contextHtml);
        if (isLongProse(text, minChars)) {
          const key = exerciseContextKey(ex.id);
          slots.push({ key, file: slotToAudioFile(key), scope: 'exercises', chapterId: ex.chapterId ?? undefined, label: `${ex.heftId} ${ex.label}: Ausgangssituation`, text });
        }
      }
      const q = htmlToSpeechText(ex.questionHtml);
      if (isLongProse(q, minChars)) {
        const key = exerciseQuestionKey(ex.id);
        slots.push({ key, file: slotToAudioFile(key), scope: 'exercises', chapterId: ex.chapterId ?? undefined, label: `${ex.heftId} ${ex.label}: Aufgabe`, text: q });
      }
      if (ex.solutionHtml) {
        const sol = htmlToSpeechText(ex.solutionHtml);
        if (isLongProse(sol, minChars)) {
          const key = exerciseSolutionKey(ex.id);
          slots.push({ key, file: slotToAudioFile(key), scope: 'exercises', chapterId: ex.chapterId ?? undefined, label: `${ex.heftId} ${ex.label}: Musterlösung`, text: sol });
        }
      }
    }
  }

  return slots;
}
