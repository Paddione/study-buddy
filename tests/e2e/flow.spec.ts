import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const severe = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(severe.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('Lernfluss: Plan, Kapitel, Quiz, Übung, Neuladen, Export/Import', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Netze zum Anfassen' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Lernroute bis zur Klausur' })).toBeVisible();
  await expectAccessible(page, 'Übersicht');

  // Lernplan anlegen
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Lernplan' }).click();
  await page.getByLabel('Klausurdatum').fill(isoInDays(28));
  await page.getByLabel('Stunden pro Woche').fill('3');
  await page.getByRole('button', { name: 'Plan speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Plan gespeichert.' })).toBeVisible();
  await expect(page.locator('.plan-learn').first()).toBeVisible();
  await expect(page.locator('.plan-review').first()).toBeVisible();
  await expectAccessible(page, 'Lernplan');

  // Kapitel öffnen: Erklärung, Studientext, Merkkarten
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Das Wichtigste' })).toBeVisible();
  await expect(page.locator('.diagram svg').first()).toBeVisible();
  await expectAccessible(page, 'Kapitel');
  await page.getByRole('tab', { name: 'Studientext' }).click();
  await expect(page.getByRole('heading', { name: /1\.1\s+Rahmen und Pakete/ })).toBeVisible();
  await expect(page.locator('.text-figure img')).toBeVisible();
  await page.getByRole('tab', { name: 'Merkkarten' }).click();
  await page.getByRole('button', { name: /Frage, klicken/ }).click();
  await expect(page.getByText('Die Sicherungsschicht (Schicht 2).')).toBeVisible();

  // Kapitelquiz komplett richtig beantworten
  await page.getByRole('link', { name: /Wissensabfrage starten/ }).click();
  const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));
  for (const [n, q] of gen.quiz.entries()) {
    await expect(page.getByRole('heading', { level: 1, name: `Frage ${n + 1} von ${gen.quiz.length}` })).toBeVisible();
    if (n === 0) await expectAccessible(page, 'Quiz');
    if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await expect(page.getByText('Richtig.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: n + 1 < gen.quiz.length ? 'Nächste Frage' : 'Abfrage abschließen' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Kapitel bestanden' })).toBeVisible();
  await expect(page.getByText('8 von 8 richtig (100 %)')).toBeVisible();

  // Übung einzeln über die Übungsliste lösen
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Übungen' }).click();
  await expect(page.locator('.result-count')).toHaveText('6 Aufgaben');
  await page.getByLabel('Art').selectOption('selfcheck');
  await expect(page.locator('.result-count')).toHaveText('2 Aufgaben');
  await expectAccessible(page, 'Übungsliste');
  await page.getByRole('link', { name: /DEMO01 Selbstüberprüfung 2\.1/ }).click();
  await page.getByLabel('Deine Antwort').fill('Die Standardregel verwirft ihn.');
  await page.getByRole('button', { name: 'Musterlösung zeigen' }).click();
  await expect(page.getByText('Er wird durch die Standardregel verworfen.')).toBeVisible();
  await page.getByRole('radio', { name: 'Gelöst' }).check();
  await expect(page.getByRole('radio', { name: 'Gelöst' })).toBeChecked();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');

  // Neuladen: Status bleibt
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Gelöst' })).toBeChecked();
  await expect(page.getByLabel('Deine Antwort')).toHaveValue('Die Standardregel verwirft ihn.');
  await page.goto('/');
  await expect(page.locator('.stats')).toContainText('1 von 2');
  await expect(page.locator('.stats')).toContainText('1 von 6');
  await expect(page.locator('.hop-bestanden')).toHaveCount(1);

  // Export, Stand ändern, Import stellt ihn wieder her
  await page.goto('/#/einstellungen');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Fortschritt exportieren' }).click()]);
  const file = info.outputPath('export.json');
  await download.saveAs(file);
  const exported = JSON.parse(readFileSync(file, 'utf8'));
  expect(exported.format).toBe('study-buddy-progress');
  await page.goto('/#/uebungen/DEMO01-IDS21');
  await page.getByRole('radio', { name: 'Offen' }).check();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');
  await page.goto('/#/einstellungen');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByText(/Fortschritt importiert \(\d+ Einträge\)/)).toBeVisible();
  await page.goto('/#/uebungen/DEMO01-IDS21');
  await expect(page.getByRole('radio', { name: 'Gelöst' })).toBeChecked();
  await expectAccessible(page, 'Übung');
});
