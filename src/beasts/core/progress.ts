/** Journal (the whole save payload), creature growth, evolution, bond, team and storage rules. Pure and serialisable. */
import type { Creature, MoveId, SpeciesId, ZoneId } from './types';
import type { Tower } from './tower';
import { SPECIES_BY_ID, SPECIES, STARTERS, learnset } from '../content/species';
import { ITEM } from '../content/items';
import { LEVEL_CAP, maxHp, xpToNext, hpAt } from './stats';

export const TEAM_MAX = 4,
  STORAGE_MAX = 60,
  BOND_MAX = 100,
  BERRIES_PER_REST = 5;
export interface Options {
  reducedMotion: boolean;
  battleSpeed: 1 | 2;
  textSize: 'normal' | 'large';
  highContrast: boolean;
  music: number;
  sfx: number;
  autoCenter: boolean;
  battleHints: boolean;
  /** on: press at the moment of impact; auto: every press counts as good */ timing: 'on' | 'auto';
}
export interface Records {
  battles: number;
  wins: number;
  binds: number;
  steps: number;
  turns: number;
  faints: number;
  evolutions: number;
  duelWins: number;
  duelLosses: number;
  playMs: number;
}
export interface Journal {
  v: 1;
  keeper: { name: string; look: 0 | 1 | 2 };
  team: Creature[];
  storage: Creature[];
  /** one-time gifts that found team and storage full; they move in as soon as there is room */ waiting: Creature[];
  seen: Record<SpeciesId, 1>;
  owned: Record<SpeciesId, 1>;
  items: Record<string, number>;
  coins: number;
  flags: Record<string, number>;
  zone: ZoneId;
  at: { x: number; y: number };
  chapter: number;
  quests: Record<string, 'open' | 'done'>;
  secrets: string[];
  beaten: string[];
  milestones: string[];
  options: Options;
  records: Records;
  uidSeq: number;
  seed: number;
  restBerries: number;
  academy: string[];
  /** species that have walked with you in their rare colour */ rares: Record<SpeciesId, 1>;
  /** the Echo Tower: best floor, the climb under way and what it paid */ tower: Tower;
  /** charms owned, worn ones included */ charms: Record<string, number>;
  fixture?: boolean;
}
export const defaultOptions = (): Options => ({
  reducedMotion: false,
  battleSpeed: 1,
  textSize: 'normal',
  highContrast: false,
  music: 0.7,
  sfx: 0.8,
  autoCenter: true,
  battleHints: true,
  timing: 'on',
});
export const emptyRecords = (): Records => ({
  battles: 0,
  wins: 0,
  binds: 0,
  steps: 0,
  turns: 0,
  faints: 0,
  evolutions: 0,
  duelWins: 0,
  duelLosses: 0,
  playMs: 0,
});

export function newJournal(name: string, look: 0 | 1 | 2 = 0, seed = 1): Journal {
  return {
    v: 1,
    keeper: { name: name.trim().slice(0, 14) || 'Keeper', look },
    team: [],
    storage: [],
    waiting: [],
    seen: {},
    owned: {},
    items: { seal: 5, tonic: 3 },
    coins: 120,
    flags: {},
    zone: 'haven',
    at: { x: 0, y: 0 },
    chapter: 1,
    quests: {},
    secrets: [],
    beaten: [],
    milestones: [],
    options: defaultOptions(),
    records: emptyRecords(),
    uidSeq: 1,
    seed: seed >>> 0 || 1,
    restBerries: 0,
    academy: [],
    rares: {},
    tower: { best: 0, run: null, paid: [] },
    charms: {},
  };
}
export const nextUid = (j: Journal): string => `b${(j.uidSeq++).toString(36)}`;

export function makeCreature(j: Journal, species: SpeciesId, level: number, caught: Creature['caught'], bond = 0): Creature {
  const sp = SPECIES_BY_ID[species];
  const known = learnset(species)
    .filter(l => l.level <= level)
    .map(l => l.move);
  const uniq = [...new Set(known)];
  const moves = uniq.slice(-4);
  const c: Creature = {
    uid: nextUid(j),
    species,
    nick: '',
    level,
    xp: 0,
    bond,
    hp: hpAt(sp.base.hp, level),
    moves,
    known: uniq,
    fav: false,
    lock: false,
    caught,
    evoReady: false,
    deferred: false,
  };
  j.seen[species] = 1;
  j.owned[species] = 1;
  return c;
}

export type GrowthEvent =
  | { k: 'level'; uid: string; level: number }
  | { k: 'learn'; uid: string; move: MoveId; equipped: boolean }
  | { k: 'evo-ready'; uid: string; to: SpeciesId };
