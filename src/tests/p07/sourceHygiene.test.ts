import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/* P07: a script once wrote regex word boundaries as raw backspace bytes, which silently broke the Legends duel log's side detection
   (every "You …" line drew as a centred system line) and a card keyword rule. No source file may carry a C0 control character other
   than tab, line feed and carriage return. */
const ROOTS = ['src', 'e2e', 'scripts', 'server'], EXT = /\.(ts|tsx|js|mjs|css|py|json|html|sh)$/;
const walk = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' ? [] : walk(p)) : EXT.test(n) ? [p] : []; });

describe('source hygiene (P07)', () => {
  it('no source file contains a stray control character', () => {
    const bad: string[] = [];
    for (const r of ROOTS) { let files: string[] = []; try { files = walk(r); } catch { continue; }
      for (const f of files) { const s = readFileSync(f, 'utf8'); const m = /[\x00-\x08\x0b\x0c\x0e-\x1f]/.exec(s); if (m) bad.push(`${f}:${s.slice(0, m.index).split('\n').length} U+${m[0].charCodeAt(0).toString(16).padStart(4, '0')}`); } }
    expect(bad).toEqual([]);
  });
});
