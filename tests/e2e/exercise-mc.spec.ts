import { expectAccessible } from './a11y';
import { expect, test } from './fixtures';

test('Übung mit Multiple Choice: sofortige Auswertung je Teilaufgabe, falsch zeigt die richtige Option', async ({ page }) => {
  await page.goto('/#/uebungen/DEMO01-IDU11');
  const mc = page.getByRole('region', { name: 'Multiple Choice' });
  await expect(mc.getByText('a) Welches Gerät liest Rahmen?')).toBeVisible();
  await expect(page.getByLabel('Deine Antwort')).toBeVisible();
  await expectAccessible(page, 'Übung mit Multiple Choice');

  // a) falsch: rot, richtige Option markiert, Status versucht
  const a = mc.getByRole('group', { name: 'a) Welches Gerät liest Rahmen?' });
  await a.getByRole('button', { name: /Der Router/ }).click();
  await expect(a.getByRole('button', { name: /Der Router/ })).toHaveClass(/wrong/);
  await expect(a.getByRole('button', { name: /Der Switch/ })).toHaveClass(/right/);
  await expect(mc.getByText('Falsch. Richtig ist B: Der Switch')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Versucht' })).toBeChecked();
  // gesperrt nach der Antwort
  await expect(a.getByRole('button', { name: /DNS-Server/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(a.getByRole('button', { name: /DNS-Server/ })).toHaveClass(/muted/);
  await expectAccessible(page, 'Übung mit falscher MC-Antwort');

  // Nochmal, dann a) und b) richtig → gelöst
  await mc.getByRole('button', { name: 'Nochmal' }).click();
  await a.getByRole('button', { name: /Der Switch/ }).click();
  await expect(mc.getByText('Richtig.')).toBeVisible();
  const b = mc.getByRole('group', { name: 'b) Welches Gerät liest Pakete?' });
  await b.getByRole('button', { name: /Der Router/ }).click();
  await expect(mc.locator('.ex-mc-score')).toHaveText('2 von 2 richtig');
  await expect(page.getByRole('radio', { name: 'Gelöst' })).toBeChecked();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');

  // Stand bleibt nach Neuladen erhalten
  await page.reload();
  await expect(page.getByRole('region', { name: 'Multiple Choice' }).locator('.ex-mc-score')).toHaveText('2 von 2 richtig');
});

test('Einsendeaufgabe ohne Musterlösung hat Multiple Choice mit Abschnittsverweis', async ({ page }) => {
  await page.goto('/#/uebungen/DEMO01-EA1');
  const mc = page.getByRole('region', { name: 'Multiple Choice' });
  await mc.getByRole('button', { name: /Die DMZ/ }).click();
  await expect(mc.getByText('Richtig.')).toBeVisible();
  await expect(mc.getByText('Im Heft: Abschnitt 2.1')).toBeVisible();
});
