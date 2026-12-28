import { useEffect, useState } from 'react';

/**
 * Theme: Modus `auto` folgt dem System, `light`/`dark` sind explizite Wahlen.
 * Gespeichert wird nur der Modus, geräteweit in localStorage — nie im Paket-Fortschritt.
 * Der Schlüssel steht auch als Literal im Inline-Script in index.html (vor dem ersten Rendern).
 */
export type ThemeMode = 'auto' | 'light' | 'dark';
export type AppliedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'study-buddy:theme';
export const THEME_EVENT = 'study-buddy:theme';

export function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto';
}

export function resolveTheme(mode: ThemeMode, systemDark: boolean): AppliedTheme {
  return mode === 'auto' ? (systemDark ? 'dark' : 'light') : mode;
}

function systemDark(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function loadThemeMode(): ThemeMode {
  try {
    return normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function applyTheme(mode: ThemeMode = loadThemeMode()): AppliedTheme {
  const applied = resolveTheme(mode, systemDark());
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = applied;
  return applied;
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // kein Speicherplatz verfügbar: Modus gilt nur für diese Sitzung
  }
  applyTheme(mode);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(THEME_EVENT));
}

/** Aktueller Modus + angewandtes Theme; folgt dem System live, solange der Modus `auto` ist. */
export function useTheme(): { mode: ThemeMode; applied: AppliedTheme; setMode: (m: ThemeMode) => void } {
  const [mode, setMode] = useState<ThemeMode>(() => loadThemeMode());
  const [applied, setApplied] = useState<AppliedTheme>(() => resolveTheme(loadThemeMode(), systemDark()));

  useEffect(() => {
    const sync = () => {
      const m = loadThemeMode();
      setMode(m);
      setApplied(applyTheme(m));
    };
    sync();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMedia = () => {
      if (loadThemeMode() === 'auto') sync();
    };
    window.addEventListener(THEME_EVENT, sync);
    mq.addEventListener('change', onMedia);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      mq.removeEventListener('change', onMedia);
    };
  }, []);

  return { mode, applied, setMode: saveThemeMode };
}
