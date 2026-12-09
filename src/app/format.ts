const DATE = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const DAY = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });

export const fmtDate = (iso: string) => DATE.format(new Date(`${iso}T00:00:00Z`));
export const fmtDay = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));
export const pct = (x: number) => `${Math.round(x * 100)} %`;

export function hours(h: number): string {
  if (h < 1) return `${Math.max(5, Math.round((h * 60) / 5) * 5)} min`;
  const whole = Math.floor(h);
  const min = Math.round(((h - whole) * 60) / 5) * 5;
  return min ? `${whole} h ${min} min` : `${whole} h`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
