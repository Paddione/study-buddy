import { expect, test } from './fixtures';
import type { Locator, Page } from '@playwright/test';
import { expectAccessible } from './a11y';

const animationName = (l: Locator) => l.evaluate((el) => getComputedStyle(el).animationName);
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const settle = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));

async function openChapter(page: Page) {
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();
}

/** Ablauf: Klick, Pfeiltasten, Pos1/Ende; Aufbau: Klick, Enter, Leertaste, alle aufdecken. */
async function driveVisuals(page: Page, check: (what: string) => Promise<void>) {
  const seq = page.locator('figure.seq');
  const detail = seq.locator('.seq-detail');
  await expect(detail).toContainText('Schritt 1 von 5: Laptop → Switch, Rahmen an Router-MAC');
  await expect(seq.getByRole('button', { name: 'Zurück' })).toBeDisabled();
  await seq.getByRole('button', { name: 'Weiter' }).click();
  await expect(detail).toContainText('Schritt 2 von 5: Switch → Router');
  await expect(seq.locator('.seq-row')).toHaveCount(2);
  await check('sequence');
  await seq.getByRole('button', { name: 'Weiter' }).press('ArrowRight');
  await expect(detail).toContainText('Schritt 3 von 5: Router, Routingtabelle prüfen');
  await expect(seq.locator('.seq-arrow.is-self')).toHaveCount(1);
  await seq.getByRole('button', { name: 'Weiter' }).press('ArrowLeft');
  await expect(detail).toContainText('Schritt 2 von 5');
  await seq.getByRole('button', { name: 'Weiter' }).press('End');
  await expect(detail).toContainText('Schritt 5 von 5: Server → Laptop, Antwort');
  await expect(seq.getByRole('button', { name: 'Weiter' })).toBeDisabled();
  await seq.getByRole('button', { name: 'Zurück' }).press('Home');
  await expect(detail).toContainText('Schritt 1 von 5');
  await seq.getByRole('button', { name: 'Schritt 4' }).click();
  await expect(detail).toContainText('Schritt 4 von 5');
  await expect(seq.locator('.seq-row')).toHaveCount(4);

  const rev = page.locator('figure.reveal');
  const part = (name: string) => rev.getByRole('button', { name });
  await expect(rev.locator('.reveal-detail:visible')).toHaveCount(0);
  await part('Schicht 2: Rahmen').click();
  await expect(part('Schicht 2: Rahmen')).toHaveAttribute('aria-expanded', 'true');
  await expect(rev.getByText('Trägt MAC-Adressen und gilt nur im lokalen Segment bis zum nächsten Router.')).toBeVisible();
  await check('reveal');
  await part('Schicht 1: Leitung').press('Enter');
  await expect(part('Schicht 1: Leitung')).toHaveAttribute('aria-expanded', 'true');
  await part('Schicht 1: Leitung').press(' ');
  await expect(part('Schicht 1: Leitung')).toHaveAttribute('aria-expanded', 'false');
  await expect(rev.locator('.reveal-count')).toHaveText('1 von 3 aufgedeckt');
  await rev.getByRole('button', { name: 'Alle aufdecken' }).click();
  await expect(rev.locator('.reveal-detail:visible')).toHaveCount(3);
  await expect(rev.locator('.reveal-count')).toHaveText('3 von 3 aufgedeckt');
  await expect(rev.getByRole('button', { name: 'Alle zudecken' })).toBeVisible();
}

test('Interaktive Visuals: Ablauf und Aufbau bedienen, animiert und zugänglich', async ({ page }) => {
  await openChapter(page);
  await driveVisuals(page, async (what) => {
    if (what === 'sequence') {
      expect(await animationName(page.locator('.seq-row.is-current'))).toBe('fade-rise');
      expect(await animationName(page.locator('.seq-row.is-current .seq-arrow'))).toBe('fill-x');
      expect(await animationName(page.locator('.seq-detail-body'))).toBe('fade-rise');
    } else expect(await animationName(page.locator('.reveal-detail:visible'))).toBe('fade-rise');
  });
  await settle(page);
  await expectAccessible(page, 'Kapitel mit interaktiven Visuals');
});

test('Ablauf spielt bis zum letzten Schritt', async ({ page }) => {
  await page.clock.install();
  await openChapter(page);
  const seq = page.locator('figure.seq');
  await seq.getByRole('button', { name: 'Abspielen' }).click();
  await expect(seq.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(2300);
  await expect(seq.locator('.seq-detail')).toContainText('Schritt 2 von 5');
  await page.clock.runFor(3 * 2300);
  await expect(seq.locator('.seq-detail')).toContainText('Schritt 5 von 5');
  await expect(seq.getByRole('button', { name: 'Nochmal abspielen' })).toHaveAttribute('aria-pressed', 'false');
});

test.describe('Reduzierte Bewegung', () => {
  test.use({ reducedMotion: 'reduce' });
  test('alle Zustände ohne laufende Animation', async ({ page }) => {
    await openChapter(page);
    await driveVisuals(page, async () => {
      expect(await running(page)).toBe(0);
    });
    expect(await running(page)).toBe(0);
    await expectAccessible(page, 'Kapitel reduziert');
  });
});
