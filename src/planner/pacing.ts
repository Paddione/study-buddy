/**
 * Zeitplan zur Klausur: Anteil geschaffter Arbeit gegen Anteil verstrichener
 * Zeit seit der ersten Lernaktivität. Reine Ableitung, keine gespeicherten Schedules.
 * `daysDelta > 0` heißt voraus, `< 0` hinter dem Plan (Band ±2 Tage = im Zeitplan).
 */

export type PacingState = 'no-plan' | 'exam-passed' | 'ahead' | 'on-track' | 'behind';

export interface PacingInfo {
  state: PacingState;
  /** Tage Vorsprung (+) oder Rückstand (−) gegenüber dem linearen Zeitplan */
  daysDelta: number;
  /** Anteil geschaffter Arbeit 0–1 (aus Bedarf: 1 − Rest/Gesamt) */
  doneFrac: number;
  /** Anteil verstrichener Zeit 0–1 seit erster Aktivität */
  expectedFrac: number;
  /** Tage bis zur Klausur (negativ = vorbei) */
  daysLeft: number;
}

export interface PacingInput {
  /** lokaler Tag als YYYY-MM-DD */
  today: string;
  examDate: string | null;
  firstActivityDay: string | null;
  totalNeedHours: number;
  remainingNeedHours: number;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function pacingStatus(input: PacingInput): PacingInfo {
  const doneFrac = input.totalNeedHours > 0 ? clamp01(1 - input.remainingNeedHours / input.totalNeedHours) : input.remainingNeedHours <= 0 ? 1 : 0;
  if (!input.examDate) return { state: 'no-plan', daysDelta: 0, doneFrac, expectedFrac: 0, daysLeft: 0 };

  const todayN = dayNumber(input.today);
  const examN = dayNumber(input.examDate);
  const daysLeft = examN - todayN;
  if (daysLeft <= 0) return { state: 'exam-passed', daysDelta: daysLeft, doneFrac, expectedFrac: 1, daysLeft };

  const startN = input.firstActivityDay ? dayNumber(input.firstActivityDay) : todayN;
  const totalDays = examN - startN;
  const expectedFrac = totalDays > 0 ? clamp01((todayN - startN) / totalDays) : 1;
  const daysDelta = totalDays > 0 ? Math.round((doneFrac - expectedFrac) * totalDays) : doneFrac >= 1 ? 0 : -1;
  const state: PacingState = daysDelta >= 2 ? 'ahead' : daysDelta <= -2 ? 'behind' : 'on-track';
  return { state, daysDelta, doneFrac, expectedFrac, daysLeft };
}

export function pacingLabel(p: PacingInfo): string {
  if (p.state === 'no-plan') return 'Kein Klausurdatum';
  if (p.state === 'exam-passed') {
    if (p.daysLeft === 0) return 'Klausur ist heute';
    const n = -p.daysLeft;
    return `Klausur war vor ${n} ${n === 1 ? 'Tag' : 'Tagen'}`;
  }
  if (p.state === 'ahead') return `${p.daysDelta} ${p.daysDelta === 1 ? 'Tag' : 'Tage'} voraus`;
  if (p.state === 'behind') {
    const n = -p.daysDelta;
    return `${n} ${n === 1 ? 'Tag' : 'Tage'} hinter dem Plan`;
  }
  return 'Im Zeitplan';
}
