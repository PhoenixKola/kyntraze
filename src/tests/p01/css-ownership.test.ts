import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// A mode's stylesheet must not open with a selector made only of classes another mode (or the shell) also renders.
const SRC = join(process.cwd(), 'src');
const MODES = ['tactics', 'legends', 'convergence', 'beasts', 'arena'];
const ALLOW = new Set<string>([
  'arena/arena-screens.css|.ar-boot',
  'arena/arena-screens.css|.ar-boot > div',
  'tactics/tactics.css|.empty',
]);

const files: string[] = [];
(function walk(d: string) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (n !== 'tests') walk(p); } else files.push(p); } })(SRC);
const rel = (p: string) => relative(SRC, p).replace(/\\/g, '/');
const modeOf = (r: string) => MODES.find(m => r.startsWith(`${m}/`)) ?? 'shell';

function usedClasses() {
  const used = new Map<string, Set<string>>();
  const add = (tok: string, m: string) => { if (!used.has(tok)) used.set(tok, new Set()); used.get(tok)!.add(m); };
  for (const f of files.filter(f => /\.tsx?$/.test(f))) {
    const m = modeOf(rel(f)), t = readFileSync(f, 'utf8');
    for (const s of t.matchAll(/(?:className|class)=?\s*[:=]?\s*[{(]?\s*[`'"]([^`'"]+)[`'"]/g)) for (const tok of s[1].split(/[\s${}]+/)) if (/^[a-z][\w-]*$/i.test(tok)) add(tok, m);
    for (const s of t.matchAll(/['"`]([a-z][a-z0-9]*-[\w-]+)['"`]/g)) add(s[1], m);
  }
  return used;
}

function selectors(css: string) {
  const out: string[] = []; const stack: string[] = []; let buf = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') { const s = buf.trim(); stack.push(s); if (!s.startsWith('@') && !stack.slice(0, -1).some(x => /keyframes|font-face/.test(x))) out.push(s); buf = ''; }
    else if (ch === '}') { stack.pop(); buf = ''; } else if (ch === ';') buf = ''; else buf += ch;
  }
  return out.flatMap(s => s.split(',')).map(s => s.trim().replace(/\s+/g, ' '));
}

describe('P01 CSS ownership', () => {
  const used = usedClasses();
  const hits: string[] = [];
  for (const f of files.filter(f => f.endsWith('.css'))) {
    const r = rel(f), m = modeOf(r); if (m === 'shell') continue;
    for (const sel of selectors(readFileSync(f, 'utf8'))) {
      const first = sel.split(/\s+|>|\+|~/).find(Boolean) ?? ''; if (/^(html|:root|body)/.test(first)) continue;
      const cls = [...first.matchAll(/\.([\w-]+)/g)].map(x => x[1]); if (!cls.length) continue;
      if (cls.every(c => [...(used.get(c) ?? [])].some(o => o !== m))) hits.push(`${r}|${sel}`);
    }
  }
  it('no mode stylesheet targets classes that belong to another mode', () => { expect(hits.filter(h => !ALLOW.has(h))).toEqual([]); });
  it('every allowlisted exception is still real', () => { expect([...ALLOW].filter(a => !hits.includes(a))).toEqual([]); });
});
