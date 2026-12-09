import type { Chapter, Exercise, Heft } from '../schema/package.js';

/** Speichert ein Bild und liefert den relativen Pfad im Paket (z. B. `img/ab12.jpg`). */
export type ImageSink = (data: Buffer, ext: string) => string;

export interface ParsedHeft {
  heft: Heft;
  chapters: Chapter[];
  exercises: Exercise[];
  warnings: string[];
}