export function evolutionReady(c: Creature, zone: ZoneId): SpeciesId | null {
  const sp = SPECIES_BY_ID[c.species];
  if (!sp.to || !sp.evo) return null;
  if (c.level < sp.evo.level) return null;
  if (sp.evo.bond && c.bond < sp.evo.bond) return null;
  if (sp.evo.zone && sp.evo.zone !== zone) return null;
  return sp.to;
}
/** Adds XP, handles every level crossed, learns techniques (equipped when a slot is free) and flags evolution readiness. */
export function gainXp(c: Creature, amount: number, zone: ZoneId): GrowthEvent[] {
  const out: GrowthEvent[] = [];
  if (c.level >= LEVEL_CAP || amount <= 0) return out;
  c.xp += Math.floor(amount);
  while (c.level < LEVEL_CAP && c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    const before = maxHp(c);
    c.level++;
    c.hp = Math.min(maxHp(c), c.hp + (maxHp(c) - before));
    out.push({ k: 'level', uid: c.uid, level: c.level });
    for (const l of learnset(c.species))
      if (l.level === c.level && !c.known.includes(l.move)) {
        c.known.push(l.move);
        const eq = c.moves.length < 4;
        if (eq) c.moves.push(l.move);
        out.push({ k: 'learn', uid: c.uid, move: l.move, equipped: eq });
      }
  }
  if (c.level >= LEVEL_CAP) c.xp = 0;
  const to = evolutionReady(c, zone);
  if (to && !c.evoReady) {
    c.evoReady = true;
    out.push({ k: 'evo-ready', uid: c.uid, to });
  }
  return out;
}
/** Re-evaluates readiness after a bond gain or a zone change. */
export function refreshEvolution(c: Creature, zone: ZoneId): SpeciesId | null {
  const to = evolutionReady(c, zone);
  c.evoReady = !!to;
  return to;
}
export function evolve(j: Journal, c: Creature): { ok: boolean; from: SpeciesId; to: SpeciesId } {
  const sp = SPECIES_BY_ID[c.species];
  if (!sp.to) return { ok: false, from: c.species, to: c.species };
  const ratio = c.hp / maxHp(c);
  const from = c.species;
  c.species = sp.to;
  c.evoReady = false;
  c.deferred = false;
  for (const l of learnset(c.species))
    if (l.level <= c.level && !c.known.includes(l.move)) {
      c.known.push(l.move);
      if (c.moves.length < 4) c.moves.push(l.move);
    }
  c.hp = Math.max(1, Math.round(maxHp(c) * ratio));
  j.seen[c.species] = 1;
  j.owned[c.species] = 1;
  if (c.rare) j.rares[c.species] = 1;
  j.records.evolutions++;
  return { ok: true, from, to: c.species };
}
export const chosenStarter = (j: Journal): string => STARTERS[(j.flags.chosen_starter_idx ?? 1) - 1];
/** Declining an evolution never loses it: the creature can evolve later from its detail page. */
export function deferEvolution(c: Creature) {
  c.deferred = true;
  c.evoReady = true;
}
export const addBond = (c: Creature, n: number) => {
  c.bond = Math.max(0, Math.min(BOND_MAX, c.bond + n));
};
export const bondTier = (b: number): 0 | 1 | 2 | 3 => (b >= 75 ? 3 : b >= 45 ? 2 : b >= 20 ? 1 : 0);

