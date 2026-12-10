import { describe, expect, it } from 'vitest';
import { moveDir, type MoveDeps } from '../../src/server/fs-retry.js';

const err = (code: string) => Object.assign(new Error(code), { code });

function deps(fails: string[]): MoveDeps & { calls: string[]; slept: number } {
  let t = 0;
  const d = {
    calls: [] as string[],
    slept: 0,
    rename: (a: string, b: string) => {
      d.calls.push(`rename ${a}>${b}`);
      const next = fails.shift();
      if (next) throw err(next);
    },
    copyDir: (a: string, b: string) => void d.calls.push(`copy ${a}>${b}`),
    remove: (p: string) => void d.calls.push(`remove ${p}`),
    sleep: (ms: number) => {
      d.slept += ms;
      t += ms;
    },
    now: () => t,
  };
  return d;
}

describe('moveDir (Windows: Virenscanner hält frische Dateien kurz offen)', () => {
  it('benennt ohne Fehler direkt um', () => {
    const d = deps([]);
    moveDir('a', 'b', d);
    expect(d.calls).toEqual(['rename a>b']);
  });

  it('wiederholt bei EPERM, EACCES und EBUSY, bis das Umbenennen klappt', () => {
    const d = deps(['EPERM', 'EACCES', 'EBUSY']);
    moveDir('a', 'b', d);
    expect(d.calls).toEqual(['rename a>b', 'rename a>b', 'rename a>b', 'rename a>b']);
    expect(d.slept).toBeGreaterThan(0);
  });

  it('weicht nach Ablauf der Wartezeit auf Kopieren und Löschen aus', () => {
    const d = deps(Array(1000).fill('EPERM'));
    moveDir('a', 'b', d, 2000);
    expect(d.calls.slice(-2)).toEqual(['copy a>b', 'remove a']);
    expect(d.slept).toBeGreaterThanOrEqual(2000);
  });

  it('reicht andere Fehler sofort weiter', () => {
    const d = deps(['ENOENT']);
    expect(() => moveDir('a', 'b', d)).toThrow('ENOENT');
    expect(d.calls).toEqual(['rename a>b']);
  });
});
