import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { expectAccessible } from './a11y';

const gen = JSON.parse(readFileSync('tests/fixtures/generated/DEMO01-K1.json', 'utf8'));

test('Wiederholung: Fehlerkorb und Karteikasten mit Übungsfragen', async ({ page }) => {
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

  // Übersicht: 4 Übungsfragen aus K1 im Karteikasten fällig, 1 Frage im Fehlerkorb
  await page.goto('/');
  await expect(page.getByTestId('mistake-count')).toHaveText('1 Frage');
  await expect(page.getByTestId('due-cards')).toHaveText('4');
  await page.getByRole('link', { name: 'Wiederholungsrunde starten' }).click();

  // Runde 1: Fehlerkorb-Frage (Kernthema) zuerst, dann die vier Karteikarten
  await expect(page.getByRole('heading', { level: 1, name: 'Frage 1 von 5' })).toBeVisible();
  await expectAccessible(page, 'Wiederholung Frage');
  await page.getByLabel('Switch', { exact: true }).check();
  await page.getByRole('button', { name: 'Antwort prüfen' }).click();
  await expect(page.getByText('Richtig.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();

  const card = page.getByRole('region', { name: 'Karteikarte' });
  const next = page.getByRole('button', { name: 'Weiter', exact: true });
  await expect(page.getByRole('heading', { level: 1, name: 'Karte 2 von 5' })).toBeVisible();
  await expect(card.getByText('a) Welches Gerät liest Rahmen?')).toBeVisible();
  await expect(next).toBeDisabled();
  await card.getByRole('button', { name: /Der Switch/ }).click();
  await expect(card.getByText('Richtig.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Nochmal' })).toHaveCount(0);
  await expectAccessible(page, 'Wiederholung Karteikarte');
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Karte 3 von 5' })).toBeVisible();
  await card.getByRole('button', { name: /Der Router/ }).click();
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Karte 4 von 5' })).toBeVisible();
  await card.getByRole('button', { name: /Broadcast-Domänen/ }).click();
  await next.click();
  // Zuordnung mit einem Fehler → zurück in Fach 1
  await expect(page.getByRole('heading', { level: 1, name: 'Karte 5 von 5' })).toBeVisible();
  await card.getByLabel('Switch').selectOption('Schicht 3 (Pakete)');
  await card.getByLabel('Router').selectOption('Schicht 3 (Pakete)');
  await card.getByLabel('Bridge').selectOption('Schicht 2 (Rahmen)');
  await expect(card.getByText('2 von 3 richtig zugeordnet.')).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Runde beendet' })).toBeVisible();
  await expect(page.getByText('3 von 4 Karten richtig. 1 von 1 Fragen richtig. Im Fehlerkorb liegt 1 Frage.')).toBeVisible();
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
  await expect(page.locator('.leitner-box').nth(2).locator('.leitner-count')).toHaveText('3');
  await expectAccessible(page, 'Wiederholung leer');
});

test('Wiederholung: falsch beantwortete Übungen mit Links zu Übung und Abschnitt', async ({ page }) => {
  await page.goto('/#/wiederholung');
  await expect(page.getByText('Keine. Übungen mit falscher Selbsttest-Antwort')).toBeVisible();

  // a) falsch, b) richtig beantworten
  await page.goto('/#/uebungen/DEMO01-IDU11');
  const mc = page.getByRole('region', { name: 'Selbsttest' });
  await mc.getByRole('group', { name: 'a) Welches Gerät liest Rahmen?' }).getByRole('button', { name: /Der Router/ }).click();
  await mc.getByRole('group', { name: 'b) Welches Gerät liest Pakete?' }).getByRole('button', { name: /Der Router/ }).click();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');

  await page.goto('/#/wiederholung');
  const failed = page.getByRole('region', { name: 'Falsch beantwortete Übungen' });
  await expect(failed.getByTestId('failed-count')).toContainText('1 Übung mit falscher Antwort');
  await expect(failed.getByText('a) Welches Gerät liest Rahmen?')).toBeVisible();
  await expect(failed.getByText('Richtig: B: Der Switch')).toBeVisible();
  await expect(failed.getByText('b) Welches Gerät liest Pakete?')).toHaveCount(0);
  await expectAccessible(page, 'Wiederholung mit Fehlerliste');

  // Nachlesen springt in den Studientext zum Abschnitt der Übung
  const readUp = failed.getByRole('link', { name: /^Nachlesen: Abschnitt/ });
  await expect(readUp).toHaveAttribute('href', /ansicht=text&abschnitt=/);
  await readUp.click();
  await expect(page.getByRole('tab', { name: 'Studientext' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.text-heading:focus')).toBeVisible();

  // Zur Übung, dort per „Nochmal“ richtig beantworten → Liste leer
  await page.goto('/#/wiederholung');
  await failed.getByRole('link', { name: 'Zur Übung mit Lösung' }).click();
  await expect(page).toHaveURL(/uebungen\/DEMO01-IDU11/);
  await mc.getByRole('button', { name: 'Nochmal' }).first().click();
  await mc.getByRole('group', { name: 'a) Welches Gerät liest Rahmen?' }).getByRole('button', { name: /Der Switch/ }).click();
  await expect(page.locator('.save-state')).toHaveText('Gespeichert');
  await page.goto('/#/wiederholung');
  await expect(page.getByText('Keine. Übungen mit falscher Selbsttest-Antwort')).toBeVisible();
});
