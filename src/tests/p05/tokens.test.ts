import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(process.cwd(), 'src');
const tokens = readFileSync(join(SRC, 'ui/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const files: string[] = [];
(function walk(d: string) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(css|tsx?)$/.test(n)) files.push(p); } })(SRC);

describe('P05 shared design tokens', () => {
  it('live on the app root and portal layers, never on :root / html / body', () => {
    expect(tokens).not.toMatch(/:root|(^|[\s,])(html|body)\s*[{,]/m);
    expect(tokens).toMatch(/^\.app, \.ts-list, \.kb-fault \{/m);
  });
  it('every --kz-* token used in src is defined once in tokens.css', () => {
    const defined = new Set([...tokens.matchAll(/(--kz-[\w-]+)\s*:/g)].map(m => m[1]));
    const used = new Set(files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/var\((--kz-[\w-]+)/g)].map(m => m[1])));
    expect([...used].filter(t => !defined.has(t))).toEqual([]);
  });
});
