import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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
import { blankStats, importFromSave, ingestRun } from '../../bonds/ingest';

// Mature profiles (synthetic progress, never a personal save): the frozen pre-B64 fixtures for Rush, Nexus, Legends, Convergence, Arena and Tactics,
// plus Beasts/Bonds/Nemesis/Mastery built through each module's own progression functions. A damaged field is repaired where it is; it never resets the rest.
const legacy = (n: string) => JSON.parse(readFileSync(new URL(`../characters/legacy/pre-b64-${n}.json`, import.meta.url), 'utf8'));
type Mem = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  get(k: string): string | null;
  set(k: string, v: string): void;
  m: Map<string, string>;
};
const mem = (init: Record<string, string> = {}): Mem => {
  const m = new Map(Object.entries(init));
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
    m,
  };
};
interface Store {
  name: string;
  load(kv: Mem): any;
  write(kv: Mem, v: unknown): void;
  mature(): unknown;
  bak?: string;
}
const rushMature = () => ({ ...legacy('rush'), earned: { astra: 2 }, b22: { ...legacy('rush').b22, renF2: true, vexForms: [true, true] } });
const bondMature = () => {
  let p = importFromSave(bonds.blankProfile(), migrateSave(rushMature()) as never).profile;
  for (const [i, hero] of ['kai', 'ren', 'sora', 'vex'].entries())
    p = ingestRun(p, {
      runId: `r${i}`,
      eligible: true,
      won: true,
      seconds: 300,
      odyssey: i === 3,
      slots: [{ slot: 0, hero, stats: { ...blankStats(), bosses: ['warden'], assist: 40 }, standing: true }],
    } as never).profile;
  return p;
};
const nemMature = () => {
  let p = nemesis.blankNemesis();
  for (const [i, o] of [{ seconds: 300 }, { seconds: 120, hurt: 0, clashWins: 1, tier: 'veteran' }, { won: false }].entries())
    p = nemesis.ingestDuel(p, {
      runId: `n${i}`,
      rival: 'vaelor',
      tier: 'standard',
      training: false,
      won: true,
      seconds: 200,
      hurt: 3,
      clashWins: 0,
      interrupts: 0,
      eligible: true,
      ...o,
    } as never).profile;
  return p;
};
const masteryMature = () => ({
  v: 1,
  dojo: { [Object.keys(mastery.FEATS)[0]]: true },
  invite: true,
  heroes: {
    kai: { runs: 9, wins: 4, evades: 31, chains: 12, finishers: 8, counters: 5, launches: 3, bestEvades: 6, bestFinishers: 3 },
    astra: { runs: 2, wins: 1, evades: 4, chains: 1, finishers: 1, counters: 0, launches: 0, bestEvades: 3, bestFinishers: 1 },
  },
  feats: { evader: true, chainer: true },
  ledger: ['m1', 'm2'],
});
const STORES: Store[] = [
  {
    name: 'rush',
    load: kv => migrateSave(JSON.parse(kv.getItem('k') ?? 'null')),
    write: (kv, v) => kv.setItem('k', JSON.stringify(v)),
    mature: rushMature,
  },
  {
    name: 'rush-b22',
    load: kv => migrateB22(JSON.parse(kv.getItem('k') ?? 'null')),
    write: (kv, v) => kv.setItem('k', JSON.stringify(v)),
    mature: () => rushMature().b22,
  },
  {
    name: 'nexus',
    load: kv => nexus.loadProfile(kv, 'k'),
    write: (kv, v) => nexus.saveProfile(v as never, kv, 'k'),
    mature: () => legacy('nexus'),
  },
  {
    name: 'legends',
    load: kv => legends.loadSave(kv, 'k'),
    write: (kv, v) => legends.writeSave(kv, v as never, 'k'),
    mature: () => legacy('legends'),
    bak: 'k.bak',
  },
  {
    name: 'convergence',
    load: kv => convergence.loadProfile(kv, 'k'),
    write: (kv, v) => convergence.writeProfile(kv, v as never, 'k'),
    mature: () => legacy('convergence'),
    bak: 'k.bak',
  },
  {
    name: 'arena',
    load: kv => arena.loadProfile(kv, 'k'),
    write: (kv, v) => arena.writeProfile(kv, v as never, 'k'),
    mature: () => legacy('arena'),
    bak: 'k.bak',
  },
  {
    name: 'tactics',
    load: kv => tactics.loadSave(kv, 'k'),
    write: (kv, v) => tactics.writeSave(kv, v as never, 'k'),
    mature: () => legacy('tactics'),
    bak: 'k.bak',
  },
  {
    name: 'beasts',
    load: kv => beasts.loadJournal(kv, 'k'),
    write: (kv, v) => beasts.writeJournal(kv, v as never, 'k'),
    mature: fixtureJournal,
    bak: 'k.bak',
  },
  {
    name: 'bonds',
    load: kv => bonds.loadBond(kv, 'k'),
    write: (kv, v) => bonds.saveBond(v as never, kv, 'k'),
    mature: bondMature,
    bak: 'k-bak',
  },
  {
    name: 'nemesis',
    load: kv => nemesis.loadNemesis(kv, 'k'),
    write: (kv, v) => nemesis.saveNemesis(v as never, kv, 'k'),
    mature: nemMature,
    bak: 'k-bak',
  },
  {
    name: 'mastery',
    load: kv => mastery.loadRecord(kv, 'k'),
    write: (kv, v) => mastery.saveRecord(v as never, kv, 'k'),
    mature: masteryMature,
  },
];
const NASTY: unknown[] = [
  null,
  -1,
  1e308,
  'x'.repeat(3000),
  [],
  {},
  true,
  'NaN',
  [[['deep']]],
  { constructor: { prototype: { polluted: 1 } } },
];
const leaves = (v: unknown, at: (string | number)[] = [], out: (string | number)[][] = []) => {
  if (Array.isArray(v)) v.forEach((x, i) => leaves(x, [...at, i], out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, [...at, k], out);
  else if (at.length) out.push(at);
  return out;
};
/** loads `text` as a stored profile through the store's real reader */
const loadText = (st: Store, text: string) => st.load(mem({ k: text }));
const settle = (st: Store) => {
  const kv = mem();
  const first = loadText(st, JSON.stringify(st.mature()));
  st.write(kv, first);
  return { base: st.load(kv), text: kv.getItem('k')! };
};

describe.each(STORES.map(s => [s.name, s] as const))('P01 closeout F: mature %s profile', (_, st) => {
  it('a populated profile is kept exactly through write and load (idempotent), and is not the blank profile', () => {
    const { base } = settle(st);
    const blank = st.name === 'beasts' ? null : st.load(mem());
    expect(base && typeof base === 'object').toBe(true);
    expect(base).not.toEqual(blank);
    const kv = mem();
    st.write(kv, base);
    st.write(kv, st.load(kv));
    expect(st.load(kv)).toEqual(base);
  });
  it('one damaged field is repaired in place: every other top-level section survives exactly', () => {
    const { base, text } = settle(st);
    const rng = new SeededRng(0x5a1e + st.name.length);
    const ps = leaves(JSON.parse(text));
    expect(ps.length).toBeGreaterThan(5);
    const resets: string[] = [];
    for (let i = 0; i < 250; i++) {
      const doc = JSON.parse(text),
        p = ps[Math.floor(rng.next() * ps.length)];
      if (['v', 'version'].includes(String(p[0]))) continue; // a different format version is a different file by documented policy
      let o = doc;
      for (const k of p.slice(0, -1)) o = o[k];
      o[p[p.length - 1]] = structuredClone(NASTY[Math.floor(rng.next() * NASTY.length)]);
      let got: any;
      expect(() => {
        got = loadText(st, JSON.stringify(doc));
      }).not.toThrow();
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      if (got === null) {
        resets.push(p.join('.'));
        continue;
      }
      for (const k of Object.keys(base))
        if (k !== String(p[0])) expect(got[k], `${st.name}: damaging ${p.join('.')} changed ${k}`).toEqual(base[k]);
    }
    expect(resets, `${st.name} discarded the whole profile for one bad field`).toEqual([]);
  });
});
describe.each(STORES.filter(s => s.bak).map(s => [s.name, s] as const))('P01 closeout F: %s backup recovery', (_, st) => {
  it('a corrupt main record falls back to the last good backup instead of a fresh profile', () => {
    const { base, text } = settle(st);
    expect(st.load(mem({ k: '{broken', [st.bak!]: text }))).toEqual(base);
  });
});
