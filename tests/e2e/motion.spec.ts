import { expect, test } from './fixtures';
import type { Locator, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));

/** Wartet, bis keine Animation mehr läuft (axe misst sonst Zwischenstände). */
async function settle(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
}

const animationName = (l: Locator) => l.evaluate((el) => getComputedStyle(el).animationName);
const runningAnimations = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);

/** Kapitelquiz mit genau einer falschen Antwort (q1: Router statt Switch); prüft unterwegs die Rückmeldung. */
async function passQuizWithOneMistake(page: Page, onFeedback: (n: number) => Promise<void>) {
  await page.goto('/#/kapitel/DEMO01-K1/quiz');
  for (const [n, q] of gen.quiz.entries()) {
    await expect(page.getByRole('heading', { level: 1, name: `Frage ${n + 1} von ${gen.quiz.length}` })).toBeVisible();
    if (n === 0) await page.getByLabel('Router', { exact: true }).check();
    else if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await expect(page.locator('.feedback[role="status"]')).toBeVisible();
    await onFeedback(n);
    await page.getByRole('button', { name: n + 1 < gen.quiz.length ? 'Nächste Frage' : 'Abfrage abschließen' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Kapitel bestanden' })).toBeVisible();
}

test.describe('Bewegung', () => {
  test('Merkkarten drehen, Quiz reagiert, Kapitel wird gefeiert, Übersicht zählt hoch', async ({ page }) => {
    // Merkkarte im Kapitel dreht sich in 3D
    await page.goto('/#/kapitel/DEMO01-K1?ansicht=karten');
    await page.getByRole('tab', { name: 'Merkkarten' }).click();
    const card = page.getByRole('button', { name: /umdrehen für Antwort/ });
    const inner = page.locator('.flashcard .flash-inner');
    expect(await inner.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe('transform');
    expect(await inner.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0.4s');
    await card.click();
    await expect(page.getByText(gen.flashcards[0].back)).toBeVisible();
    await expect.poll(() => inner.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix(3d)?\(-1,/);
    await settle(page);
    await expectAccessible(page, 'Kapitel Merkkarte');

    // Quiz: falsche Antwort ruckelt, richtige springt, Rückmeldung blendet ein
    await passQuizWithOneMistake(page, async (n) => {
      expect(await animationName(page.locator('.feedback'))).toBe('fade-rise');
      if (n === 0) {
        expect(await animationName(page.locator('.mc-option.wrong'))).toBe('nudge');
        // gewählte falsche Antwort ist rot, nicht im Auswahl-Blau
        await expect(page.locator('.mc-option.wrong')).toHaveCSS('border-top-color', 'rgb(179, 38, 30)');
        expect(await animationName(page.locator('.quiz-progress li.wrong'))).toBe('pop');
        await settle(page);
        await expectAccessible(page, 'Quiz Rückmeldung');
      }
      if (n === 1) {
        expect(await animationName(page.locator('.mc-option.right'))).toBe('pop');
        expect(await animationName(page.locator('.quiz-progress li.right').first())).toBe('pop');
      }
    });

    // Feier beim bestandenen Kapitel
    await expect(page.locator('.celebrate i')).toHaveCount(12);
    expect(await animationName(page.locator('.celebrate i').first())).toBe('burst');
    expect(await animationName(page.locator('.score-meter span'))).toBe('fill-x');
    expect(await animationName(page.locator('.is-passed h1'))).toBe('pop');
    await settle(page);
    await expectAccessible(page, 'Quiz Ergebnis');

    // Übersicht: Kennzahlen zählen hoch, bestandene Station füllt sich
    await page.goto('/');
    const counts = page.locator('.stats .count-up');
    await expect(counts).toHaveCount(3);
    expect(await animationName(counts.first())).toBe('rise');
    await expect(counts.first()).toHaveText('1');
    await expect(counts.nth(2)).toHaveText('88 %');
    expect(await animationName(page.locator('.hop-bestanden .hop-dot'))).toBe('hop-fill');
    await settle(page);
    await expectAccessible(page, 'Übersicht');

    // Wiederholung: Karte dreht sich beim Aufdecken
    await page.getByRole('link', { name: 'Wiederholungsrunde starten' }).click();
    await page.getByLabel('Switch', { exact: true }).check();
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await page.getByRole('button', { name: 'Weiter' }).click();
    const review = page.locator('.review-flash');
    await page.getByRole('button', { name: 'Antwort zeigen' }).click();
    await expect(page.getByText(gen.flashcards[0].back)).toBeVisible();
    await expect.poll(() => review.locator('.flash-inner').evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix(3d)?\(-1,/);
    await settle(page);
    await expectAccessible(page, 'Wiederholung Karte');

    // Probeklausur-Start bleibt zugänglich
    await page.goto('/#/probeklausur');
    await expect(page.getByRole('heading', { level: 1, name: 'Probeklausur' })).toBeVisible();
    await settle(page);
    await expectAccessible(page, 'Probeklausur');
  });
});

test.describe('Reduzierte Bewegung', () => {
  test.use({ reducedMotion: 'reduce' });

  test('gleiche Zustände ohne laufende Animation', async ({ page }) => {
    await page.goto('/#/kapitel/DEMO01-K1');
    await page.getByRole('tab', { name: 'Merkkarten' }).click();
    await page.getByRole('button', { name: /umdrehen für Antwort/ }).click();
    await expect(page.getByText(gen.flashcards[0].back)).toBeVisible();
    await expect(page.getByText(gen.flashcards[0].front)).toBeHidden();
    expect(await runningAnimations(page)).toBe(0);

    await passQuizWithOneMistake(page, async (n) => {
      expect(await runningAnimations(page)).toBe(0);
      if (n === 0) await expect(page.locator('.feedback[role="status"]')).toContainText('Nicht ganz.');
    });
    await expect(page.getByRole('status').filter({ hasText: '7 von 8 richtig' })).toBeVisible();
    expect(await runningAnimations(page)).toBe(0);
    expect(await animationName(page.locator('.celebrate i').first())).toBe('none');

    await page.goto('/');
    const counts = page.locator('.stats .count-up');
    await expect(counts.first()).toHaveText('1');
    await expect(counts.nth(2)).toHaveText('88 %');
    expect(await runningAnimations(page)).toBe(0);
    await expectAccessible(page, 'Übersicht reduziert');
  });
});
