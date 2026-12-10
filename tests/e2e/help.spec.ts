import { expect, test } from './fixtures';
import { expectAccessible } from './a11y';

test('Hilfe: Navigation, Inhalt aus den App-Regeln, Sprungmarken und Einstieg von der Übersicht', async ({ page }) => {
  // Einstieg von der Übersicht (noch kein Lernplan)
  await page.goto('/');
  await page.locator('.page-head .lede').getByRole('link', { name: 'Hilfe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hilfe' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'In sechs Schritten startklar' })).toBeFocused();

  // Inhaltsverzeichnis und Abschnitte
  const toc = page.getByRole('navigation', { name: 'Inhalt der Hilfe' });
  await expect(toc.getByRole('link')).toHaveCount(12);
  await expect(page.locator('.help-section')).toHaveCount(12);

  // Zahlen kommen aus den Konstanten der App
  await expect(page.locator('#hilfe-kapitel')).toContainText('Ab 80 % richtig gilt das Kapitel als bestanden');
  await expect(page.locator('#hilfe-wiederholung')).toContainText('5 Fächer mit den Abständen 1 Tag, 2 Tage, 4 Tage, 8 Tage, 16 Tage');
  await expect(page.locator('#hilfe-wiederholung')).toContainText('2-mal hintereinander richtig');
  await expect(page.locator('#hilfe-probeklausur')).toContainText('Kurz 30 min, Normal 60 min, Lang 90 min');
  for (const tier of ['Mindestplan', 'Ausreichender Plan', 'Vollumfänglicher Plan']) await expect(page.locator('#hilfe-lernplan dt', { hasText: tier })).toBeVisible();
  await expect(page.locator('#hilfe-sicherung')).toContainText('höchstens alle 10 Sekunden');
  await expect(page.locator('#hilfe-pakete')).toContainText('.studybuddy.zip');
  await expectAccessible(page, 'Hilfe');

  // Sprungmarke per Inhaltsverzeichnis
  await toc.getByRole('link', { name: 'Interaktive Grafiken bedienen' }).click();
  await expect(page).toHaveURL(/#\/hilfe\?abschnitt=grafiken$/);
  const h = page.getByRole('heading', { level: 2, name: 'Interaktive Grafiken bedienen' });
  await expect(h).toBeFocused();
  await expect(h).toBeInViewport();

  // Hauptnavigation markiert die Hilfe
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Hilfe' })).toHaveAttribute('aria-current', 'page');

  // Links aus der Hilfe führen in die App
  await page.locator('#hilfe-start').getByRole('link', { name: 'Lernplan' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lernplan' })).toBeVisible();
});
