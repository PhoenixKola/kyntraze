import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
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

const game = walk('src')
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => !f.startsWith('src/tests/'));
const STYLED_ROOTS = [
  'src/app/App.tsx',
  'src/arena/ui/ArenaRoot.tsx',
  'src/beasts/ui/BeastsRoot.tsx',
  'src/convergence/ui/ConvergenceRoot.tsx',
  'src/legends/ui/LegendsRoot.tsx',
  'src/tactics/ui/TacticsRoot.tsx',
];
/** the files a file needs while it loads: type-only imports vanish in the build and lazy import() runs later */
const runtimeImports = (file: string, all: ReadonlySet<string>): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/^(?:import|export) (?!type\b)(?:([^;'"]*?) from )?'(\.[^']+)';/gm)].flatMap(([, names, to]) => {
    const list = /^\{([\s\S]*)\}$/
      .exec(names ?? '')?.[1]
      .split(',')
      .map(n => n.trim())
      .filter(Boolean);
    if (list?.length && list.every(n => n.startsWith('type '))) return [];
    const base = posix.join(posix.dirname(file), to);
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].filter(p => all.has(p));
  });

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

  /* Long-line ratchet: no TypeScript line over 500 characters, and the count of lines over 400 may only go down (lower LONG_400 when it does). */
  const LONG_400 = 2;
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
          if (n > 500) huge.push(`${f}:${i + 1} (${n})`);
        });
    }
    expect(huge).toEqual([]);
    expect(long).toBeLessThanOrEqual(LONG_400);
  }, 30_000);

  /* A file is one topic. When one reaches the limit, move a topic out; raising the limit is not the fix. */
  const FILE_MAX = 1000;
  it('no game source or stylesheet grows past the size of one topic', () => {
    const big = game
      .filter(f => /\.(tsx?|css)$/.test(f))
      .map(f => [f, readFileSync(f, 'utf8').split('\n').length - 1] as const)
      .filter(([, n]) => n > FILE_MAX);
    expect(big).toEqual([]);
  });

  it('every animation a stylesheet plays exists', () => {
    const css = walk('src')
        .filter(f => f.endsWith('.css'))
        .map(f => [f, readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')] as const),
      made = new Set(css.flatMap(([, s]) => [...s.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1])));
    // values in brackets, from the inside out: calc((1 - var(--d)) * 1s)
    const bare = (v: string): string => (v.includes('(') ? bare(v.replace(/[\w-]*\([^()]*\)/g, ' ')) : v);
    const word =
      /^(?:ease(?:-in|-out|-in-out)?|linear|step-(?:start|end)|infinite|alternate(?:-reverse)?|reverse|normal|both|forwards|backwards|none|paused|running|inherit|initial|unset|!important|[\d.].*|-[\d.].*)$/;
    const lost = css.flatMap(([f, s]) =>
      [...s.matchAll(/[\s;{]animation(?:-name)?:([^;}]+)/g)].flatMap(m =>
        bare(m[1])
          .split(/[\s,]+/)
          .filter(w => w && !word.test(w) && !made.has(w))
          .map(w => `${f}: ${w}`),
      ),
    );
    expect(lost).toEqual([]);
  });
  it('no two source files need each other to load', () => {
    const files = new Set(game.filter(f => /\.tsx?$/.test(f))),
      graph = new Map([...files].map(f => [f, runtimeImports(f, files)]));
    const state = new Map<string, 'open' | 'done'>(),
      loops: string[] = [];
    const visit = (f: string, path: string[]) => {
      if (state.get(f) === 'done') return;
      if (state.get(f) === 'open') {
        loops.push([...path.slice(path.indexOf(f)), f].join(' -> '));
        return;
      }
      state.set(f, 'open');
      for (const to of graph.get(f)!) visit(to, [...path, f]);
      state.set(f, 'done');
    };
    for (const f of files) visit(f, []);
    expect(files.size).toBeGreaterThan(500);
    expect(loops).toEqual([]);
  });

  it('every part of the app loads its ordered style list before anything else', () => {
    for (const root of STYLED_ROOTS) {
      const first = /^import .*$/m.exec(readFileSync(root, 'utf8'))![0];
      expect(first, root).toMatch(/^import '\.{1,2}\/styles';$/);
    }
  });
});
