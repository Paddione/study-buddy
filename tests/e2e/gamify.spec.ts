import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));

test('Gamification: Combo, XP, Level, Badge, HUD, Übung und Wiederholung', async ({ page }) => {
  // Start: Level 1, nichts freigeschaltet, Avatar auf der ersten Station
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Netze zum Anfassen' })).toBeVisible();
  await expect(page.getByTestId('hud-level')).toHaveText('Level 1');
  await expect(page.getByTestId('hud-daily')).toHaveText('Tagesziel 0/100 XP');
  await expect(page.getByTestId('hero-level')).toHaveText('Level 1 · Lehrling');
  await expect(page.locator('[data-testid="badge-erster-sieg"]')).not.toHaveClass(/is-unlocked/);
  await expect(page.locator('.hop-avatar').first()).toBeVisible();
  await expectAccessible(page, 'Übersicht mit Gamification');

  // Kapitelquiz komplett richtig: Combo wächst, XP-Pops je Antwort
  await page.goto('/#/kapitel/DEMO01-K1');
  await page.getByRole('link', { name: /Wissensabfrage starten/ }).click();
  for (const [n, q] of gen.quiz.entries()) {
    await expect(page.getByRole('heading', { level: 1, name: `Frage ${n + 1} von ${gen.quiz.length}` })).toBeVisible();
    if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await expect(page.getByText('Richtig.', { exact: true })).toBeVisible();
    if (n === 0) {
      await expect(page.getByTestId('feedback-xp')).toHaveText('+10 XP');
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
      await expectAccessible(page, 'Quiz mit XP-Rückmeldung');
    }
    if (n === 1) await expect(page.getByTestId('quiz-combo')).toContainText('Serie ×2');
    if (n === 2) await expect(page.getByTestId('feedback-xp')).toHaveText('+20 XP · Combo ×2');
    await page.getByRole('button', { name: n + 1 < gen.quiz.length ? 'Nächste Frage' : 'Abfrage abschließen' }).click();
  }

  // Abschluss: Session-XP (10+10+20+20+30+30+30+30), persistente XP 130 = Level 2, Badge-Toast
  await expect(page.getByRole('heading', { level: 1, name: 'Kapitel bestanden' })).toBeVisible();
  await expect(page.getByTestId('quiz-session-xp')).toHaveText('+180 XP in dieser Abfrage');
  await expect(page.getByTestId('quiz-total-xp')).toHaveText('130 XP gesamt · Level 2 (Schüler)');
  await expect(page.getByTestId('level-up')).toContainText('Neues Level: 2');
  await expect(page.getByTestId('badge-toast').filter({ hasText: 'Erster Sieg' }).first()).toBeVisible();

  // Übersicht und HUD zeigen den neuen Stand, Badge-Regal ist freigeschaltet
  await page.goto('/');
  await expect(page.getByTestId('hud-level')).toHaveText('Level 2');
  await expect(page.getByTestId('hud-xp')).toHaveText('130 XP');
  await expect(page.getByTestId('hud-streak')).toContainText('1 Tag', { useInnerText: true });
  await expect(page.getByTestId('hero-daily')).toHaveText('Tagesziel: 130 von 100 XP heute · Tagesziel erreicht!');
  await expect(page.locator('[data-testid="badge-erster-sieg"]')).toHaveClass(/is-unlocked/);
  await expect(page.getByTestId('badge-count')).toHaveText('3 von 13 freigeschaltet');
  await expectAccessible(page, 'Übersicht nach Bestanden');

  // Übung gelöst: +15 XP direkt an der Karte und im HUD
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Übungen' }).click();
  await page.getByLabel('Art').selectOption('selfcheck');
  await page.getByRole('link', { name: /DEMO01 Selbstüberprüfung 2\.1/ }).click();
  await page.getByLabel('Deine Antwort').fill('Die Standardregel verwirft ihn.');
  await page.getByRole('button', { name: 'Musterlösung zeigen' }).click();
  await page.getByRole('radio', { name: 'Gelöst' }).check();
  await expect(page.getByTestId('exercise-xp')).toHaveText('+15 XP – Übung gelöst!');
  await expect(page.getByTestId('hud-xp')).toHaveText('145 XP');

  // Wiederholungsrunde: Serien-Chip und Runden-XP, Abschluss mit XP-Zeile
  await page.goto('/#/wiederholung?runde=1');
  await expect(page.getByRole('heading', { level: 1, name: /Karte 1 von 4/ })).toBeVisible();
  const card = page.getByRole('region', { name: 'Karteikarte' });
  const next = page.getByRole('button', { name: 'Weiter', exact: true });
  await card.getByRole('button', { name: /Der Switch/ }).click();
  await next.click();
  await card.getByRole('button', { name: /Der Router/ }).click();
  await next.click();
  await expect(page.getByTestId('review-combo')).toContainText('Serie ×2');
  await expect(page.getByTestId('review-xp')).toHaveText('+10 XP in dieser Runde');
  await card.getByRole('button', { name: /Broadcast-Domänen/ }).click();
  await next.click();
  await card.getByLabel('Switch').selectOption('Schicht 3 (Pakete)');
  await card.getByLabel('Router').selectOption('Schicht 3 (Pakete)');
  await card.getByLabel('Bridge').selectOption('Schicht 2 (Rahmen)');
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Runde beendet' })).toBeVisible();
  await expect(page.getByText('+15 XP in dieser Runde.')).toBeVisible();
  await expectAccessible(page, 'Wiederholung mit XP');

  // Übererfüllung: 160 XP heute (130 Quiz + 15 Übung + 15 Karten) → Extra-Meile, Bonus in der Gesamt-XP
  await page.goto('/');
  await expect(page.getByTestId('hero-daily')).toHaveText('Tagesziel: 160 von 100 XP heute · Extra-Meile!');
  await expect(page.getByTestId('hud-daily')).toContainText('Extra-Meile');
  await expect(page.getByTestId('hud-xp')).toHaveText('170 XP');
  await expect(page.getByTestId('badge-count')).toHaveText('4 von 13 freigeschaltet');

  // Tagesziel in den Einstellungen ändern: HUD folgt dem neuen Ziel
  await page.goto('/#/einstellungen');
  await page.getByLabel('Tagesziel (XP pro Tag)').selectOption('200');
  await page.getByRole('button', { name: 'Tagesziel speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Tagesziel gespeichert.' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('hud-daily')).toHaveText(/Tagesziel 1\d\d\/200 XP/);
});

test.describe('reduzierte Bewegung', () => {
  test.use({ reducedMotion: 'reduce' });

  test('Gamification ohne Animationen: XP-Text bleibt, nichts läuft', async ({ page }) => {
    await page.goto('/#/kapitel/DEMO01-K1');
    await page.getByRole('link', { name: /Wissensabfrage starten/ }).click();
    const q = gen.quiz[0];
    if (q.type === 'mc') for (const c of q.correct) await page.getByLabel(q.options[c], { exact: true }).check();
    else await page.getByLabel(q.question).fill(q.accepted[0]);
    await page.getByRole('button', { name: 'Antwort prüfen' }).click();
    await expect(page.getByTestId('feedback-xp')).toHaveText('+10 XP');
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
    expect(running).toBe(0);
  });
});
