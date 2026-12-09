import type { ChapterStatus } from '../state';
import { STATUS_LABEL, type ExerciseStatus } from '../store';

const CHAPTER_LABEL: Record<ChapterStatus, string> = { bestanden: 'Bestanden', begonnen: 'Begonnen', offen: 'Offen' };

export function ChapterBadge({ status }: { status: ChapterStatus }) {
  return <span className={`badge badge-${status}`}>{CHAPTER_LABEL[status]}</span>;
}

export function ExerciseBadge({ status }: { status: ExerciseStatus }) {
  return <span className={`badge badge-ex-${status}`}>{STATUS_LABEL[status]}</span>;
}
