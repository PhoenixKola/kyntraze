/** Fracture Legends profile: its own versioned key (never the Rush or Tactics saves), validated on load and import, with a verified write, a backup
 * generation and quarantine of damaged data. `?unlock=all` uses a separate store. Version 2 (B48) adds the collection, shards, milestones, decks and the
 * reward ledger; version 3 (B49) adds the opponent tier, the coach, the academy's progress and the practice lab's own settings. Older profiles are
 * carried over. */
import { browserKV as sharedKV, profileKey } from '../../core/profileStore';
import { TIERS, type Tier } from '../ai/brain';
import { PAY, cap, starterOwned } from '../collection/economy';
import { isStandard } from '../content/cards';
import { ALL_DECKS } from '../content/decks';
import type { HeroId } from '../core/types';
import { blankAdventure, validateProfile, validateRun, type AdventureSave } from '../adventure/store';

export const SAVE_VERSION = 4,
  SAVE_KEY = 'kyntraze-legends-v1',
  QA_KEY = 'kyntraze-legends-v1-qa',
  UNLOCK_ALL_KEY = 'kyntraze-legends-v1-unlockall',
  SIZE_LIMIT = 200_000;
export type Speed = 'normal' | 'fast' | 'instant';
export type Volume = 'full' | 'half' | 'low';
export const VOLUME: Record<Volume, number> = { full: 1, half: 0.55, low: 0.28 };
export interface Settings {
  speed: Speed;
  reduced: boolean;
  sound: boolean;
  autoPass: boolean;
  volume: Volume /** how hard the computer thinks */;
  tier: Tier /** short hints while you play */;
  coach: boolean;
}
/** Progress through the academy lessons. Lessons never touch the duel record. */
export interface Academy {
  done: string[];
  mistakes: Record<string, number>;
  graduated: boolean;
}
/** The practice lab keeps its own choices, apart from the duel menu's. */
export interface Lab {
  deck: string;
  foe: string;
  tier: Tier;
  scenario: string;
  speed: Speed;
}
/** a deck the player built; it may be an unfinished draft */
export interface Preset {
  id: string;
  name: string;
  cards: Record<string, number>;
}
export interface LegendsSave {
  v: 4;
  settings: Settings;
  deck: string;
  opponent: string;
  record: { wins: number; losses: number; draws: number };
  owned: Record<string, number>;
  shards: number;
  wins: Record<HeroId, number>;
  tops: Record<HeroId, number>;
  beaten: Record<string, number>;
  claimed: string[];
  ledger: string[];
  decks: Preset[];
  academy: Academy;
  lab: Lab;
  /** B50: the run in progress (at most one) and what you have ever done on the paths */ adventure: AdventureSave;
}
const prefersStill = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};
const heroes = (f: (h: HeroId) => number): Record<HeroId, number> => ({
  kai: f('kai'),
  ren: f('ren'),
  sora: f('sora'),
  vex: f('vex'),
  astra: f('astra'),
});
export const blankSave = (): LegendsSave => ({
  v: SAVE_VERSION,
  settings: { speed: 'normal', reduced: prefersStill(), sound: true, autoPass: true, volume: 'full', tier: 'adept', coach: true },
  deck: 'kai',
  opponent: 'random',
  record: { wins: 0, losses: 0, draws: 0 },
  owned: starterOwned(),
  shards: PAY.start,
  wins: heroes(() => 0),
  tops: heroes(() => 0),
  beaten: {},
  claimed: [],
  ledger: [],
  decks: [],
  academy: { done: [], mistakes: {}, graduated: false },
  lab: { deck: 'kai', foe: 'ren', tier: 'adept', scenario: 'duel', speed: 'normal' },
  adventure: blankAdventure(),
});
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1e7, Math.max(0, Math.floor(v))) : 0);
const strings = (v: unknown, max: number) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 80).slice(-max) : [];
const collectible = isStandard;
const counts = (v: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(obj(v)).flatMap(([id, c]) => (collectible(id) && n(c) > 0 ? [[id, Math.min(cap(id), n(c))] as [string, number]] : [])),
  );
