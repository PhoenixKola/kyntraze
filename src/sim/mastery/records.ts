/** B69: Mastery records. Cosmetic only (feats, dojo badges, per-hero tallies); separate from Standard, Nemesis and Bond records, with its own QA and unlock-all stores. Nothing here grants power. */
import { profileKey } from '../../core/profileStore';
import type { MasteryStats } from './state';
import { LESSONS } from './dojo';

const MASTERY_KEY = 'kyntraze-mastery-v1',
  MASTERY_QA_KEY = 'kyntraze-mastery-v1-qa',
  MASTERY_UNLOCK_KEY = 'kyntraze-mastery-v1-unlockall';
export interface HeroTally {
  runs: number;
  wins: number;
  evades: number;
  chains: number;
  finishers: number;
  counters: number;
  launches: number;
  bestEvades: number;
  bestFinishers: number;
}
export type MasteryFeat = 'evader' | 'chainer' | 'counter' | 'dojo_basics' | 'dojo_all';
export const FEATS: Record<MasteryFeat, { name: string; how: string }> = {
  evader: { name: 'Untouchable', how: 'Three perfect evades in one finished Mastery run' },
  chainer: { name: 'Chain Artist', how: 'Three chain finishers in one finished Mastery run' },
  counter: { name: 'Answer in Kind', how: 'Three counter strikes in one finished Mastery run' },
  dojo_basics: { name: 'Dojo Initiate', how: 'Complete the five shared Dojo lessons' },
  dojo_all: { name: 'Dojo Master', how: 'Complete all ten Dojo lessons' },
};
export interface MasteryRecord {
  v: 1;
  dojo: Record<string, true>;
  invite: boolean;
  heroes: Record<string, HeroTally>;
  feats: Partial<Record<MasteryFeat, true>>;
  ledger: string[];
}
export const blankRecord = (): MasteryRecord => ({ v: 1, dojo: {}, invite: false, heroes: {}, feats: {}, ledger: [] });
const tally = (): HeroTally => ({
  runs: 0,
  wins: 0,
  evades: 0,
  chains: 0,
  finishers: 0,
  counters: 0,
  launches: 0,
  bestEvades: 0,
  bestFinishers: 0,
});
export interface KV {
  get(k: string): string | null;
  set(k: string, v: string): boolean | void;
}
export const browserKV = (): KV => ({
  get: k => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      return false;
    }
  },
});
export const masteryKey = (): string => {
  return profileKey({ normal: MASTERY_KEY, unlockall: MASTERY_UNLOCK_KEY, qa: MASTERY_QA_KEY });
};
const num = (v: unknown, hi = 1e6) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
export const parseRecord = (text: string | null): MasteryRecord => readRecord(text) ?? blankRecord();
/** null when the text is missing, cut off or not a Mastery record */
export function readRecord(text: string | null): MasteryRecord | null {
  const out = blankRecord();
  if (!text) return null;
  let r: Record<string, unknown>;
  try {
    r = JSON.parse(text);
  } catch {
    return null;
  }
  if (!r || typeof r !== 'object' || r.v !== 1) return null;
  const ids = new Set(LESSONS.map(l => l.id));
  const d = (r.dojo ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(d)) if (ids.has(k) && d[k] === true) out.dojo[k] = true;
  out.invite = r.invite === true;
  const h = (r.heroes ?? {}) as Record<string, Record<string, unknown>>;
  for (const k of Object.keys(h).slice(0, 32)) {
    if (!/^[a-z][a-z0-9-]{1,23}$/.test(k)) continue;
    const t = tally();
    for (const f of Object.keys(t) as (keyof HeroTally)[]) t[f] = num(h[k]?.[f]);
    out.heroes[k] = t;
  }
  const f = (r.feats ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(FEATS) as MasteryFeat[]) if (f[k] === true) out.feats[k] = true;
  out.ledger = Array.isArray(r.ledger) ? r.ledger.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(-40) : [];
  return out;
}
export const loadRecord = (kv: KV = browserKV(), key = masteryKey()) => readRecord(kv.get(key)) ?? parseRecord(kv.get(`${key}-bak`));
export const saveRecord = (r: MasteryRecord, kv: KV = browserKV(), key = masteryKey()): boolean => {
  const prev = kv.get(key);
  if (prev && readRecord(prev)) kv.set(`${key}-bak`, prev);
  return kv.set(key, JSON.stringify(r)) !== false;
};
/** Dojo completion: badge feats only. Lesson ids are validated against the lesson list. */
export function recordDojo(r: MasteryRecord, done: Record<string, true>): { record: MasteryRecord; changed: boolean } {
  const next: MasteryRecord = { ...r, dojo: { ...r.dojo }, feats: { ...r.feats } };
  let changed = false;
  for (const l of LESSONS)
    if (done[l.id] && !next.dojo[l.id]) {
      next.dojo[l.id] = true;
      changed = true;
    }
  if (LESSONS.slice(0, 5).every(l => next.dojo[l.id]) && !next.feats.dojo_basics) {
    next.feats.dojo_basics = true;
    changed = true;
  }
  if (LESSONS.every(l => next.dojo[l.id]) && !next.feats.dojo_all) {
    next.feats.dojo_all = true;
    changed = true;
  }
  return { record: next, changed };
}
/** A finished, eligible Mastery run (never practice, never online here). Idempotent by run id. */
export function recordRun(
  r: MasteryRecord,
  runId: string,
  hero: string,
  won: boolean,
  st: MasteryStats,
): { record: MasteryRecord; feats: MasteryFeat[] } {
  if (r.ledger.includes(runId)) return { record: r, feats: [] };
  const t = { ...(r.heroes[hero] ?? tally()) };
  t.runs++;
  if (won) t.wins++;
  t.evades += st.evades;
  t.chains += st.chains;
  t.finishers += st.finishers;
  t.counters += st.counters;
  t.launches += st.launches;
  t.bestEvades = Math.max(t.bestEvades, st.evades);
  t.bestFinishers = Math.max(t.bestFinishers, st.finishers);
  const feats: MasteryFeat[] = [];
  const f = { ...r.feats };
  if (st.evades >= 3 && !f.evader) {
    f.evader = true;
    feats.push('evader');
  }
  if (st.finishers >= 3 && !f.chainer) {
    f.chainer = true;
    feats.push('chainer');
  }
  if (st.counters >= 3 && !f.counter) {
    f.counter = true;
    feats.push('counter');
  }
  return { record: { ...r, heroes: { ...r.heroes, [hero]: t }, feats: f, ledger: [...r.ledger, runId].slice(-40) }, feats };
}
