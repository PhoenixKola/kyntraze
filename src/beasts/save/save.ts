/** Journal storage: its own versioned key (normal, ?qa=1 in dev, ?unlock=all fixture), a backup copy and a quarantine copy for damaged data. Never reads or writes another mode's key. */
import { STORES, profileKey, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import { boolOr as bool, numberOr as num, recordOr as rec } from '../../core/valid';
export { browserKV, type KV } from '../../core/profileStore';
import { defaultOptions, emptyRecords, type Journal, type Options } from '../core/progress';
import { fixtureJournal, refreshFixture } from '../core/session';
import { SPECIES_BY_ID } from '../content/species';
import { MOVE } from '../content/moves';
import { CHARM, TRAIT } from '../content/perks';
import { ZONES, type Creature } from '../core/types';

export const SAVE_VERSION = 1,
  SAVE_KEY = STORES.beasts.normal,
  QA_KEY = STORES.beasts.qa,
  UNLOCK_ALL_KEY = STORES.beasts.unlockall,
  SIZE_LIMIT = 400_000;
export function activeKey(): string {
  return profileKey(STORES.beasts);
}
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
    ...(r.rare === true ? { rare: true as const } : {}),
    ...(typeof r.trait === 'string' && TRAIT[r.trait] ? { trait: r.trait } : {}),
    ...(typeof r.charm === 'string' && CHARM[r.charm] ? { charm: r.charm } : {}),
  };
}
const numMap = (x: unknown, max = 9999): Record<string, number> => {
  const o: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec(x)).slice(0, 400))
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
const levels = (x: unknown) =>
  (Array.isArray(x) ? x : []).filter((n): n is number => Number.isInteger(n) && n > 0 && n < 10_000).slice(0, 200);
function tower(x: unknown): Journal['tower'] {
  const r = rec(x),
    c = rec(r.run),
    team = (Array.isArray(c.team) ? c.team : [])
      .map(creature)
      .filter((t): t is Creature => !!t)
      .slice(0, 4);
  return {
    best: Math.round(num(r.best, 0, 9999, 0)),
    paid: [...new Set(levels(r.paid))],
    run: team.some(t => t.hp > 0)
      ? {
          floor: Math.round(num(c.floor, 1, 9999, 1)),
          team,
          items: numMap(c.items, 99),
          level: Math.round(num(c.level, 1, 30, 5)),
          seed: Math.round(num(c.seed, 0, 4294967295, 1)),
        }
      : null,
  };
}
function options(x: unknown): Options {
  const o = rec(x),
    d = defaultOptions();
  return {
    reducedMotion: bool(o.reducedMotion, d.reducedMotion),
    battleSpeed: o.battleSpeed === 2 ? 2 : 1,
    textSize: o.textSize === 'large' ? 'large' : 'normal',
    highContrast: bool(o.highContrast, d.highContrast),
    music: num(o.music, 0, 1, d.music),
    sfx: num(o.sfx, 0, 1, d.sfx),
    autoCenter: bool(o.autoCenter, d.autoCenter),
    battleHints: bool(o.battleHints, d.battleHints),
    timing: o.timing === 'auto' ? 'auto' : 'on',
  };
}
/** Options chosen before there is a journal; the next journey starts with them. */
const firstKey = (key: string) => `${key}.options`;
export function loadFirstOptions(kv: KV, key = activeKey()): Options {
  try {
    return options(JSON.parse(kv.getItem(firstKey(key)) ?? '{}'));
  } catch {
    return defaultOptions();
  }
}
export function writeFirstOptions(kv: KV, o: Options, key = activeKey()) {
  try {
    kv.setItem(firstKey(key), JSON.stringify(o));
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
}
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
      .slice(0, 60),
    waiting = (Array.isArray(r.waiting) ? r.waiting : [])
      .map(creature)
      .filter((c): c is Creature => !!c)
      .slice(0, 20);
  if (!team.length && !storage.length) return { ok: false, why: 'no creatures' };
  if (!team.length) team.push(storage.shift()!);
  const k = rec(r.keeper),
    rc = rec(r.records),
    at = rec(r.at),
    er = emptyRecords();
  const seen: Record<string, 1> = {},
    owned: Record<string, 1> = {};
  for (const id of Object.keys(rec(r.seen))) if (SPECIES_BY_ID[id]) seen[id] = 1;
  for (const id of Object.keys(rec(r.owned)))
    if (SPECIES_BY_ID[id]) {
      owned[id] = 1;
      seen[id] = 1;
    }
  for (const c of [...team, ...storage, ...waiting]) {
    owned[c.species] = 1;
    seen[c.species] = 1;
  }
  const rares: Record<string, 1> = {};
  for (const id of Object.keys(rec(r.rares))) if (SPECIES_BY_ID[id]) rares[id] = 1;
  const quests: Journal['quests'] = {};
  for (const [q, v] of Object.entries(rec(r.quests)).slice(0, 40)) if (v === 'open' || v === 'done') quests[q.slice(0, 40)] = v;
  const charms: Record<string, number> = {};
  for (const [id, n] of Object.entries(numMap(r.charms, 99))) if (CHARM[id] && n > 0) charms[id] = n;
  // a creature only wears a charm that is really there
  const worn: Record<string, number> = {};
  for (const c of [...team, ...storage])
    if (c.charm) {
      worn[c.charm] = (worn[c.charm] ?? 0) + 1;
      if (worn[c.charm] > (charms[c.charm] ?? 0)) delete c.charm;
    }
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
      waiting,
      seen,
      owned,
      items: numMap(r.items),
      coins: Math.round(num(r.coins, 0, 999999, 0)),
      flags: numMap(r.flags, 999_999),
      zone: (ZONES as string[]).includes(r.zone as string) ? (r.zone as Journal['zone']) : 'haven',
      at: { x: num(at.x, 0, 2000, 0), y: num(at.y, 0, 2000, 0) },
      chapter: Math.round(num(r.chapter, 1, 5, 1)),
      quests,
      secrets: strs(r.secrets),
      beaten: strs(r.beaten),
      milestones: strs(r.milestones),
      options: options(r.options),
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
      rares,
      tower: tower(r.tower),
      charms,
      fixture: r.fixture === true || undefined,
    },
  };
}
const slot = saveSlot<Journal>({
  limit: SIZE_LIMIT,
  parse: text => {
    const p = parseJournal(text);
    return p.ok ? p.journal : null;
  },
});
/** The ?unlock=all key always yields the full fixture, brought up to date. */
export function loadJournal(kv: KV, key = activeKey()): Journal | null {
  const { value } = slot.load(kv, key);
  if (key !== UNLOCK_ALL_KEY) return value;
  return value ? refreshFixture(value) : fixtureJournal();
}
export const writeJournal = (kv: KV, j: Journal, key = activeKey()): boolean => slot.write(kv, j, key);
export const clearJournal = (kv: KV, key = activeKey()): void => slot.clear(kv, key);
export const exportJournal = (j: Journal) => JSON.stringify(j);
export const importJournal = (text: string): Journal | null => {
  const p = parseJournal(text);
  return p.ok ? p.journal : null;
};
