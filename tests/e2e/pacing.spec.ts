import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function setPlan(page: import('@playwright/test').Page, hours: string) {
  await page.goto('/#/einstellungen');
  await page.getByLabel('Klausurdatum').fill(isoInDays(28));
  await page.getByLabel('Stunden pro Woche').fill(hours);
  await page.getByRole('button', { name: 'Plan speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Plan gespeichert.' })).toBeVisible();
}

test('ohne Klausurdatum: Zeitplan zeigt „Kein Klausurdatum“ in HUD und Hero', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('hud-pacing')).toContainText('Kein Klausurdatum');
  await expect(page.getByTestId('hero-pacing')).toContainText('Kein Klausurdatum');
});

test('Kapitel gleich am ersten Tag bestanden: Zeitplan zeigt voraus', async ({ page }) => {
  await setPlan(page, '20');
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();
  await page.getByRole('link', { name: /Wissensabfrage starten/ }).click();
  for (const q of gen.quiz) {
    if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await page.getByRole('button', { name: /Nächste Frage|Abfrage abschließen/ }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Kapitel bestanden' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('hud-pacing')).toContainText('voraus');
  await expect(page.getByTestId('hero-pacing')).toContainText('voraus');
  await expect(page.getByTestId('hero-pacing')).toContainText('des Stoffs geschafft');
});

test('erste Aktivität vor 7 Tagen, nichts geschafft: Zeitplan zeigt Rückstand', async ({ page }) => {
  const real = new Date();
  const past = new Date(real);
  past.setDate(real.getDate() - 7);
  await page.clock.install({ time: past });
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();
  await page.clock.setSystemTime(real);
  await setPlan(page, '8');
  await page.goto('/');
  await expect(page.getByTestId('hud-pacing')).toContainText('hinter dem Plan');
  await expect(page.getByTestId('hero-pacing')).toContainText('hinter dem Plan');
});
