import type { Chapter, Exercise, GeneratedChapter, Manifest } from '../schema/package';

export interface PackageIndex {
  packages: { id: string; title: string; chapters: number }[];
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`./data/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const loadIndex = () => getJson<PackageIndex>('index.json');
export const loadManifest = (pkg: string) => getJson<Manifest>(`${pkg}/manifest.json`);
export const loadExercises = (pkg: string) => getJson<Exercise[]>(`${pkg}/exercises.json`);
export const loadChapter = (pkg: string, id: string) => getJson<Chapter>(`${pkg}/chapters/${id}.json`);

const generatedCache = new Map<string, Promise<GeneratedChapter | null>>();

/** Generierte Kapitelinhalte; einmal pro Sitzung geladen, Fehlschläge werden nicht gemerkt. */
export function loadGenerated(pkg: string, id: string): Promise<GeneratedChapter | null> {
  const k = `${pkg}/${id}`;
  let p = generatedCache.get(k);
  if (!p) {
    p = (async () => {
      const res = await fetch(`./data/${pkg}/generated/${id}.json`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`generated/${id}: HTTP ${res.status}`);
      return (await res.json()) as GeneratedChapter;
    })();
    generatedCache.set(k, p);
    p.catch(() => generatedCache.delete(k));
  }
  return p;
}

/** Bildpfade im Kapitel-HTML relativ zum Paket auflösen. */
export function assetUrl(pkg: string, src: string): string {
  return `./data/${pkg}/${src}`;
}

export function rewriteImages(pkg: string, html: string): string {
  return html.replace(/src="(img\/[^"]+)"/g, (_m, p: string) => `src="${assetUrl(pkg, p)}" loading="lazy"`);
}
