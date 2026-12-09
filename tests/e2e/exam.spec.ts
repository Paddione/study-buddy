import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

type Q = { id: string; type: 'mc' | 'short'; question: string; options?: string[]; correct?: number[]; accepted?: string[] };
const questions: Q[] = ['DEMO01-K1', 'DEMO01-K2'].flatMap((id) => JSON.parse(readFileSync(`tests/fixtures/generated/${id}.json`, 'utf8')).quiz);

async function startShortExam(page: Page) {
  await page.goto('/#/probeklausur');
  await expect(page.getByRole('heading', { level: 1, name: 'Probeklausur' })).toBeVisible();
  await page.getByRole('radio', { name: /Kurz, 30 min/ }).check();
  await page.getByRole('button', { name: 'Probeklausur starten' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aufgabe 1 von 10' })).toBeVisible();
}

/** Beantwortet die angezeigte Frage richtig oder absichtlich falsch. */
async function answerQuestion(page: Page, right: boolean) {
  const text = (await page.locator('.exam-card .q-text').textContent())!.trim();
  const q = questions.find((x) => x.question === text)!;
  expect(q, text).toBeTruthy();
  if (q.type === 'mc') {
    const picks = right ? q.correct! : [q.options!.findIndex((_, i) => !q.correct!.includes(i))];
    for (const c of picks) await page.locator('.exam-card').getByLabel(q.options![c], { exact: true }).check();
  } else await page.locator('.exam-card').getByLabel(q.question).fill(right ? q.accepted![0] : 'keine Ahnung');
}

test('Probeklausur: Durchlauf, Selbstbewertung, Auswertung je Kernthema, Fehlerkorb', async ({ page }) => {
  await page.goto('/#/probeklausur');
  await expect(page.getByRole('heading', { name: 'Gewichtung' })).toBeVisible();
  await expect(page.locator('.exam-weights li')).toHaveCount(2);
  await expectAccessible(page, 'Probeklausur Start');
  await startShortExam(page);
  await expect(page.getByRole('timer')).toHaveText(/^(30:00|29:5\d)$/);
  await expectAccessible(page, 'Probeklausur Durchlauf');

  let wrongDone = false;
  let exercises = 0;
  for (let n = 1; n <= 10; n++) {
    await expect(page.getByRole('heading', { level: 1, name: `Aufgabe ${n} von 10` })).toBeVisible();
    const kind = await page.locator('.exam-card .flash-side').textContent();
    if (kind?.startsWith('Frage')) {
      await answerQuestion(page, wrongDone);
      wrongDone = true;
    } else {
      exercises++;
      if (exercises === 1) await expectAccessible(page, 'Probeklausur Übung');
      await page.getByLabel('Deine Antwort').fill(`Meine Lösung ${exercises}`);
    }
    if (n < 10) await page.getByRole('button', { name: 'Nächste Aufgabe' }).click();
  }
  expect(exercises).toBe(3);
  await expect(page.getByText('10 von 10 Aufgaben bearbeitet.')).toBeVisible();

  // Neuladen hält die Antworten des laufenden Versuchs
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByText('10 von 10 Aufgaben bearbeitet.')).toBeVisible();
  await page.getByRole('button', { name: 'Abgeben' }).click();

  // Selbstbewertung der drei Übungen
  await expect(page.getByRole('heading', { level: 1, name: 'Übungen selbst bewerten' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auswertung anzeigen' })).toBeDisabled();
  await expectAccessible(page, 'Probeklausur Selbstbewertung');
  const groups = page.locator('.grade-switch');
  await expect(groups).toHaveCount(3);
  await groups.nth(0).getByRole('radio', { name: 'Voll gelöst' }).check();
  await groups.nth(1).getByRole('radio', { name: 'Teilweise gelöst' }).check();
  await groups.nth(2).getByRole('radio', { name: 'Nicht gelöst' }).check();
  await page.getByRole('button', { name: 'Auswertung anzeigen' }).click();

  // Auswertung: 6 von 7 Fragen, Übungen 4 + 2 + 0 von 12
  await expect(page.getByRole('heading', { level: 1, name: 'Auswertung' })).toBeVisible();
  await expect(page.getByText('12 von 19 Punkten (63 %). Fragen: 6 von 7 richtig. Übungen: 6 von 12 Punkten.')).toBeVisible();
  const topics = page.locator('.topic-result');
  await expect(topics.filter({ hasText: 'Router und Switches' })).toHaveCount(1);
  await expect(topics.filter({ hasText: 'Paketfilter-Firewalls' })).toHaveCount(1);
  await expect(topics.first().locator('.topic-verdict')).toHaveText(/sicher|lückenhaft|kritisch/);
  await expect(page.getByRole('heading', { name: 'Nicht richtig beantwortete Fragen' })).toBeVisible();
  await expectAccessible(page, 'Probeklausur Auswertung');
  const link = page.locator('.exam-topics a[href^="#/kapitel/"]').first();
  const target = (await link.textContent())!.replace(/^DEMO01 K\d /, '');
  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: target })).toBeVisible();

  // Falsche Frage liegt im Fehlerkorb, Versuch bleibt einsehbar
  await page.goto('/');
  await expect(page.getByTestId('mistake-count')).toHaveText('1 Frage');
  await page.goto('/#/probeklausur');
  await expect(page.locator('.exam-past li')).toHaveCount(1);
  await expect(page.locator('.exam-past li')).toContainText('63 % der Punkte');
  await page.locator('.exam-past a').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Auswertung' })).toBeVisible();
});

test('Probeklausur: Ablauf des Countdowns gibt automatisch ab', async ({ page }) => {
  await page.clock.install();
  await startShortExam(page);
  const timer = page.getByRole('timer');
  await expect(timer).not.toHaveAttribute('aria-live', /.+/);
  const live = page.locator('.exam-run [aria-live="polite"]');
  await expect(live).toHaveText('');
  await answerQuestion(page, false).catch(() => page.getByLabel('Deine Antwort').fill('angefangen'));

  // Bei 9:30 Restzeit eine einzige Ansage, kein Sekundentakt
  await page.clock.fastForward('20:30');
  await expect(timer).toHaveText(/^09:\d\d$/);
  await expect(live).toHaveText('Noch 10 Minuten.');
  await page.clock.fastForward('00:05');
  await expect(live).toHaveText('Noch 10 Minuten.');

  await page.clock.fastForward('10:00');
  await expect(page.getByRole('heading', { level: 1, name: 'Übungen selbst bewerten' })).toBeVisible();
  await expect(page.getByText(/Die Zeit ist abgelaufen/)).toBeVisible();
  // Leere Übungen sind als nicht gelöst vorbelegt
  await expect(page.getByRole('radio', { name: 'Nicht gelöst' }).first()).toBeChecked();
  await page.getByRole('button', { name: 'Auswertung anzeigen' }).click();
  await expect(page.getByText('Abgabe bei Zeitablauf.', { exact: false })).toBeVisible();
  await expectAccessible(page, 'Probeklausur Auswertung nach Zeitablauf');
});
