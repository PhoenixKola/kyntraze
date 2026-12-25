import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// A mode's stylesheet may only style that mode: every rule must be anchored by a class that mode alone renders, and its leading compound must not be made only of classes another mode (or the shell) also renders.
const SRC = join(process.cwd(), 'src');
const MODES = ['tactics', 'legends', 'convergence', 'beasts', 'arena'];
const ALLOW = new Set<string>([]);

const files: string[] = [];
(function walk(d: string) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) {
      if (n !== 'tests') walk(p);
    } else files.push(p);
  }
})(SRC);
const rel = (p: string) => relative(SRC, p).replace(/\\/g, '/');
const modeOf = (r: string) => MODES.find(m => r.startsWith(`${m}/`)) ?? 'shell';
type Used = Map<string, Set<string>>;

function usedClasses(): Used {
  const used: Used = new Map();
  const add = (tok: string, m: string) => {
    if (!used.has(tok)) used.set(tok, new Set());
    used.get(tok)!.add(m);
  };
  for (const f of files.filter(f => /\.tsx?$/.test(f))) {
    const m = modeOf(rel(f)),
      t = readFileSync(f, 'utf8');
    for (const s of t.matchAll(/(?:className|class)=?\s*[:=]?\s*[{(]?\s*[`'"]([^`'"]+)[`'"]/g))
      for (const tok of s[1].split(/[\s${}]+/)) if (/^[a-z][\w-]*$/i.test(tok)) add(tok, m);
    for (const s of t.matchAll(/['"`]([a-z][a-z0-9]*-[\w-]+)['"`]/g)) add(s[1], m);
  }
  return used;
}

/** Top-level comma split that keeps :is(a, b) / :not(a, b) / [attr="a,b"] together. */
export function splitList(sel: string): string[] {
  const out: string[] = [];
  let depth = 0,
    quote = '',
    cur = '';
  for (const ch of sel) {
    if (quote) {
      if (ch === quote) quote = '';
      cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
}
/** Style-rule selectors, including those nested in @media / @supports / @layer / @container; keyframe steps and @font-face are not selectors. @import is reported as its own entry. */
export function selectors(css: string): string[] {
  const out: string[] = [];
  const stack: string[] = [];
  let buf = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') {
      const s = buf.trim();
      stack.push(s);
      if (!s.startsWith('@') && !stack.slice(0, -1).some(x => /^@(-\w+-)?(keyframes|font-face|property|page|counter-style)/.test(x)))
        out.push(...splitList(s));
      buf = '';
    } else if (ch === '}') {
      stack.pop();
      buf = '';
    } else if (ch === ';') {
      if (/^@import\b/.test(buf.trim())) out.push(buf.trim());
      buf = '';
    } else buf += ch;
  }
  return out;
}
/** Compounds of a complex selector (combinators dropped), with :not(...) removed: a negation never scopes a rule. */
function compounds(sel: string): string[] {
  const flat = sel.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');
  const out: string[] = [];
  let depth = 0,
    cur = '';
  for (const ch of flat) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
/** Class tokens, plus a class-prefix attribute ([class^="cv-"] / [class*=" cv-"]) as the token "^cv-". */
const classesIn = (s: string) => [
  ...[...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(x => x[1]),
  ...[...s.matchAll(/\[class[\^*]=["'] ?([a-z][\w]*-)["']\]/g)].map(x => `^${x[1]}`),
];
/** :is(a, b) / :where(a, b) scope only if every branch does. */
const anyBranchUnscoped = (sel: string, owned: (c: string) => boolean): boolean =>
  [...sel.matchAll(/:(?:is|where|matches)\(((?:[^()]|\([^()]*\))*)\)/g)].some(m => splitList(m[1]).some(b => !classesIn(b).some(owned)));
/** One reason per offending selector of a mode stylesheet, empty when it is clean. */
export function violations(css: string, mode: string, used: Used): string[] {
  const bad: string[] = [];
  const ownedClass = (c: string) => {
    const u = used.get(c);
    return !u || [...u].every(o => o === mode);
  };
  const prefixed = (c: string) => [...used.keys()].filter(k => k.startsWith(c.slice(1)));
  const owned = (c: string) => (c.startsWith('^') ? prefixed(c).length > 0 && prefixed(c).every(ownedClass) : ownedClass(c));
  const foreign = (c: string) => (c.startsWith('^') ? !owned(c) : [...(used.get(c) ?? [])].some(o => o !== mode));
  for (const sel of selectors(css)) {
    if (sel.startsWith('@import')) {
      bad.push(`${sel} | @import pulls unscoped CSS into the mode`);
      continue;
    }
    const parts = compounds(sel),
      lead = classesIn(parts[0] ?? '');
    const outside = parts.map(p => p.replace(/:(?:is|where|matches)\((?:[^()]|\([^()]*\))*\)/g, '')).flatMap(classesIn);
    if (!outside.some(owned) && (!/:(is|where|matches)\(/.test(sel) || anyBranchUnscoped(sel, owned)))
      bad.push(`${sel} | no class owned by ${mode}`);
    else if (lead.length && lead.every(foreign)) bad.push(`${sel} | leading compound only uses classes other modes render`);
  }
  return bad;
}

describe('P01 CSS ownership', () => {
  const used = usedClasses();
  const hits: string[] = [];
  for (const f of files.filter(f => f.endsWith('.css'))) {
    const r = rel(f),
      m = modeOf(r);
    if (m === 'shell') continue;
    for (const v of violations(readFileSync(f, 'utf8'), m, used)) hits.push(`${r}|${v}`);
  }
  it('no mode stylesheet styles anything outside its own mode', () => {
    expect(hits.filter(h => !ALLOW.has(h))).toEqual([]);
  });
  it('every allowlisted exception is still real', () => {
    expect([...ALLOW].filter(a => !hits.includes(a))).toEqual([]);
  });
});

describe('P01 CSS ownership guard catches violations', () => {
  const used: Used = new Map([
    ['lg-root', new Set(['legends'])],
    ['lg-card', new Set(['legends'])],
    ['slot', new Set(['shell', 'legends'])],
    ['portrait', new Set(['shell'])],
    ['btn', new Set(['shell', 'tactics'])],
  ]);
  const v = (css: string) => violations(css, 'legends', used);
  it.each([
    ['html { color: red }'],
    ['body, .lg-root { margin: 0 }'],
    [':root { --accent: red }'],
    ['* { box-sizing: border-box }'],
    ['button { font: inherit }'],
    ['h1 + p { margin: 0 }'],
    ['.slot { width: 10px }'],
    ['.portrait img { opacity: 1 }'],
    ['.slot .lg-card { top: 0 }'],
    ['@media (max-width: 600px) { .lg-root { a: b } .portrait { a: b } }'],
    ['@supports (display: grid) { @layer x { button { a: b } } }'],
    ['.lg-root, .btn { a: b }'],
    [':is(.lg-root, .portrait) { a: b }'],
    ['.portrait:not(.lg-root) { a: b }'],
    ['input[type="a,b"] { a: b }'],
    [':where([class^="sl"]) kbd { a: b }'],
    [':where([class*=" po"]) kbd { a: b }'],
    ["@import './global.css';"],
    ['@container side (min-width: 1px) { div { a: b } }'],
  ])('flags %s', css => {
    expect(v(css).length).toBeGreaterThan(0);
  });
  it.each([
    ['.lg-root button { a: b }'],
    ['.lg-root > .slot { a: b }'],
    ['.lg-card:hover { a: b }'],
    ['@media (max-width: 600px) { .lg-root h1 { a: b } }'],
    ['@keyframes lg-pulse { from { opacity: 0 } 50% { opacity: 1 } to { opacity: 0 } }'],
    ['@font-face { font-family: x; src: url(x.woff2) }'],
    ['.lg-root :is(h1, h2) { a: b }'],
    [':is(.lg-root, .lg-card) span { a: b }'],
    ['.lg-unrendered-helper { a: b }'],
    [':where([class^="lg-"], [class*=" lg-"]) kbd { a: b }'],
    ['main:where(.lg-root)[data-x] * { a: b }'],
  ])('accepts %s', css => {
    expect(v(css)).toEqual([]);
  });
  it('splits selector lists only at the top level', () => {
    expect(splitList(':is(.a, .b), .c[x="1,2"]')).toEqual([':is(.a, .b)', '.c[x="1,2"]']);
  });
});
