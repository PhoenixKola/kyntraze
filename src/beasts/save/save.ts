/** Journal storage: its own versioned key (normal, ?qa=1 in dev, ?unlock=all fixture), a backup copy and a quarantine copy for damaged data. Never reads or writes another mode's key. */
import { browserKV as sharedKV, profileKey } from '../../core/profileStore';
import { defaultOptions, emptyRecords, type Journal, type Options } from '../core/progress';
import { fixtureJournal, refreshFixture } from '../core/session';
import { SPECIES_BY_ID } from '../content/species';
import { MOVE } from '../content/moves';
import { ZONES } from '../core/types';
import type { Creature } from '../core/types';

export const SAVE_VERSION = 1,
  SAVE_KEY = 'kyntraze-beasts-v1',
  QA_KEY = 'kyntraze-beasts-v1-qa',
  UNLOCK_ALL_KEY = 'kyntraze-beasts-v1-unlockall',
  SIZE_LIMIT = 400_000;
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}
export const browserKV = (): KV => sharedKV();
export function activeKey(): string {
  return profileKey({ normal: SAVE_KEY, unlockall: UNLOCK_ALL_KEY, qa: QA_KEY });
}
const num = (x: unknown, lo: number, hi: number, d: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
const rec = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
function creature(x: unknown): Creature | null {
  const r = rec(x);
  const sp = typeof r.species === 'string' ? SPECIES_BY_ID[r.species] : null;
  if (!sp || typeof r.uid !== 'string') return null;
  const known = Array.isArray(r.known) ? r.known.filter((m): m is string => typeof m === 'string' && !!MOVE[m]) : [];
  const moves = (Array.isArray(r.moves) ? r.moves : []).filter((m): m is string => typeof m === 'string' && known.includes(m)).slice(0, 4);
  if (!moves.length) return null;
  return {
    uid: r.uid.slice(0, 16),
    species: sp.id,
    nick: typeof r.nick === 'string' ? r.nick.slice(0, 14) : '',
    level: Math.round(num(r.level, 1, 30, 1)),
    xp: Math.round(num(r.xp, 0, 1e6, 0)),
    bond: Math.round(num(r.bond, 0, 100, 0)),
    hp: Math.round(num(r.hp, 0, 9999, 1)),
    moves,
    known,
    fav: bool(r.fav, false),
    lock: bool(r.lock, false),
    caught:
      (ZONES as string[]).includes(r.caught as string) || r.caught === 'gift' || r.caught === 'starter' || r.caught === 'trial'
        ? (r.caught as Creature['caught'])
        : 'haven',
    evoReady: bool(r.evoReady, false),
    deferred: bool(r.deferred, false),
  };
}
const numMap = (x: unknown, max = 9999): Record<string, number> => {
  const o: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec(x)).slice(0, 200))
    if (typeof v === 'number' && Number.isFinite(v)) o[k.slice(0, 40)] = Math.min(max, Math.max(0, Math.floor(v)));
  return o;
};
const strs = (x: unknown, n = 200): string[] =>
  Array.isArray(x)
    ? x
        .filter((s): s is string => typeof s === 'string')
        .slice(0, n)
        .map(s => s.slice(0, 40))
    : [];
