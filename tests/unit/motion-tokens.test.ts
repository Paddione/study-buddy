import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Inhalt des Blocks ab `start` bis zur passenden schließenden Klammer. */
function block(src: string, start: number): { body: string; end: number } {
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return { body: src.slice(open + 1, i), end: i + 1 };
  }
  throw new Error('unbalancierte Klammern in styles.css');
}

/** styles.css ohne den Block für reduzierte Bewegung (der setzt bewusst `none`). */
function withoutReducedMotion(src: string): string {
  const at = src.indexOf('@media (prefers-reduced-motion: reduce)');
  if (at < 0) return src;
  return src.slice(0, at) + src.slice(block(src, at).end);
}

const ms = (v: string) => (v.trim().endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000);

function rootTokens(): Record<string, string> {
  const at = css.indexOf(':root');
  const out: Record<string, string> = {};
  for (const m of block(css, at).body.matchAll(/(--motion-[\w-]+|--ease-[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

describe('Motion-Tokens', () => {
  it('stehen in :root und liegen im ruhig-lebendigen Rahmen', () => {
    const t = rootTokens();
    for (const name of ['--motion-fast', '--motion-base', '--motion-slow', '--motion-celebrate', '--ease-out', '--ease-spring']) expect(t, name).toHaveProperty(name);
    for (const name of ['--motion-fast', '--motion-base', '--motion-slow']) {
      expect(ms(t[name]), name).toBeGreaterThanOrEqual(150);
      expect(ms(t[name]), name).toBeLessThanOrEqual(400);
    }
    expect(ms(t['--motion-celebrate'])).toBeLessThanOrEqual(900);
  });

  it('jede transition und animation nutzt Tokens statt fester Zeiten', () => {
    const src = withoutReducedMotion(css);
    const decls = [...src.matchAll(/(?:^|[;{\s])((?:transition|animation)(?:-duration|-delay)?)\s*:\s*([^;}]+)/g)];
    expect(decls.length).toBeGreaterThan(5);
    for (const [, prop, value] of decls) {
      const raw = value.replace(/var\([^)]*\)/g, '').replace(/calc\([^)]*\)/g, '');
      // Erlaubt ist nur 0s (diskretes Umschalten), alle anderen Zeiten kommen aus var(--motion-*).
      const times = raw.match(/\b\d*\.?\d+m?s\b/g) ?? [];
      expect(times.filter((x) => ms(x) !== 0), `${prop}: ${value}`).toEqual([]);
      if (prop === 'transition' || prop === 'animation') expect(value, `${prop}: ${value}`).toMatch(/var\(--motion-|^none$/);
    }
  });

  it('Übergänge animieren nur transform, opacity und visibility', () => {
    const src = withoutReducedMotion(css);
    for (const [, value] of src.matchAll(/(?:^|[;{\s])transition(?:-property)?\s*:\s*([^;}]+)/g)) {
      for (const part of value.split(',')) {
        const prop = part.trim().split(/\s+/)[0];
        expect(['transform', 'opacity', 'visibility', 'none'], `transition: ${value}`).toContain(prop);
      }
    }
  });

  it('Keyframes animieren nur transform und opacity', () => {
    for (const m of css.matchAll(/@keyframes\s+([\w-]+)/g)) {
      const { body } = block(css, m.index!);
      const props = [...body.matchAll(/([\w-]+)\s*:/g)].map((x) => x[1]);
      for (const p of props) expect(['transform', 'opacity'], `@keyframes ${m[1]}`).toContain(p);
    }
  });
});
