import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));

test('Wiederholung: Fehlerkorb und Leitner-Karten', async ({ page }) => {
  // Kapitel öffnen macht seine Merkkarten fällig
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();

  // Kapitelquiz mit genau einer falschen Antwort (q1: Router statt Switch)
  await page.getByRole('link', { name: /Wissensabfrage starten/ }).click();
  for (const [n, q] of gen.quiz.entries()) {
    await expect(page.getByRole('heading', { level: 1, name: `Frage ${n + 1} von ${gen.quiz.length}` })).toBeVisible();
    if (n === 0) await page.getByLabel('Router', { exact: true }).check();
    else if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await page.getByRole('button', { name: n + 1 < gen.quiz.length ? 'Nächste Frage' : 'Abfrage abschließen' }).click();
  }
  await expect(page.getByText('7 von 8 richtig')).toBeVisible();

  // Übersicht: 5 Karten fällig, 1 Frage im Fehlerkorb
  await page.goto('/');
  await expect(page.getByTestId('mistake-count')).toHaveText('1 Frage');
  await expect(page.getByTestId('due-cards')).toHaveText('5');
  await page.getByRole('link', { name: 'Wiederholungsrunde starten' }).click();

  // Runde 1: Fehlerkorb-Frage (Kernthema) zuerst, dann die fünf Karten
  await expect(page.getByRole('heading', { level: 1, name: 'Frage 1 von 6' })).toBeVisible();
  await expectAccessible(page, 'Wiederholung Frage');
  await page.getByLabel('Switch', { exact: true }).check();
  await page.getByRole('button', { name: 'Antwort prüfen' }).click();
  await expect(page.getByText('Richtig.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  for (let n = 2; n <= 6; n++) {
    await expect(page.getByRole('heading', { level: 1, name: `Karte ${n} von 6` })).toBeVisible();
    await expect(page.getByText(gen.flashcards[n - 2].front)).toBeVisible();
    await page.getByRole('button', { name: 'Antwort zeigen' }).click();
    await expect(page.getByText(gen.flashcards[n - 2].back)).toBeVisible();
    if (n === 2) await expectAccessible(page, 'Wiederholung Karte');
    await page.getByRole('button', { name: n === 6 ? 'Nicht gewusst' : 'Gewusst', exact: true }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Runde beendet' })).toBeVisible();
  await expect(page.getByText('4 von 5 Karten gewusst. 1 von 1 Fragen richtig. Im Fehlerkorb liegt 1 Frage.')).toBeVisible();
  await expectAccessible(page, 'Wiederholung Ende');

  // Runde 2: nur noch die Frage; zweite richtige Antwort in Folge leert den Fehlerkorb
  await page.getByRole('button', { name: 'Neue Runde' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Frage 1 von 1' })).toBeVisible();
  await page.getByLabel('Switch', { exact: true }).check();
  await page.getByRole('button', { name: 'Antwort prüfen' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByText('Im Fehlerkorb liegen 0 Fragen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Neue Runde' })).toHaveCount(0);

  // Neuladen hält den Stand
  await page.goto('/');
  await page.reload();
  await expect(page.getByTestId('mistake-count')).toHaveText('0 Fragen');
  await expect(page.getByTestId('due-cards')).toHaveText('0');
  await page.goto('/#/wiederholung');
  await expect(page.getByRole('heading', { level: 1, name: 'Wiederholung' })).toBeVisible();
  await expect(page.getByText('Heute ist nichts fällig.')).toBeVisible();
  await expect(page.locator('.leitner-box').nth(2)).toContainText('Fach 2');
  await expect(page.locator('.leitner-box').nth(2).locator('.leitner-count')).toHaveText('4');
  await expectAccessible(page, 'Wiederholung leer');
});
