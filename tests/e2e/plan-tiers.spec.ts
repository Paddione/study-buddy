import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { planTiers, type PlanTier } from '../../src/planner/planner';
import { expectAccessible } from './a11y';

const NAMES: Record<PlanTier, string> = { mindest: 'Mindestplan', ausreichend: 'Ausreichender Plan', voll: 'Vollumfänglicher Plan' };

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Budget (0,1-h-Schritte) mitten im Bereich, in dem der Planer die Stufe wählt. */
function budgetFor(tier: PlanTier, examDate: string): number {
  const manifest = JSON.parse(readFileSync('tests/.tmp/data/demo/manifest.json', 'utf8'));
  const exercises: { chapterId: string | null; kind: string }[] = JSON.parse(readFileSync('tests/.tmp/data/demo/exercises.json', 'utf8'));
  const chapters = manifest.chapters.map((c: { id: string }) => ({ ...c, selfcheckCount: exercises.filter((e) => e.chapterId === c.id && e.kind === 'selfcheck').length }));
  const hits: number[] = [];
  for (let k = 10; k <= 800; k++) {
    const b = k / 10;
    try {
      if (planTiers({ today: isoInDays(0), examDate, hoursPerWeek: b, chapters, hasExam: true }).chosen === tier) hits.push(b);
    } catch {
      /* Budget zu klein */
    }
  }
  expect(hits.length, `kein Budget für ${tier}`).toBeGreaterThan(0);
  return hits[Math.floor(hits.length / 2)];
}

test('Planstufen: Ampel mit Text, Stundenbedarf und Stufenwechsel nach Budget', async ({ page }) => {
  const examDate = isoInDays(10);
  await page.goto('/#/plan');
  await page.getByLabel('Klausurdatum').fill(examDate);

  const choose = async (tier: PlanTier) => {
    await page.getByLabel('Stunden pro Woche').fill(String(budgetFor(tier, examDate)));
    await page.getByRole('button', { name: 'Plan speichern' }).click();
    const ladder = page.getByRole('list', { name: 'Planstufen' });
    await expect(ladder.locator('[aria-current="true"]')).toContainText(NAMES[tier]);
    await expect(ladder.locator('[aria-current="true"]')).toContainText('Dein Plan');
  };

  await choose('voll');
  const tiers = page.getByRole('list', { name: 'Planstufen' }).getByRole('listitem');
  await expect(tiers).toHaveCount(3);
  for (const [n, name] of Object.values(NAMES).entries()) {
    await expect(tiers.nth(n)).toContainText(name);
    await expect(tiers.nth(n)).toContainText(/\d.* gesamt, [\d,]+ h pro Woche/);
    await expect(tiers.nth(n).locator('svg.tier-symbol')).toHaveCount(1);
  }
  await expect(page.locator('.plan-exam').first()).toBeVisible();
  await expect(page.locator('.plan-summary')).toContainText('Vollumfänglicher Plan:');
  await expectAccessible(page, 'Lernplan Stufen');

  await choose('mindest');
  await expect(tiers.nth(2)).toContainText(/Fehlen [\d,]+ h pro Woche/);
  await expect(page.locator('.plan-exam')).toHaveCount(0);
  await expect(page.locator('.plan-summary')).toContainText('Mindestplan:');

  await choose('ausreichend');
  await expect(tiers.nth(0)).toContainText('Passt ins Budget');

  // Übersicht zeigt dieselbe Stufe
  await page.goto('/');
  const dash = page.getByRole('list', { name: 'Planstufen' });
  await expect(dash.locator('[aria-current="true"]')).toContainText('Ausreichender Plan');
  await expect(dash.getByRole('listitem')).toHaveCount(3);
  await expectAccessible(page, 'Übersicht Stufen');

  // Lesetempo: Annahme und Messwert in den Einstellungen
  await page.goto('/#/einstellungen');
  await expect(page.getByTestId('tempo-assumed')).toHaveText('1.000 Wörter/h');
  await expect(page.getByTestId('tempo-measured')).toContainText('noch offen');
  await page.getByLabel('Angenommenes Lesetempo (Wörter pro Stunde)').fill('2000');
  await page.getByRole('button', { name: 'Lesetempo speichern' }).click();
  await expect(page.getByTestId('tempo-effective')).toHaveText('2.000 Wörter/h, Annahme');
  await expectAccessible(page, 'Einstellungen Lerntempo');
});
