import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, expect, test } from './fixtures';
import { expectAccessible } from './a11y';

test('Lernpakete: exportieren, gleiches Paket erneut importieren und ersetzen, Fortschritt bleibt', async ({ page }, info) => {
  await page.goto('/#/einstellungen');
  const section = page.locator('section', { has: page.getByRole('heading', { level: 2, name: 'Lernpakete' }) });
  await expect(section.getByRole('list', { name: 'Lernpakete auf diesem Rechner' }).getByRole('listitem')).toHaveCount(1);
  await expect(section).toContainText('demo, 2 Kapitel, geöffnet');
  await expect(section).toContainText('Datenordner:');
  await expectAccessible(page, 'Einstellungen mit Lernpaketen');

  const [download] = await Promise.all([page.waitForEvent('download'), section.getByRole('link', { name: /exportieren$/ }).click()]);
  expect(download.suggestedFilename()).toBe('demo.studybuddy.zip');
  const file = info.outputPath('demo.studybuddy.zip');
  await download.saveAs(file);
  expect(readFileSync(file).subarray(0, 2).toString()).toBe('PK');

  // eigener Stand im Paketordner, der das Ersetzen überleben muss
  const marker = JSON.stringify({ format: 'study-buddy-progress', package: 'demo', exportedAt: '2026-01-01T00:00:00.000Z', entries: {} });
  writeFileSync(join(DATA_DIR, 'progress.json'), marker);

  await section.getByLabel('Lernpaket importieren').setInputFiles(file);
  const conflict = section.getByRole('alert');
  await expect(conflict).toContainText('Paket „demo“ ist schon vorhanden.');
  await expect(conflict).toContainText('dein Fortschritt bleibt erhalten');
  await conflict.getByRole('button', { name: 'Ersetzen' }).click();
  await expect(section.getByRole('status')).toContainText('Ersetzt: DEMO – Netze zum Anfassen (2 Kapitel)');
  expect(readFileSync(join(DATA_DIR, 'progress.json'), 'utf8')).toBe(marker);

  // eine Datei, die kein Lernpaket ist
  const wrong = info.outputPath('falsch.zip');
  writeFileSync(wrong, 'kein zip');
  await section.getByLabel('Lernpaket importieren').setInputFiles(wrong);
  await expect(section.getByRole('status')).toContainText('Datei ist kein lesbares Lernpaket');
});

test('Startbildschirm ohne Lernpaket bietet den Import an', async ({ page }, info) => {
  // Export über die API holen, dann einen leeren Index vortäuschen
  const res = await page.request.get('/api/packages/demo/export');
  expect(res.status()).toBe(200);
  const file = info.outputPath('demo.studybuddy.zip');
  writeFileSync(file, await res.body());
  await page.route('**/data/index.json', (route) => route.fulfill({ json: { packages: [] } }));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Noch kein Lernpaket' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Lernpakete auf diesem Rechner' })).toHaveCount(0);
  await expectAccessible(page, 'Startbildschirm ohne Paket');
  await page.getByLabel('Lernpaket importieren').setInputFiles(file);
  // das Testpaket existiert auf dem Server schon: ersetzen und danach öffnen
  await page.getByRole('alert').getByRole('button', { name: 'Ersetzen' }).click();
  await expect(page.getByRole('status')).toContainText('Ersetzt: DEMO – Netze zum Anfassen (2 Kapitel)');
  await page.unroute('**/data/index.json');
  await page.getByRole('link', { name: 'Jetzt öffnen' }).click();
  await expect(page).toHaveURL(/\?paket=demo#\/$/);
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
});