export function parseJournal(text: string): { ok: true; journal: Journal } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'too large' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, why: 'not valid JSON' };
  }
  const r = rec(raw);
  if (r.v !== SAVE_VERSION) return { ok: false, why: 'unknown version' };
  const team = (Array.isArray(r.team) ? r.team : [])
      .map(creature)
      .filter((c): c is Creature => !!c)
      .slice(0, 4),
    storage = (Array.isArray(r.storage) ? r.storage : [])
      .map(creature)
      .filter((c): c is Creature => !!c)
      .slice(0, 60);
  if (!team.length && !storage.length) return { ok: false, why: 'no creatures' };
  if (!team.length) team.push(storage.shift()!);
  const k = rec(r.keeper),
    o = rec(r.options),
    rc = rec(r.records),
    at = rec(r.at),
    d = defaultOptions(),
    er = emptyRecords();
  const seen: Record<string, 1> = {},
    owned: Record<string, 1> = {};
  for (const id of Object.keys(rec(r.seen))) if (SPECIES_BY_ID[id]) seen[id] = 1;
  for (const id of Object.keys(rec(r.owned)))
    if (SPECIES_BY_ID[id]) {
      owned[id] = 1;
      seen[id] = 1;
    }
  for (const c of [...team, ...storage]) {
    owned[c.species] = 1;
    seen[c.species] = 1;
  }
  const quests: Journal['quests'] = {};
  for (const [q, v] of Object.entries(rec(r.quests)).slice(0, 40)) if (v === 'open' || v === 'done') quests[q.slice(0, 40)] = v;
  const opts: Options = {
    reducedMotion: bool(o.reducedMotion, d.reducedMotion),
    battleSpeed: o.battleSpeed === 2 ? 2 : 1,
    textSize: o.textSize === 'large' ? 'large' : 'normal',
    highContrast: bool(o.highContrast, d.highContrast),
    music: num(o.music, 0, 1, d.music),
    sfx: num(o.sfx, 0, 1, d.sfx),
    autoCenter: bool(o.autoCenter, d.autoCenter),
    battleHints: bool(o.battleHints, d.battleHints),
  };
  return {
    ok: true,
    journal: {
      v: 1,
      keeper: {
        name: typeof k.name === 'string' ? k.name.trim().slice(0, 14) || 'Keeper' : 'Keeper',
        look: k.look === 1 || k.look === 2 ? k.look : 0,
      },
      team,
      storage,
      seen,
      owned,
      items: numMap(r.items),
      coins: Math.round(num(r.coins, 0, 999999, 0)),
      flags: numMap(r.flags, 99),
      zone: (ZONES as string[]).includes(r.zone as string) ? (r.zone as Journal['zone']) : 'haven',
      at: { x: num(at.x, 0, 2000, 0), y: num(at.y, 0, 2000, 0) },
      chapter: Math.round(num(r.chapter, 1, 5, 1)),
      quests,
      secrets: strs(r.secrets),
      beaten: strs(r.beaten),
      milestones: strs(r.milestones),
      options: opts,
      records: {
        battles: num(rc.battles, 0, 1e7, er.battles),
        wins: num(rc.wins, 0, 1e7, 0),
        binds: num(rc.binds, 0, 1e7, 0),
        steps: num(rc.steps, 0, 1e9, 0),
        turns: num(rc.turns, 0, 1e8, 0),
        faints: num(rc.faints, 0, 1e7, 0),
        evolutions: num(rc.evolutions, 0, 1e5, 0),
        duelWins: num(rc.duelWins, 0, 1e6, 0),
        duelLosses: num(rc.duelLosses, 0, 1e6, 0),
        playMs: num(rc.playMs, 0, 1e12, 0),
      },
      uidSeq: Math.round(num(r.uidSeq, 1, 1e9, 1)),
      seed: Math.round(num(r.seed, 1, 4294967295, 1)),
      restBerries: Math.round(num(r.restBerries, 0, 9, 0)),
      academy: strs(r.academy, 20),
      fixture: r.fixture === true || undefined,
    },
  };
}
/** Loads the journal for `key`. The ?unlock=all key always yields a fresh full fixture and is never persisted over a real save. */
export function loadJournal(kv: KV, key = activeKey()): Journal | null {
  if (key === UNLOCK_ALL_KEY) {
    try {
      const t = kv.getItem(key);
      if (t) {
        const p = parseJournal(t);
        if (p.ok) return refreshFixture(p.journal);
      }
    } catch {
      /* fall through */
    }
    return fixtureJournal();
  }
  const read = (k: string) => {
    try {
      const t = kv.getItem(k);
      if (!t) return null;
      const p = parseJournal(t);
      if (p.ok) return p.journal;
      kv.setItem(`${k}.quarantine`, t.slice(0, SIZE_LIMIT));
      return null;
    } catch {
      return null;
    }
  };
  return read(key) ?? read(`${key}.bak`);
}
export function writeJournal(kv: KV, j: Journal, key = activeKey()): boolean {
  try {
    const text = JSON.stringify(j);
    const prev = kv.getItem(key);
    if (prev && parseJournal(prev).ok) kv.setItem(`${key}.bak`, prev);
    kv.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
export function clearJournal(kv: KV, key = activeKey()): void {
  for (const k of [key, `${key}.bak`, `${key}.quarantine`]) {
    try {
      kv.removeItem ? kv.removeItem(k) : kv.setItem(k, '');
    } catch {
      /* storage blocked */
    }
  }
}
export const exportJournal = (j: Journal) => JSON.stringify(j);
export const importJournal = (text: string): Journal | null => {
  const p = parseJournal(text);
  return p.ok ? p.journal : null;
};
