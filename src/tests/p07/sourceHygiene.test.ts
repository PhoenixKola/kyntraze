import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/* P07: a script once wrote regex word boundaries as raw backspace bytes, which silently broke the Legends duel log's side detection
   (every "You …" line drew as a centred system line) and a card keyword rule. No source file may carry a C0 control character other
   than tab, line feed and carriage return. */
const ROOTS = ['src', 'e2e', 'scripts', 'server'],
  EXT = /\.(ts|tsx|js|mjs|css|py|json|html|sh)$/;
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap(e => {
    const p = join(d, e.name);
    return e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(p)) : EXT.test(e.name) ? [p] : [];
  });
const stray = (b: Buffer) => {
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c < 0x20 && c !== 9 && c !== 10 && c !== 13) return i;
  }
  return -1;
}; // raw bytes: UTF-8 continuation bytes are never below 0x80

describe('source hygiene (P07)', () => {
  it('no source file contains a stray control character', () => {
    const bad: string[] = [];
    for (const r of ROOTS) {
      let files: string[] = [];
      try {
        files = walk(r);
      } catch {
        continue;
      }
      for (const f of files) {
        const b = readFileSync(f),
          i = stray(b);
        if (i >= 0) bad.push(`${f}:${b.subarray(0, i).toString('utf8').split('\n').length} U+${b[i].toString(16).padStart(4, '0')}`);
      }
    }
    expect(bad).toEqual([]);
  }, 30_000); // reads every source file: generous under a loaded parallel run

  /* Long-line ratchet: no TypeScript line over 1000 characters, and the count of lines over 400 may only go down (lower LONG_400 when it does). */
  const LONG_400 = 13;
  it('source lines stay readable', () => {
    const huge: string[] = [];
    let long = 0;
    for (const f of walk('src')) {
      if (!/\.tsx?$/.test(f)) continue;
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((l, i) => {
          const n = l.replace(/\r$/, '').length;
          if (n > 400) long++;
          if (n > 1000) huge.push(`${f}:${i + 1} (${n})`);
        });
    }
    expect(huge).toEqual([]);
    expect(long).toBeLessThanOrEqual(LONG_400);
  }, 30_000);
});