export type Roster = 'team' | 'storage' | 'waiting' | 'full';
export function addToRoster(j: Journal, c: Creature): Roster {
  if (c.rare) j.rares[c.species] = 1;
  j.seen[c.species] = 1;
  j.owned[c.species] = 1;
  if (j.team.length < TEAM_MAX) {
    j.team.push(c);
    return 'team';
  }
  if (j.storage.length < STORAGE_MAX) {
    j.storage.push(c);
    return 'storage';
  }
  return 'full';
}
/** A creature that can only be won once: with everything full it waits instead of being lost. */
export function addGift(j: Journal, c: Creature): Roster {
  const where = addToRoster(j, c);
  if (where !== 'full') return where;
  j.waiting.push(c);
  return 'waiting';
}
/** Lets waiting gifts in while there is room. */
export function admitWaiting(j: Journal): Creature[] {
  const came: Creature[] = [];
  while (j.waiting.length && !rosterFull(j)) {
    const c = j.waiting.shift()!;
    addToRoster(j, c);
    came.push(c);
  }
  return came;
}
export const rosterFull = (j: Journal) => j.team.length >= TEAM_MAX && j.storage.length >= STORAGE_MAX;
const findCreature = (j: Journal, uid: string): { c: Creature; where: 'team' | 'storage'; idx: number } | null => {
  let i = j.team.findIndex(x => x.uid === uid);
  if (i >= 0) return { c: j.team[i], where: 'team', idx: i };
  i = j.storage.findIndex(x => x.uid === uid);
  return i >= 0 ? { c: j.storage[i], where: 'storage', idx: i } : null;
};
/** Moves between team and storage. The team must always keep at least one able creature. */
export function moveToTeam(j: Journal, uid: string): boolean {
  const f = findCreature(j, uid);
  if (f?.where !== 'storage' || j.team.length >= TEAM_MAX) return false;
  j.storage.splice(f.idx, 1);
  j.team.push(f.c);
  return true;
}
export function moveToStorage(j: Journal, uid: string): boolean {
  const f = findCreature(j, uid);
  if (f?.where !== 'team' || j.storage.length >= STORAGE_MAX || j.team.length <= 1) return false;
  if (!j.team.some(x => x.uid !== uid && x.hp > 0)) return false;
  j.team.splice(f.idx, 1);
  j.storage.push(f.c);
  return true;
}
export function swapTeamStorage(j: Journal, teamUid: string, storageUid: string): boolean {
  const a = j.team.findIndex(x => x.uid === teamUid),
    b = j.storage.findIndex(x => x.uid === storageUid);
  if (a < 0 || b < 0) return false;
  if (!j.team.some((x, i) => i !== a && x.hp > 0) && j.storage[b].hp <= 0) return false;
  const t = j.team[a];
  j.team[a] = j.storage[b];
  j.storage[b] = t;
  return true;
}
export function canRelease(j: Journal, uid: string): { ok: boolean; why?: string } {
  const f = findCreature(j, uid);
  if (!f) return { ok: false, why: 'Not found.' };
  if (f.c.lock) return { ok: false, why: 'Unlock it first.' };
  const sp = SPECIES_BY_ID[f.c.species];
  if (sp.rarity === 'legend' || (sp.rarity === 'starter' && f.c.caught === 'starter'))
    return { ok: false, why: 'This creature is bound to your story and cannot be released.' };
  if (f.where === 'team' && (j.team.length <= 1 || !j.team.some(x => x.uid !== uid && x.hp > 0)))
    return { ok: false, why: 'Your team needs another able creature first.' };
  return { ok: true };
}
export function release(j: Journal, uid: string): boolean {
  if (!canRelease(j, uid).ok) return false;
  const f = findCreature(j, uid)!;
  (f.where === 'team' ? j.team : j.storage).splice(f.idx, 1);
  admitWaiting(j);
  return true;
}
export function restoreTeam(j: Journal) {
  for (const c of [...j.team, ...j.storage]) c.hp = maxHp(c);
  j.restBerries = 0;
}
export function shareBerry(j: Journal, uid: string): boolean {
  const f = findCreature(j, uid);
  if (!f || (j.items.berry ?? 0) <= 0 || j.restBerries >= BERRIES_PER_REST) return false;
  j.items.berry--;
  j.restBerries++;
  addBond(f.c, ITEM.berry.amount ?? 6);
  return true;
}
export const dexCounts = (j: Journal) => ({ seen: Object.keys(j.seen).length, owned: Object.keys(j.owned).length, total: SPECIES.length });
export const addItem = (j: Journal, id: string, n = 1) => {
  j.items[id] = (j.items[id] ?? 0) + n;
  if (j.items[id] <= 0) delete j.items[id];
};
/** How many creatures wear this charm; the ones owned beyond that lie in the bag. */
export const charmsWorn = (j: Journal, id: string) => [...j.team, ...j.storage].filter(c => c.charm === id).length;
export const charmsFree = (j: Journal, id: string) => (j.charms[id] ?? 0) - charmsWorn(j, id);
/** Puts a charm on a creature, or takes it off. The last free one is needed; another creature never loses its own. */
export function wearCharm(j: Journal, uid: string, id: string | null): boolean {
  const c = findCreature(j, uid)?.c;
  if (!c || (id && id !== c.charm && charmsFree(j, id) <= 0)) return false;
  if (id) c.charm = id;
  else delete c.charm;
  return true;
}
export const addCharm = (j: Journal, id: string) => {
  j.charms[id] = (j.charms[id] ?? 0) + 1;
};
/** Equip a known technique into a slot; a creature always keeps at least one technique. */
export function equipMove(c: Creature, slot: number, move: MoveId): boolean {
  if (!c.known.includes(move) || slot < 0 || slot > 3 || slot > c.moves.length) return false;
  const at = c.moves.indexOf(move);
  if (at >= 0) {
    if (at === slot) return true;
    c.moves[at] = c.moves[slot];
  }
  c.moves[slot] = move;
  c.moves = c.moves.filter(Boolean);
  return true;
}
