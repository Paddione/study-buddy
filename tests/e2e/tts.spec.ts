import { expect, test } from './fixtures';
import { expectAccessible } from './a11y';

test.beforeEach(async ({ page }) => {
  // Deterministischer Web-Speech-API-Mock für Headless-Chromium (verfolgt speak/pause/resume/cancel)
  await page.addInitScript(() => {
    const calls: { op: string; text?: string; rate?: number; lang?: string }[] = [];
    (window as unknown as Record<string, unknown>).__ttsCalls = calls;
    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    // Die Audio-Fixture ist ~1 s lang und endet sonst vor dem Pause-Klick: Wiedergabe stummschalten
    Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: () => Promise.resolve() });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: () => undefined });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: MockUtterance, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ lang: 'de-DE', name: 'Deutsch Test', localService: true }],
        speak: (u: MockUtterance) => {
          calls.push({ op: 'speak', text: u.text, rate: u.rate, lang: u.lang });
        },
        pause: () => calls.push({ op: 'pause' }),
        resume: () => calls.push({ op: 'resume' }),
        cancel: () => calls.push({ op: 'cancel' }),
      },
    });
  });
});

test('Vorlesen: Audio-Priorität, Browser-TTS-Fallback, Tempowahl, Umschalten und A11y', async ({ page }) => {
  // 1. Kapitel-Erklärung: Zusammenfassung hat Audio-Fixture, Abschnitt 0 nutzt Browser-Stimme
  await page.goto('/#/kapitel/DEMO01-K1');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakete und Wege' })).toBeVisible();

  const summaryPlayer = page.locator('.read-aloud[data-tts-slot="exp:DEMO01-K1:summary"]');
  await expect(summaryPlayer).toHaveAttribute('data-tts-source', 'audio');
  await expect(summaryPlayer).toContainText('Audio');

  const sectionPlayer = page.locator('.read-aloud[data-tts-slot="exp:DEMO01-K1:s0"]');
  await expect(sectionPlayer).toHaveAttribute('data-tts-source', 'browser');
  await expect(sectionPlayer).toContainText('Browser-Stimme');

  // Audio abspielen, pausieren, Geschwindigkeit ändern, stoppen
  await summaryPlayer.getByRole('button', { name: 'Vorlesen: Zusammenfassung' }).click();
  await expect(summaryPlayer).toHaveClass(/is-active/);
  await expect(summaryPlayer.getByRole('button', { name: 'Pause: Zusammenfassung' })).toHaveAttribute('aria-pressed', 'true');
  await summaryPlayer.getByRole('combobox').selectOption('1.25');
  await summaryPlayer.getByRole('button', { name: 'Pause: Zusammenfassung' }).click();
  await expect(summaryPlayer.getByRole('button', { name: 'Weiter: Zusammenfassung' })).toBeVisible();

  // Startet ein zweiter Player (Browser-TTS), stoppt der erste automatisch
  await sectionPlayer.getByRole('button', { name: /Vorlesen: Rahmen außen/ }).click();
  await expect(summaryPlayer).not.toHaveClass(/is-active/);
  await expect(sectionPlayer).toHaveClass(/is-active/);

  const calls = await page.evaluate(() => (window as unknown as { __ttsCalls: { op: string; text?: string; rate?: number; lang?: string }[] }).__ttsCalls);
  expect(calls.some((c) => c.op === 'speak' && c.lang === 'de-DE' && c.rate === 1.25 && c.text?.includes('Rahmen außen'))).toBe(true);

  await sectionPlayer.getByRole('button', { name: /Pause: Rahmen außen/ }).click();
  await sectionPlayer.getByRole('button', { name: /Weiter: Rahmen außen/ }).click();
  await sectionPlayer.getByRole('button', { name: /Stopp: Rahmen außen/ }).click();
  await expect(sectionPlayer).not.toHaveClass(/is-active/);

  await expectAccessible(page, 'Kapitel Erklärung mit Vorlese-Buttons');

  // 2. Studientext: langer Abschnitt 1.1 bekommt Vorlese-Button
  await page.getByRole('tab', { name: 'Studientext' }).click();
  const studyPlayer = page.locator('.studytext .read-aloud').first();
  await expect(studyPlayer).toBeVisible();
  await expect(studyPlayer).toHaveAttribute('data-tts-source', 'browser');

  // 3. Übungen: lange Ausgangssituation bekommt Vorlese-Button
  await page.goto('/#/uebungen');
  await page.getByRole('link', { name: /Einsendeaufgabe Typ A 1/ }).click();
  await page.locator('.exercise-context summary').click();
  const ctxPlayer = page.locator('.exercise-context .read-aloud');
  await expect(ctxPlayer).toBeVisible();
  await expect(ctxPlayer).toHaveAttribute('data-tts-source', 'browser');

  // 4. Hilfe: Abschnitte bekommen Vorlese-Buttons
  await page.goto('/#/hilfe');
  const helpPlayer = page.locator('.help-section .read-aloud').first();
  await expect(helpPlayer).toBeVisible();
  await expect(helpPlayer).toHaveAttribute('data-tts-source', 'browser');
  await expectAccessible(page, 'Hilfe mit Vorlese-Buttons');
});
