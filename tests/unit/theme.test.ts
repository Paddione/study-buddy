import { describe, expect, it } from 'vitest';
import { loadThemeMode, normalizeThemeMode, resolveTheme } from '../../src/app/theme';

describe('Theme-Modus', () => {
  it('Automatisch folgt dem System', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
  });

  it('explizite Wahl gewinnt gegen das System', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('Normalize: gültige Werte bleiben, alles andere wird Automatisch', () => {
    expect(normalizeThemeMode('auto')).toBe('auto');
    expect(normalizeThemeMode('light')).toBe('light');
    expect(normalizeThemeMode('dark')).toBe('dark');
    expect(normalizeThemeMode('blue')).toBe('auto');
    expect(normalizeThemeMode('')).toBe('auto');
    expect(normalizeThemeMode(null)).toBe('auto');
    expect(normalizeThemeMode(undefined)).toBe('auto');
    expect(normalizeThemeMode(42)).toBe('auto');
  });

  it('ohne Speicher (Node) ist der Modus Automatisch', () => {
    expect(loadThemeMode()).toBe('auto');
  });
});
