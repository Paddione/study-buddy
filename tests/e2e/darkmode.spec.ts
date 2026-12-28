import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));
const themeOf = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.dataset.theme ?? '');
const paperOf = (page: import('@playwright/test').Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

test.describe('dunkles System', () => {
  test.use({ colorScheme: 'dark' });

  test('startet dunkel, Umschalter bleibt hell, Automatisch folgt live', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('hud-level')).toBeVisible();
    await expect.poll(() => themeOf(page)).toBe('dark');
    await expect.poll(() => paperOf(page)).toBe('rgb(17, 22, 30)');
    await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('theme-toggle').click();
    await expect.poll(() => themeOf(page)).toBe('light');
    await expect(page.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'false');

    await page.reload();
    await expect(page.getByTestId('hud-level')).toBeVisible();
    await expect.poll(() => themeOf(page)).toBe('light');

    await page.goto('/#/einstellungen');
    await page.getByLabel('Design', { exact: true }).selectOption('auto');
    await page.getByRole('button', { name: 'Design speichern' }).click();
    await expect(page.getByTestId('theme-applied')).toHaveText('Dunkel');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.getByTestId('theme-applied')).toHaveText('Hell');
    await expect.poll(() => themeOf(page)).toBe('light');
  });
});

test.describe('helles System', () => {
  test.use({ colorScheme: 'light' });

  test('Einstellungen stellen Dunkel mit Persistenz und sauberem axe auf allen Seiten', async ({ page }) => {
    await page.goto('/#/einstellungen');
    await page.getByLabel('Design', { exact: true }).selectOption('dark');
    await page.getByRole('button', { name: 'Design speichern' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Design gespeichert.' })).toBeVisible();
    await expect(page.getByTestId('theme-applied')).toHaveText('Dunkel');
    await expectAccessible(page, 'Einstellungen dunkel');

    await page.reload();
    await expect(page.getByTestId('theme-applied')).toHaveText('Dunkel');
    await expect.poll(() => themeOf(page)).toBe('dark');

    await page.goto('/');
    await expect(page.getByTestId('hud-level')).toBeVisible();
    await expectAccessible(page, 'Übersicht dunkel');

    await page.goto('/#/kapitel/DEMO01-K1');
    await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();
    await expectAccessible(page, 'Kapitel dunkel');

    await page.goto('/#/kapitel/DEMO01-K1/quiz');
    const q = gen.quiz[0];
    if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await expect(page.getByText('Richtig.', { exact: true })).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    await expectAccessible(page, 'Quiz dunkel');

    await page.goto('/#/uebungen');
    await expect(page.getByRole('heading', { level: 1, name: 'Übungen' })).toBeVisible();
    await expectAccessible(page, 'Übungsliste dunkel');

    await page.goto('/#/plan');
    await expect(page.getByRole('heading', { level: 1, name: 'Lernplan' })).toBeVisible();
    await expectAccessible(page, 'Lernplan dunkel');
  });
});
