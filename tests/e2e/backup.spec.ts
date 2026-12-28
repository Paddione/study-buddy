import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from './a11y';
import { DATA_DIR, expect, test } from './fixtures';

const FILE = join(DATA_DIR, 'progress.json');
const read = () => {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8'));
  } catch {
    return null;
  }
};
const status = (id: string) => () => read()?.entries?.[`demo|exercise|${id}`]?.status ?? null;

async function solve(page: import('@playwright/test').Page, id: string) {
  await page.goto(`/#/uebungen/${id}`);
  await page.getByRole('radio', { name: 'Gelöst' }).check();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');
}

test('Sicherung: Übung lösen schreibt progress.json, leerer Browser stellt den Stand wieder her', async ({ page, browser, baseURL }) => {
  await page.goto('/');
  await solve(page, 'DEMO01-IDS21');
  await expect.poll(status('DEMO01-IDS21'), { timeout: 15_000 }).toBe('geloest');
  expect(read().format).toBe('study-buddy-progress');

  await page.goto('/#/einstellungen');
  await expect(page.getByTestId('backup-last')).not.toHaveText('noch keine');
  await expect(page.getByTestId('backup-error')).toHaveCount(0);
  await expectAccessible(page, 'Einstellungen Sicherung');

  // neuer Browserkontext = leere IndexedDB
  const fresh = await browser.newContext({ baseURL, viewport: page.viewportSize(), locale: 'de-DE' });
  const p2 = await fresh.newPage();
  await p2.goto('/');
  await expect(p2.locator('.stats')).toContainText('1 von 6');
  await p2.goto('/#/uebungen/DEMO01-IDS21');
  await expect(p2.getByRole('radio', { name: 'Gelöst' })).toBeChecked();
  await p2.goto('/#/einstellungen');
  await expect(p2.getByText(/Stand vom \d{2}\.\d{2}\.\d{4}/)).toBeVisible();
  await fresh.close();
});

test('Sicherung: neuere Datei als Browserstand führt zum Auswahl-Dialog', async ({ page }) => {
  await page.goto('/');
  await solve(page, 'DEMO01-IDS21');
  await expect.poll(status('DEMO01-IDS21'), { timeout: 15_000 }).toBe('geloest');

  // Datei extern weiterentwickelt (anderer Browser): neuer und mit zusätzlicher gelöster Übung
  const newer = read();
  newer.exportedAt = new Date(Date.now() + 3_600_000).toISOString();
  newer.entries['demo|exercise|DEMO01-IDS11'] = { status: 'geloest', answer: 'aus der Datei', updatedAt: newer.exportedAt };
  writeFileSync(FILE, JSON.stringify(newer));
  await page.reload();
  const dialog = page.getByRole('dialog', { name: 'Neuere Sicherung gefunden' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Sicherungsdatei');
  await expect(dialog.getByRole('button', { name: 'Sicherung laden' })).toBeFocused();
  await expectAccessible(page, 'Wiederherstellungsdialog');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Sicherung laden' }).click();
  await expect(dialog).toBeHidden();
  await page.goto('/');
  await expect(page.locator('.stats')).toContainText('2 von 6');

  // zweite Runde: Datei wieder neuer, diesmal Browserstand behalten → Datei bekommt den Browserstand
  const other = read();
  other.exportedAt = new Date(Date.now() + 7_200_000).toISOString();
  delete other.entries['demo|exercise|DEMO01-IDS11'];
  writeFileSync(FILE, JSON.stringify(other));
  await page.reload();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Browserstand behalten' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(status('DEMO01-IDS11'), { timeout: 15_000 }).toBe('geloest');
  expect(readdirSync(DATA_DIR).filter((f) => /^progress\..+\.json$/.test(f)).length).toBeGreaterThan(0);
  await expect(page.locator('.stats')).toContainText('2 von 6');
});

function withSettings(file: ReturnType<typeof read>) {
  const newer = structuredClone(file);
  newer.exportedAt = new Date(Date.now() + 3_600_000).toISOString();
  newer.entries['demo|settings'] = { examDate: '2027-01-30', hoursPerWeek: 8, studyDays: [1, 2, 3, 4, 5, 6] };
  return newer;
}

test('Sicherung: „Browserstand behalten“ übernimmt den Klausurtermin aus der Datei', async ({ page }) => {
  await page.goto('/');
  await solve(page, 'DEMO01-IDS21');
  await expect.poll(status('DEMO01-IDS21'), { timeout: 15_000 }).toBe('geloest');

  writeFileSync(FILE, JSON.stringify(withSettings(read())));
  await page.reload();
  const dialog = page.getByRole('dialog', { name: 'Neuere Sicherung gefunden' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Browserstand behalten' }).click();
  await expect(dialog).toBeHidden();
  // Der sofortige Save nach der Entscheidung darf den Termin nicht löschen.
  await expect.poll(() => read()?.entries?.['demo|settings']?.examDate, { timeout: 15_000 }).toBe('2027-01-30');

  await page.goto('/');
  await expect(page.getByTestId('hud-pacing')).not.toContainText('Kein Klausurdatum');
  await expect(page.getByTestId('hero-pacing')).toContainText('Zeitplan:');
});

test('Sicherung: offener Tab überschreibt eine neuere Datei nicht still', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await solve(page, 'DEMO01-IDS21');
  await expect.poll(status('DEMO01-IDS21'), { timeout: 15_000 }).toBe('geloest');

  // Datei wird extern neuer (anderer Browser mit Klausurtermin); dieser Tab bleibt offen.
  writeFileSync(FILE, JSON.stringify(withSettings(read())));

  // Lokale Änderung im offenen Tab: die Auto-Sicherung muss blockieren statt zu überschreiben.
  await solve(page, 'DEMO01-IDS11');
  const dialog = page.getByRole('dialog', { name: 'Neuere Sicherung gefunden' });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  expect(read().entries['demo|settings'].examDate).toBe('2027-01-30');

  await dialog.getByRole('button', { name: 'Sicherung laden' }).click();
  await expect(dialog).toBeHidden();
  await page.goto('/');
  await expect(page.getByTestId('hud-pacing')).not.toContainText('Kein Klausurdatum');
});
