import { useTheme } from '../theme';

function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M20 13A8 8 0 1 1 11 4a6.5 6.5 0 0 0 9 9z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

/** Sidebar-Umschalter: zeigt das aktive Theme und stellt explizit Hell/Dunkel um. */
export function ThemeToggle() {
  const { applied, setMode } = useTheme();
  const dark = applied === 'dark';
  return (
    <button
      type="button"
      className="theme-toggle"
      data-testid="theme-toggle"
      aria-pressed={dark}
      aria-label={dark ? 'Dunkelmodus ist an. Zum Hellmodus wechseln.' : 'Hellmodus ist an. Zum Dunkelmodus wechseln.'}
      onClick={() => setMode(dark ? 'light' : 'dark')}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
      <span>{dark ? 'Hellmodus' : 'Dunkelmodus'}</span>
    </button>
  );
}
