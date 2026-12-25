import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/SeededRng';
import * as arena from '../../arena/save/save';
import * as beasts from '../../beasts/save/save';
import * as convergence from '../../convergence/save/save';
import * as legends from '../../legends/save/save';
import * as tactics from '../../tactics/save/save';
import * as bonds from '../../bonds/profile';
import * as nemesis from '../../nemesis/ledger';
import * as nexus from '../../nexus/save/profile';
import * as mastery from '../../sim/mastery/records';
import { migrateSave } from '../../sim/SaveSystem';
import { migrateB22 } from '../../b22/save';
import { fixtureJournal } from '../../beasts/core/session';

// Every save parser meets hostile text: it never throws, always yields a usable profile, never pollutes prototypes, and what it yields is a fixed point of write + load.
type Mem = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  get(k: string): string | null;
  set(k: string, v: string): void;
};
const mem = (text: string | null): Mem => {
  const m = new Map<string, string>();
  if (text !== null) m.set('k', text);
  const g = (k: string) => m.get(k) ?? null,
    s = (k: string, v: string) => {
      m.set(k, v);
    };
  return {
    getItem: g,
    setItem: s,
    removeItem: k => {
      m.delete(k);
    },
    get: g,
    set: s,
  };
};
/** `fresh`: null means "no usable save, start a new game" (Beasts), so the seed comes from `seed` */
interface Store {
  name: string;
  load(text: string | null): unknown;
  write(v: unknown): string;
  fresh?: true;
  seed?: () => unknown;
}
const via = (name: string, load: (kv: Mem) => unknown, write: (kv: Mem, v: unknown) => void): Store => ({
  name,
  load: t => load(mem(t)),
  write: v => {
    const kv = mem(null);
    write(kv, v);
    return kv.getItem('k') ?? '';
  },
});
const STORES: Store[] = [
  via(
    'arena',
    kv => arena.loadProfile(kv, 'k'),
    (kv, v) => arena.writeProfile(kv, v as never, 'k'),
  ),
  {
    ...via(
      'beasts',
      kv => beasts.loadJournal(kv, 'k'),
      (kv, v) => beasts.writeJournal(kv, v as never, 'k'),
    ),
    fresh: true,
    seed: fixtureJournal,
  },
  via(
    'convergence',
    kv => convergence.loadProfile(kv, 'k'),
    (kv, v) => convergence.writeProfile(kv, v as never, 'k'),
  ),
  via(
    'legends',
    kv => legends.loadSave(kv, 'k'),
    (kv, v) => legends.writeSave(kv, v as never, 'k'),
  ),
  via(
    'tactics',
    kv => tactics.loadSave(kv, 'k'),
    (kv, v) => tactics.writeSave(kv, v as never, 'k'),
  ),
  via(
    'bonds',
    kv => bonds.loadBond(kv, 'k'),
    (kv, v) => bonds.saveBond(v as never, kv, 'k'),
  ),
  via(
    'nemesis',
    kv => nemesis.loadNemesis(kv, 'k'),
    (kv, v) => nemesis.saveNemesis(v as never, kv, 'k'),
  ),
  via(
    'nexus',
    kv => nexus.loadProfile(kv, 'k'),
    (kv, v) => nexus.saveProfile(v as never, kv, 'k'),
  ),
  via(
    'mastery',
    kv => mastery.loadRecord(kv, 'k'),
    (kv, v) => mastery.saveRecord(v as never, kv, 'k'),
  ),
  {
    name: 'rush',
    load: t => {
      let raw: unknown = null;
      try {
        raw = t === null ? null : JSON.parse(t);
      } catch {
        raw = null;
      }
      return migrateSave(raw);
    },
    write: v => JSON.stringify(v),
  },
  {
    name: 'rush-b22',
    load: t => {
      let raw: unknown = null;
      try {
        raw = t === null ? null : JSON.parse(t);
      } catch {
        raw = null;
      }
      return migrateB22(raw);
    },
    write: v => JSON.stringify(v),
  },
];

const NASTY: unknown[] = [
  null,
  -1,
  0,
  1e308,
  -1e308,
  2 ** 53,
  0.5,
  '',
  'NaN',
  'x'.repeat(5000),
  [],
  {},
  true,
  false,
  [[[[[[]]]]]],
  { a: { b: { c: 1 } } },
  '12',
  ['kai', 7, null],
  { constructor: { prototype: { polluted: 1 } } },
];
function paths(v: unknown, at: (string | number)[] = [], out: (string | number)[][] = []): (string | number)[][] {
  out.push(at);
  if (out.length > 4000) return out;
  if (Array.isArray(v)) v.forEach((x, i) => paths(x, [...at, i], out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) paths(x, [...at, k], out);
  return out;
}
function mutate(seed: string, rng: SeededRng): string {
  const pick = <T>(a: T[]) => a[Math.floor(rng.next() * a.length)];
  const kind = rng.next();
  if (kind < 0.12)
    return pick([
      '',
      'null',
      '[]',
      '1',
      '"s"',
      '{',
      '﻿' + seed,
      seed.slice(0, Math.floor(rng.next() * seed.length)),
      '{"__proto__":{"polluted":1}}',
      'x'.repeat(300_000),
    ]);
  const root = JSON.parse(seed) as unknown;
  let doc = root;
  for (let n = 1 + Math.floor(rng.next() * 4); n > 0; n--) {
    const ps = paths(doc),
      p = pick(ps),
      val = structuredClone(pick(NASTY));
    if (!p.length) {
      doc = rng.next() < 0.5 ? val : doc;
      continue;
    }
    let o = doc as Record<string | number, unknown>;
    for (const k of p.slice(0, -1)) o = o[k] as Record<string | number, unknown>;
    const last = p[p.length - 1];
    if (rng.next() < 0.15 && !Array.isArray(o)) delete o[last];
    else o[last] = val;
  }
  let text = JSON.stringify(doc) ?? 'null';
  if (rng.next() < 0.1 && text.startsWith('{')) text = `{"__proto__":{"polluted":1},${text.slice(1)}`;
  return text;
}

describe('P01 save fuzz', () => {
  it.each(STORES.map(s => [s.name, s] as const))('%s survives hostile saves', (_, st) => {
    const blank = st.seed ? st.seed() : st.load(null);
    expect(blank && typeof blank === 'object').toBe(true);
    const seeds = [st.write(blank)];
    const rng = new SeededRng(0x9e11 + st.name.length);
    let parsed = 0;
    for (let i = 0; i < 400; i++) {
      const text = mutate(pick(seeds, rng), rng);
      let got: unknown;
      try {
        got = st.load(text);
      } catch (e) {
        throw new Error(`${st.name} threw on ${text.slice(0, 200)}: ${String(e)}`);
      }
      if (got === null && st.fresh) continue;
      parsed++;
      expect(got && typeof got === 'object', `${st.name} gave ${String(got)} for ${text.slice(0, 120)}`).toBe(true);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      const again = st.load(st.write(got));
      expect(again, `${st.name} not stable after write for ${text.slice(0, 160)}`).toEqual(got);
    }
    expect(parsed).toBeGreaterThan(150);
  });
});
function pick<T>(a: T[], rng: SeededRng) {
  return a[Math.floor(rng.next() * a.length)];
}
