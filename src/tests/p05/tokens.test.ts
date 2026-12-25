import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flat } from '../sourceText';

const SRC = join(process.cwd(), 'src');
const tokens = readFileSync(join(SRC, 'ui/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const files: string[] = [];
(function walk(d: string) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(css|tsx?)$/.test(n)) files.push(p);
  }
})(SRC);

describe('P05 shared design tokens', () => {
  it('live on the app root and portal layers, never on :root / html / body', () => {
    expect(tokens).not.toMatch(/:root|(^|[\s,])(html|body)\s*[{,]/m);
    expect(flat(tokens)).toMatch(/(^|\} | )\.app, \.ts-list, \.kb-fault, \.kz-layer, \.kz-scrim \{/);
  });
  it('every --kz-* token used in src is defined in tokens.css or themes.css, and every game theme sets the same ones', () => {
    const themes = readFileSync(join(SRC, 'ui/themes.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
      keys = (block: string) => [...block.matchAll(/(--kz-[\w-]+)\s*:/g)].map(m => m[1]).sort();
    const base = keys(/\[data-game\] \{([\s\S]*?)\}/.exec(themes)![1]);
    for (const g of ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena']) {
      const own = keys(new RegExp(`\\[data-game="${g}"\\] \\{([\\s\\S]*?)\\}`).exec(themes)![1]);
      expect(
        own.filter(k => !base.includes(k)),
        g,
      ).toEqual([]);
      expect(own, g).toEqual(
        expect.arrayContaining(['--kz-font-title', '--kz-theme', '--kz-theme-hi', '--kz-panel', '--kz-line', '--kz-corner']),
      );
    }
    const defined = new Set([...`${tokens}${themes}`.matchAll(/(--kz-[\w-]+)\s*:/g)].map(m => m[1]));
    const used = new Set(files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/var\((--kz-[\w-]+)/g)].map(m => m[1])));
    expect([...used].filter(t => !defined.has(t))).toEqual([]);
  });
});
