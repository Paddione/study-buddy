import type { Exam } from '../schema/package.js';

const BULLET = /^\s*(?:[o•·\-*]|\d+[.)])\s+/;

/**
 * Liest Klausurvorgaben aus Freitext (z. B. `Vorgaben.txt`):
 * erste Zeile „<MODUL> - <Titel>“, Aufzählungspunkte „Schlüssel: Wert“; umbrochene Zeilen
 * gehören zum vorherigen Punkt. Unbekannte Absätze landen in `notes`.
 */
export function parseVorgaben(text: string): Exam {
  const lines = text.replace(/\r/g, '').split('\n');
  const first = lines.find((l) => l.trim()) ?? '';
  const head = /^\s*([A-Z0-9]{3,})\s*[-–]\s*(.+?)\s*$/.exec(first);
  const exam: Exam = { module: head?.[1] ?? '', title: head?.[2] ?? first.trim(), relevantHefte: [], coreTopics: [], aids: [], notes: [] };

  const paragraphs: string[] = [];
  let current: string | null = null;
  for (const raw of lines.slice(lines.indexOf(first) + 1)) {
    const line = raw.trim();
    if (!line) {
      if (current) paragraphs.push(current);
      current = null;
      continue;
    }
    if (BULLET.test(raw)) {
      if (current) paragraphs.push(current);
      current = line.replace(BULLET, '');
    } else {
      current = current ? `${current} ${line}` : line;
    }
  }
  if (current) paragraphs.push(current);

  for (const p of paragraphs) {
    const kv = /^([^:]{3,60}):\s*(.+)$/.exec(p);
    const key = kv?.[1].toLowerCase() ?? '';
    const value = kv?.[2] ?? '';
    if (key.includes('studienmaterial') || key.includes('studienhefte')) {
      exam.relevantHefte = value.split(/[,;]\s*/).map((s) => s.trim()).filter(Boolean);
    } else if (key.includes('kernthem')) {
      exam.coreTopics = splitTopics(value);
    } else if (key.includes('hilfsmittel')) {
      exam.aids = splitAids(value);
    } else {
      exam.notes.push(p);
    }
  }
  return exam;
}

/** Trennt an Kommas; „X und -y“ wird zu zwei Themen mit gemeinsamem Präfix nicht aufgelöst, bleibt also ein Thema. */
function splitTopics(value: string): string[] {
  return value.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
}

/** Trennt an Kommas, hängt aber Fragmente, die klein beginnen („bspw. …“), samt Folgefragmenten an das vorherige an. */
function splitAids(value: string): string[] {
  const out: string[] = [];
  let attach = false;
  for (const part of value.split(/,\s*/).map((s) => s.trim()).filter(Boolean)) {
    if (out.length && (attach || /^[a-zäöü]/.test(part))) {
      out[out.length - 1] += `, ${part}`;
      attach = true;
    } else {
      out.push(part);
    }
  }
  return out;
}

const STOP = new Set(['grundlagen', 'angriffe', 'sichere', 'sicherer', 'systeme', 'system', 'und', 'der', 'die', 'das', 'auf', 'von', 'mit', 'für']);

export function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ');
}

/** Stämme eines Kernthemas: signifikante Wörter ohne Kompositum-Reste, auf 7 Zeichen gekürzt (Flexion/Plural). */
export function topicStems(topic: string): string[] {
  // „-architekturen“ ist nur ein Kompositum-Rest ohne eigenen Präfix und zu unspezifisch
  return normalizeForMatch(topic.split(/\s+/).filter((w) => !w.startsWith('-')).join(' '))
    .split(' ')
    .filter((w) => w.length >= 5 && !STOP.has(w))
    .map((w) => w.slice(0, 7));
}

/** Ordnet Kernthemen einem Kapitel zu, wenn ein Stamm im Titel oder einer Abschnittsüberschrift vorkommt. */
export function matchCoreTopics(topics: string[], headings: string[]): string[] {
  const hay = normalizeForMatch(headings.join(' '));
  return topics.filter((t) => topicStems(t).some((stem) => hay.includes(stem)));
}