export function validate(raw: unknown): LegendsSave | null {
  const o = obj(raw);
  if (o.v !== 1 && o.v !== 2 && o.v !== 3 && o.v !== SAVE_VERSION) return null;
  const base = blankSave(),
    st = obj(o.settings),
    rec = obj(o.record),
    old = o.v === 1;
  const seen = new Set<string>();
  const decks: Preset[] = (old || !Array.isArray(o.decks) ? [] : (o.decks as unknown[]))
    .flatMap(d => {
      const p = obj(d);
      if (typeof p.id !== 'string' || !/^p[a-z0-9]{1,20}$/.test(p.id) || seen.has(p.id)) return [];
      seen.add(p.id);
      return [{ id: p.id, name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 40) : 'Deck', cards: counts(p.cards) }];
    })
    .slice(0, PAY.presets);
  const known = (v: unknown): v is string => ALL_DECKS.some(d => d.id === v) || decks.some(d => d.id === v);
  const tier = (v: unknown, fallback: Tier): Tier => (TIERS.includes(v as Tier) ? (v as Tier) : fallback),
    speed = (v: unknown): Speed => (v === 'fast' || v === 'instant' ? v : 'normal');
  const ac = obj(o.academy),
    lb = obj(o.lab),
    lessonId = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9_]{1,30}$/.test(x);
  const owned = old ? base.owned : counts(o.owned);
  // the starter copies can never be lost
  for (const [id, c] of Object.entries(base.owned)) owned[id] = Math.max(owned[id] ?? 0, c);
  return {
    v: SAVE_VERSION,
    settings: {
      speed: st.speed === 'fast' || st.speed === 'instant' ? st.speed : 'normal',
      reduced: !!st.reduced,
      sound: st.sound !== false,
      autoPass: st.autoPass !== false,
      volume: st.volume === 'half' || st.volume === 'low' ? st.volume : 'full',
      tier: tier(st.tier, 'adept'),
      coach: st.coach !== false,
    },
    deck: known(o.deck) ? o.deck : 'kai',
    opponent: ALL_DECKS.some(d => d.id === o.opponent) ? (o.opponent as string) : 'random',
    record: { wins: n(rec.wins), losses: n(rec.losses), draws: n(rec.draws) },
    owned,
    shards: old ? base.shards : n(o.shards),
    wins: heroes(h => n(obj(o.wins)[h])),
    tops: heroes(h => n(obj(o.tops)[h])),
    beaten: Object.fromEntries(
      Object.entries(obj(o.beaten))
        .filter(([k]) => k.length < 40)
        .map(([k, v]) => [k, n(v)]),
    ),
    claimed: strings(o.claimed, 100),
    ledger: strings(o.ledger, PAY.ledger),
    decks,
    adventure: {
      run: o.v === 4 ? validateRun(obj(o.adventure).run) : null,
      profile: o.v === 4 ? validateProfile(obj(o.adventure).profile) : validateProfile(null),
    },
    academy: {
      done: [...new Set(Array.isArray(ac.done) ? ac.done.filter(lessonId) : [])].slice(0, 24),
      mistakes: Object.fromEntries(
        Object.entries(obj(ac.mistakes))
          .filter(([k]) => lessonId(k))
          .map(([k, m]) => [k, Math.min(999, n(m))]),
      ),
      graduated: ac.graduated === true,
    },
    lab: {
      deck: known(lb.deck) ? lb.deck : 'kai',
      foe: ALL_DECKS.some(d => d.id === lb.foe) ? (lb.foe as string) : 'ren',
      tier: tier(lb.tier, 'adept'),
      scenario: lessonId(lb.scenario) ? lb.scenario : 'duel',
      speed: speed(lb.speed),
    },
  };
}
/** Text from a file or an import box. Refuses oversized, unreadable and newer data. */
export function parseProfile(text: string): { ok: true; save: LegendsSave } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'That file is too large to be a Legends profile' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, why: 'That is not readable profile data' };
  }
  const v = obj(raw).v;
  if (typeof v === 'number' && v > SAVE_VERSION) return { ok: false, why: 'That profile comes from a newer version' };
  const save = validate(raw);
  return save ? { ok: true, save } : { ok: false, why: 'That is not a Legends profile' };
}
export function loadSave(kv: KV, key = activeKey()): LegendsSave {
  const read = (k: string) => {
    try {
      const t = kv.getItem(k);
      if (!t) return null;
      const r = parseProfile(t);
      if (r.ok) return r.save;
      kv.setItem(`${k}.quarantine`, t.slice(0, SIZE_LIMIT));
      return null;
    } catch {
      return null;
    }
  };
  return read(key) ?? read(`${key}.bak`) ?? blankSave();
}
export function writeSave(kv: KV, save: LegendsSave, key = activeKey()): boolean {
  try {
    const text = JSON.stringify(save),
      old = kv.getItem(key);
    if (old) {
      try {
        if (validate(JSON.parse(old))) kv.setItem(`${key}.bak`, old);
      } catch {
        /* corrupt: keep the older backup */
      }
    }
    kv.setItem(key, text);
    return kv.getItem(key) === text;
  } catch {
    return false;
  }
}
export const browserKV = (): KV => sharedKV();
export function activeKey(): string {
  return profileKey({ normal: SAVE_KEY, unlockall: UNLOCK_ALL_KEY, qa: QA_KEY });
}
