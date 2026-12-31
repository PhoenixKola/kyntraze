/** Match rules for ruleset cv-0.2: 2 to 8 seats (seat 0 is the local human), one shared finite pool, Aether economy, 5-offer shop, 8-cell bench, board cap equal to level plus doctrine bonuses, relics, doctrines, neutral rounds, pairings with an echo for the odd seat, elimination and final placements.
 *  Every action validates first and mutates only on success; a refused action changes nothing. Purchases and sales that can merge are simulated on a copy of the seat and committed atomically, so gear is never lost and the bench is never overfilled. */
import { RANK_STAT, TIER_COUNT, UNIT, UNITS, ORIGINS, ROLES } from '../content/units';
import { DOCTRINE, DOCTRINES, type Economy } from '../content/doctrines';
import type { Neutral } from '../content/neutrals';
import { SHORT, doctrineAfter, lossRound, neutralAt } from './pace';
import { addMods, type Mods } from '../content/mods';
import { INVENTORY, RELIC, RELICS, SLOTS_PER_UNIT, relicFits } from '../content/relics';
import { TRAIT, activeTraits, traitsOf, type TraitId, type TraitState } from '../content/synergy';
import { simulate } from './battle';
import { RULES_VERSION, type BattleResult, type BattleSpec } from './battle/shared';
import { isNear, mirror, rowOf } from './hex';
import { Rng, hash32 } from './rng';

export const RULES = {
  version: RULES_VERSION,
  integrity: 80,
  aether: 10,
  level: 2,
  maxLevel: 8,
  bench: 8,
  shop: 5,
  reroll: 2,
  xpBuy: 4,
  xpCost: 4,
  xpPerRound: 2,
  xpNeed: [4, 6, 10, 16, 24, 36],
  baseIncome: 5,
  interestCap: 3,
  prepSeconds: 45,
  trialRounds: 6,
  maxRounds: 30,
  neutralFail: 2,
  neutralAether: 2,
  maxSeats: 8,
  dmgBase: 4,
  dmgRamp: 2,
  dmgCap: 28,
  odds: {
    2: [80, 20, 0, 0, 0],
    3: [60, 35, 5, 0, 0],
    4: [45, 35, 18, 2, 0],
    5: [30, 40, 25, 5, 0],
    6: [20, 35, 30, 13, 2],
    7: [15, 25, 35, 20, 5],
    8: [10, 20, 30, 30, 10],
  } as Record<number, number[]>,
} as const;
export type Seat = number;
export interface Piece {
  uid: number;
  def: string;
  rank: 1 | 2 | 3 /** relic instance ids */;
  gear: number[];
}
export type RewardOption = { kind: 'aether'; n: number } | { kind: 'relic'; relic: string };
export type Pending = { kind: 'reward'; neutral: string; options: RewardOption[] } | { kind: 'doctrine'; options: string[]; round: number };
export interface SeatState {
  id: Seat;
  human: boolean;
  integrity: number;
  aether: number;
  level: number;
  xp: number;
  pieces: Record<number, Piece>;
  board: Record<number, number>;
  bench: (number | null)[];
  shop: (string | null)[];
  locked: boolean;
  wins: number;
  losses: number;
  streak: { kind: 'win' | 'loss' | null; n: number };
  shopSeq: number;
  inventory: number[];
  doctrines: string[];
  pending: Pending[];
  eliminated: boolean;
  freeUsed: boolean;
  out: number;
}
export interface PairOutcome {
  a: Seat;
  b: Seat | null;
  echo: boolean;
  winner: Seat | null;
  reason: BattleResult['reason'];
  hash: number;
  ticks: number;
  survivors: [number, number];
  damage: [number, number];
  neutral: string | null;
}
export interface RoundResult {
  round: number;
  kind: 'neutral' | 'pvp';
  foe: Seat | null;
  neutral: string | null;
  echo: boolean;
  winner: Seat | null;
  reason: BattleResult['reason'];
  hash: number;
  damage: number[];
  income: number[];
  survivors: [number, number];
  ticks: number;
  pairs: PairOutcome[];
}
export interface Match {
  v: 2;
  rules: string;
  seed: number;
  round: number;
  /** the short tournament, see pace.ts */ short?: true;
  /** which encounters the Rift host has taken, see pace.ts */ rift?: number;
  roundCap: number;
  phase: 'prep' | 'combat' | 'over';
  seats: SeatState[];
  pool: Record<string, number>;
  nextUid: number;
  relics: Record<number, string>;
  nextRelic: number;
  last: RoundResult | null;
  history: RoundResult[];
  outcome: PairOutcome[] | null;
  winner: Seat | null;
  placements: Seat[];
  botSeq: number;
  eliminations: number;
  /** the exact specs and seed of every fight of the round being resolved, so any pairing can be replayed to the same hash */ fights: FightLog[];
  /** online only: a server-side secret that seeds the fights, so the fight seeds sent to clients reveal nothing about the shop stream */ fightKey?: number;
}
export interface FightLog {
  a: Seat;
  b: Seat | null;
  neutral: string | null;
  specs: BattleSpec[];
  seed: number;
}
export type Loc = { bench: number } | { cell: number };
export type Done = { ok: true } | { ok: false; reason: string };
const ok: Done = { ok: true },
  no = (reason: string): Done => ({ ok: false, reason });

export const costOf = (def: string) => UNIT[def].tier;
export const copies = (rank: number) => 3 ** (rank - 1);
export const budget = (def: string) => TIER_COUNT[UNIT[def].tier];
export const fielded = (s: SeatState) => Object.keys(s.board).length;

/* ------------------------------------------------------------------------------------ doctrine-driven numbers */
const econ = (
  s: SeatState,
): Required<Pick<Economy, 'interestCap' | 'xpCost' | 'income' | 'incomeOnLoss' | 'sellBonus'>> & { freeReroll: boolean } => {
  const e: { interestCap: number; xpCost: number; income: number; incomeOnLoss: number; sellBonus: number; freeReroll: boolean } = {
    interestCap: RULES.interestCap,
    xpCost: RULES.xpCost,
    income: 0,
    incomeOnLoss: 0,
    sellBonus: 0,
    freeReroll: false,
  };
  for (const id of s.doctrines) {
    const x = DOCTRINE[id].economy;
    if (!x) continue;
    e.interestCap += x.interestCap ?? 0;
    if (x.xpCost !== undefined) e.xpCost = Math.min(e.xpCost, x.xpCost);
    e.income += x.income ?? 0;
    e.incomeOnLoss += x.incomeOnLoss ?? 0;
    e.sellBonus += x.sellBonus ?? 0;
    if (x.freeReroll) e.freeReroll = true;
  }
  return e;
};
export const cap = (s: SeatState) => s.level + s.doctrines.reduce((n, id) => n + (DOCTRINE[id].capBonus ?? 0), 0);
export const xpCostOf = (s: SeatState) => econ(s).xpCost;
export const rerollCost = (s: SeatState) => (econ(s).freeReroll && !s.freeUsed ? 0 : RULES.reroll);
export const sellValue = (def: string, rank: number, bonus = 0) => {
  const c = costOf(def);
  return (rank === 1 ? c : rank === 2 ? 3 * c - 1 : 9 * c - 3) + bonus;
};
export const sellValueFor = (s: SeatState, p: Piece) => sellValue(p.def, p.rank, econ(s).sellBonus);
export const xpToNext = (s: SeatState) => (s.level >= RULES.maxLevel ? 0 : RULES.xpNeed[s.level - 2] - s.xp);
export const interest = (s: SeatState) => Math.min(econ(s).interestCap, Math.floor(s.aether / 10));
const streakBonus = (n: number) => (n >= 5 ? 2 : n >= 3 ? 1 : 0);
/** what the next round pays for sure, and what a result would add on top; nothing here assumes a future win */
export function incomeBreakdown(s: SeatState, short = false) {
  const e = econ(s),
    base = RULES.baseIncome + (short ? SHORT.income : 0),
    intr = interest(s),
    sure = base + intr + e.income,
    sk = s.streak.kind;
  return {
    base,
    interest: intr,
    doctrine: e.income,
    sure,
    streakKind: sk,
    streakLen: s.streak.n,
    streakIfContinued: sk ? streakBonus(s.streak.n + 1) : 0,
    winBonus: 1,
  };
}
const shopOdds = (s: SeatState) => RULES.odds[Math.min(RULES.maxLevel, Math.max(2, s.level))];

/* ------------------------------------------------------------------------------------ creation */
function blankSeat(id: Seat, human: boolean): SeatState {
  return {
    id,
    human,
    integrity: RULES.integrity,
    aether: RULES.aether,
    level: RULES.level,
    xp: 0,
    pieces: {},
    board: {},
    bench: Array(RULES.bench).fill(null),
    shop: Array(RULES.shop).fill(null),
    locked: false,
    wins: 0,
    losses: 0,
    streak: { kind: null, n: 0 },
    shopSeq: 0,
    inventory: [],
    doctrines: [],
    pending: [],
    eliminated: false,
    freeUsed: false,
    out: -1,
  };
}
export function newMatch(seed: number, seats = 2, roundCap: number = seats === 2 ? RULES.trialRounds : RULES.maxRounds): Match {
  const pool: Record<string, number> = {};
  for (const u of UNITS) pool[u.id] = budget(u.id);
  const m: Match = {
    v: 2,
    rules: RULES.version,
    seed: seed >>> 0,
    rift: hash32(seed, 'rift') & 63,
    round: 1,
    roundCap,
    phase: 'prep',
    seats: Array.from({ length: Math.max(2, Math.min(RULES.maxSeats, seats)) }, (_, i) => blankSeat(i, i === 0)),
    pool,
    nextUid: 1,
    relics: {},
    nextRelic: 1,
    last: null,
    history: [],
    outcome: null,
    winner: null,
    placements: [],
    botSeq: 0,
    eliminations: 0,
    fights: [],
  };
  for (const s of m.seats) rollShop(m, s);
  return m;
}
export const alive = (m: Match) => m.seats.filter(s => !s.eliminated);

/** every copy of every unit is in the pool, a shop offer or a piece; returns the first discrepancy */
export function conservation(m: Match): string | null {
  const held: Record<string, number> = {};
  for (const u of UNITS) held[u.id] = m.pool[u.id];
  for (const s of m.seats) {
    for (const p of Object.values(s.pieces)) held[p.def] += copies(p.rank);
    for (const o of s.shop) if (o) held[o]++;
  }
  for (const u of UNITS) {
    if (m.pool[u.id] < 0) return `${u.id} pool negative`;
    if (held[u.id] !== budget(u.id)) return `${u.id}: ${held[u.id]} of ${budget(u.id)}`;
  }
  return relicConservation(m);
}
/** every live relic instance is in exactly one inventory or one unit's gear */
export function relicConservation(m: Match): string | null {
  const seen = new Set<number>();
  for (const s of m.seats) {
    if (s.inventory.length > INVENTORY) return `seat ${s.id} inventory overflow`;
    for (const r of s.inventory) {
      if (seen.has(r)) return `relic ${r} twice`;
      seen.add(r);
      if (!m.relics[r]) return `relic ${r} unknown`;
    }
    for (const p of Object.values(s.pieces)) {
      if (p.gear.length > SLOTS_PER_UNIT) return `unit ${p.uid} over slots`;
      for (const r of p.gear) {
        if (seen.has(r)) return `relic ${r} twice`;
        seen.add(r);
        if (!m.relics[r]) return `relic ${r} unknown`;
      }
    }
  }
  for (const r of Object.keys(m.relics)) if (!seen.has(Number(r))) return `relic ${r} lost`;
  return null;
}

/* ------------------------------------------------------------------------------------ shop */
function releaseShop(m: Match, s: SeatState) {
  s.shop = s.shop.map(o => {
    if (o) m.pool[o]++;
    return null;
  });
}
/** per seat and round stream: the draw never depends on what any other seat did first */
function rollShop(m: Match, s: SeatState): void {
  releaseShop(m, s);
  const rng = new Rng(hash32(m.seed, 'shop', s.id, m.round, s.shopSeq++)),
    odds = shopOdds(s);
  for (let i = 0; i < RULES.shop; i++) {
    const have = [1, 2, 3, 4, 5].map(t => UNITS.filter(u => u.tier === t && m.pool[u.id] > 0)),
      w = odds.map((o, t) => (have[t].length ? o : 0));
    let tot = w.reduce((a, b) => a + b, 0);
    if (tot === 0) {
      const w2: number[] = have.map(h => (h.length ? 1 : 0));
      tot = w2.reduce((a, b) => a + b, 0);
      if (tot === 0) continue;
      w.splice(0, 5, ...w2);
    }
    let r = rng.next() * tot,
      tier = 0;
    for (; tier < 4; tier++) {
      if (r < w[tier]) break;
      r -= w[tier];
    }
    while (tier > 0 && w[tier] === 0) tier--;
    if (!have[tier].length) continue;
    const cands = have[tier],
      n = cands.reduce((a, u) => a + m.pool[u.id], 0);
    let k = rng.next() * n,
      pick = cands[cands.length - 1];
    for (const u of cands) {
      if (k < m.pool[u.id]) {
        pick = u;
        break;
      }
      k -= m.pool[u.id];
    }
    m.pool[pick.id]--;
    s.shop[i] = pick.id;
  }
}
const prepOk = (m: Match, s: SeatState): Done | null =>
  m.phase !== 'prep' ? no('Combat has started.') : s.eliminated ? no('This seat has been eliminated.') : null;
export function reroll(m: Match, seat: Seat): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  const cost = rerollCost(s);
  if (s.aether < cost) return no(`A reroll costs ${RULES.reroll} Aether.`);
  s.aether -= cost;
  if (cost === 0) s.freeUsed = true;
  rollShop(m, s);
  return ok;
}
export function setLock(m: Match, seat: Seat, on: boolean): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  s.locked = on;
  return ok;
}

/* ------------------------------------------------------------------------------------ pieces */
export const locOf = (s: SeatState, uid: number): Loc | null => {
  const b = s.bench.indexOf(uid);
  if (b >= 0) return { bench: b };
  for (const [c, u] of Object.entries(s.board)) if (u === uid) return { cell: Number(c) };
  return null;
};
type Work = {
  pieces: Record<number, Piece>;
  board: Record<number, number>;
  bench: (number | null)[];
  inventory: number[];
  nextUid: number;
};
const cloneWork = (s: SeatState, nextUid: number): Work => ({
  pieces: Object.fromEntries(Object.entries(s.pieces).map(([k, p]) => [k, { ...p, gear: [...p.gear] }])),
  board: { ...s.board },
  bench: [...s.bench],
  inventory: [...s.inventory],
  nextUid,
});
const wLoc = (w: Work, uid: number): Loc | null => {
  const b = w.bench.indexOf(uid);
  if (b >= 0) return { bench: b };
  for (const [c, u] of Object.entries(w.board)) if (u === uid) return { cell: Number(c) };
  return null;
};
function wRemove(w: Work, uid: number, keepGear = false): void {
  const l = wLoc(w, uid);
  if (l) {
    if ('bench' in l) w.bench[l.bench] = null;
    else delete w.board[l.cell];
  }
  if (!keepGear) w.inventory.push(...w.pieces[uid].gear);
  delete w.pieces[uid];
}
/** three identical pieces of one rank merge into one of the next rank; the survivor is the deployed copy first, then the lowest uid, and keeps its gear. Returns false when the returned gear does not fit */
function wCombine(w: Work): boolean {
  for (let again = true; again; ) {
    again = false;
    for (const def of Object.keys(UNIT))
      for (const rank of [1, 2] as const) {
        const ps = Object.values(w.pieces)
          .filter(p => p.def === def && p.rank === rank)
          .sort(
            (a, b) =>
              (wLoc(w, a.uid) && 'cell' in wLoc(w, a.uid)! ? 0 : wLoc(w, a.uid) ? 1 : 2) -
                (wLoc(w, b.uid) && 'cell' in wLoc(w, b.uid)! ? 0 : wLoc(w, b.uid) ? 1 : 2) || a.uid - b.uid,
          );
        if (ps.length >= 3) {
          const t = ps[0];
          wRemove(w, ps[1].uid);
          wRemove(w, ps[2].uid);
          t.rank = (rank + 1) as 2 | 3;
          again = true;
          if (w.inventory.length > INVENTORY) return false;
        }
      }
  }
  return w.inventory.length <= INVENTORY;
}
/** simulates buying `def` and returns the resulting state, or why it cannot be done */
function tryAdd(s: SeatState, nextUid: number, def: string): { w: Work; uid: number } | string {
  const w = cloneWork(s, nextUid),
    p: Piece = { uid: w.nextUid++, def, rank: 1, gear: [] };
  w.pieces[p.uid] = p;
  const b = w.bench.indexOf(null);
  if (b >= 0) w.bench[b] = p.uid;
  if (!wCombine(w)) return 'Merging would return more relics than your inventory can hold. Free an inventory slot first.';
  if (w.pieces[p.uid] && !wLoc(w, p.uid)) {
    const f = w.bench.indexOf(null);
    if (f < 0) return 'Your bench is full.';
    w.bench[f] = p.uid;
  }
  if (w.pieces[p.uid] && !wLoc(w, p.uid)) return 'Your bench is full.';
  return { w, uid: p.uid };
}
export function canBuy(m: Match, seat: Seat, slot: number): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  const def = s.shop[slot];
  if (!def) return no('That offer is empty.');
  if (s.pending.length) return no('Choose your reward first.');
  if (s.aether < costOf(def)) return no(`Not enough Aether: ${UNIT[def].name} costs ${costOf(def)}.`);
  const r = tryAdd(s, m.nextUid, def);
  return typeof r === 'string' ? no(r) : ok;
}
export function buy(m: Match, seat: Seat, slot: number): Done {
  const c = canBuy(m, seat, slot);
  if (!c.ok) return c;
  const s = m.seats[seat],
    def = s.shop[slot]!,
    r = tryAdd(s, m.nextUid, def) as { w: Work; uid: number };
  s.aether -= costOf(def);
  s.shop[slot] = null;
  s.pieces = r.w.pieces;
  s.board = r.w.board;
  s.bench = r.w.bench;
  s.inventory = r.w.inventory;
  m.nextUid = r.w.nextUid;
  return ok;
}
export function canSell(m: Match, seat: Seat, uid: number): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  const p = s.pieces[uid];
  if (!p) return no('No such unit.');
  if (s.inventory.length + p.gear.length > INVENTORY)
    return no(
      `Selling returns ${p.gear.length} relic${p.gear.length > 1 ? 's' : ''}, but your inventory has only ${INVENTORY - s.inventory.length} free slot${INVENTORY - s.inventory.length === 1 ? '' : 's'}.`,
    );
  return ok;
}
export function sell(m: Match, seat: Seat, uid: number): Done {
  const c = canSell(m, seat, uid);
  if (!c.ok) return c;
  const s = m.seats[seat],
    p = s.pieces[uid];
  s.aether += sellValueFor(s, p);
  m.pool[p.def] += copies(p.rank);
  s.inventory.push(...p.gear);
  const l = locOf(s, uid);
  if (l) {
    if ('bench' in l) s.bench[l.bench] = null;
    else delete s.board[l.cell];
  }
  delete s.pieces[uid];
  return ok;
}
export function buyXp(m: Match, seat: Seat): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  if (s.level >= RULES.maxLevel) return no('You are at the top level.');
  const cost = xpCostOf(s);
  if (s.aether < cost) return no(`Training costs ${cost} Aether.`);
  s.aether -= cost;
  gainXp(s, RULES.xpBuy);
  return ok;
}
function gainXp(s: SeatState, n: number) {
  s.xp += n;
  while (s.level < RULES.maxLevel && s.xp >= RULES.xpNeed[s.level - 2]) {
    s.xp -= RULES.xpNeed[s.level - 2];
    s.level++;
  }
  if (s.level >= RULES.maxLevel) s.xp = 0;
}

/* ------------------------------------------------------------------------------------ placement */
function move(board: Record<number, number>, bench: (number | null)[], uid: number, to: Loc): void {
  let from: Loc | null = null;
  const b = bench.indexOf(uid);
  if (b >= 0) from = { bench: b };
  else for (const [c, u] of Object.entries(board)) if (u === uid) from = { cell: Number(c) };
  const occupant = 'bench' in to ? bench[to.bench] : (board[to.cell] ?? null);
  if (occupant === uid || !from) return;
  const put = (l: Loc, u: number | null) => {
    if ('bench' in l) bench[l.bench] = u;
    else if (u === null) delete board[l.cell];
    else board[l.cell] = u;
  };
  put(to, uid);
  put(from, occupant);
}
export function canPlace(m: Match, seat: Seat, uid: number, to: Loc): Done {
  const s = m.seats[seat];
  if (m.phase !== 'prep') return no('The formation is locked.');
  if (s.eliminated) return no('This seat has been eliminated.');
  if (!s.pieces[uid]) return no('No such unit.');
  if ('cell' in to && !isNear(to.cell)) return no('Deploy on your own half of the board.');
  if ('bench' in to && (to.bench < 0 || to.bench >= RULES.bench)) return no('No such bench slot.');
  const board = { ...s.board },
    bench = [...s.bench];
  move(board, bench, uid, to);
  const defs = Object.values(board).map(u => s.pieces[u].def);
  if (new Set(defs).size !== defs.length) return no('Only one copy of each unit can take the field.');
  if (defs.length > cap(s) && defs.length > fielded(s))
    return no(`Your field is full (${cap(s)}). Raise your level or bench a unit first.`);
  return ok;
}
export function place(m: Match, seat: Seat, uid: number, to: Loc): Done {
  const r = canPlace(m, seat, uid, to);
  if (!r.ok) return r;
  const s = m.seats[seat];
  move(s.board, s.bench, uid, to);
  return ok;
}

/* ------------------------------------------------------------------------------------ relics */
export function grantRelic(m: Match, s: SeatState, relic: string): number | null {
  if (s.inventory.length >= INVENTORY) return null;
  const id = m.nextRelic++;
  m.relics[id] = relic;
  s.inventory.push(id);
  return id;
}
export function canEquip(m: Match, seat: Seat, inst: number, uid: number): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  const p = s.pieces[uid];
  if (!p) return no('No such unit.');
  if (!s.inventory.includes(inst)) return no('That relic is not in your inventory.');
  const r = RELIC[m.relics[inst]],
    d = UNIT[p.def];
  if (p.gear.length >= SLOTS_PER_UNIT) return no(`${d.name} already wears ${SLOTS_PER_UNIT} relics.`);
  const fit = relicFits(r, d);
  if (!fit.ok) return no(fit.reason);
  if (p.gear.some(g => m.relics[g] === r.id)) return no(`${d.name} already wears ${r.name}.`);
  if (r.exclusive && p.gear.some(g => RELIC[m.relics[g]].exclusive === r.exclusive))
    return no(`${d.name} already wears a relic of the same kind as ${r.name}.`);
  return ok;
}
export function equip(m: Match, seat: Seat, inst: number, uid: number): Done {
  const c = canEquip(m, seat, inst, uid);
  if (!c.ok) return c;
  const s = m.seats[seat];
  s.inventory.splice(s.inventory.indexOf(inst), 1);
  s.pieces[uid].gear.push(inst);
  return ok;
}
export function unequip(m: Match, seat: Seat, uid: number, inst: number): Done {
  const s = m.seats[seat],
    bad = prepOk(m, s);
  if (bad) return bad;
  const p = s.pieces[uid];
  if (!p?.gear.includes(inst)) return no('That unit is not wearing that relic.');
  if (s.inventory.length >= INVENTORY) return no('Your inventory is full.');
  p.gear.splice(p.gear.indexOf(inst), 1);
  s.inventory.push(inst);
  return ok;
}

/* ------------------------------------------------------------------------------------ traits and battle modifiers */
export function fieldedDefs(s: SeatState): string[] {
  return Object.values(s.board).map(u => s.pieces[u].def);
}
/** doctrines can add one virtual member to the most represented origin or role (ties: first in order) */
function virtualCounts(s: SeatState, defs = fieldedDefs(s)): Partial<Record<TraitId, number>> {
  const v: Partial<Record<TraitId, number>> = {},
    set = [...new Set(defs)];
  const top = (ids: readonly TraitId[]) => {
    let best: TraitId | null = null,
      n = 0;
    for (const id of ids) {
      const c = set.filter(d => traitsOf(d).includes(id)).length;
      if (c > n) {
        n = c;
        best = id;
      }
    }
    return best;
  };
  for (const id of s.doctrines) {
    const k = DOCTRINE[id].virtual;
    if (!k) continue;
    const t = top(k === 'origin' ? ORIGINS : ROLES);
    if (t) v[t] = (v[t] ?? 0) + 1;
  }
  return v;
}
export const traitStates = (s: SeatState, defs = fieldedDefs(s)): TraitState[] => activeTraits(defs, virtualCounts(s, defs));
/** the full modifier bundle of one fielded piece: traits it carries, its relics, doctrines whose condition it meets */
export function modsOf(m: Match, s: SeatState, uid: number, defs = fieldedDefs(s), states = traitStates(s, defs)): Partial<Mods> {
  const p = s.pieces[uid],
    d = UNIT[p.def],
    loc = locOf(s, uid);
  let out: Partial<Mods> = {};
  for (const t of states) {
    if (t.tier < 0) continue;
    if (traitsOf(p.def).includes(t.id)) out = addMods(out, TRAIT[t.id].tiers[t.tier].mods);
  }
  for (const g of p.gear) out = addMods(out, RELIC[m.relics[g]].mods);
  const row = loc && 'cell' in loc ? rowOf(loc.cell) : -1,
    solo = defs.filter(x => UNIT[x].origin === d.origin).length === 1;
  for (const id of s.doctrines) {
    const dc = DOCTRINE[id];
    if (!dc.mods) continue;
    const w = dc.where ?? 'all';
    if (w === 'front' && row > 5) continue;
    if (w === 'back' && row < 6) continue;
    if (w === 'solo' && !solo) continue;
    out = addMods(out, dc.mods);
  }
  return out;
}
export const statsOf = (def: string, rank: 1 | 2 | 3, mods: Partial<Mods> = {}) => {
  const d = UNIT[def],
    k = RANK_STAT[rank];
  return {
    hp: Math.floor(d.hp * k * (1 + (mods.hpPct ?? 0) / 100)),
    atk: Math.floor(d.atk * k * (1 + (mods.atkPct ?? 0) / 100)),
    armor: d.armor + (mods.armor ?? 0),
    resist: d.resist + (mods.resist ?? 0),
  };
};

/* ------------------------------------------------------------------------------------ pairings and battles */
export function seatSpecs(m: Match, s: SeatState, side: 0 | 1): BattleSpec[] {
  const defs = fieldedDefs(s),
    states = traitStates(s, defs),
    out: BattleSpec[] = [];
  for (const [c, u] of Object.entries(s.board)) {
    const p = s.pieces[u];
    out.push({
      uid: p.uid,
      def: p.def,
      rank: p.rank,
      side,
      cell: side === 0 ? Number(c) : mirror(Number(c)),
      mods: modsOf(m, s, u, defs, states),
    });
  }
  return out;
}
export function neutralSpecs(n: Neutral): BattleSpec[] {
  return n.units.map((u, i) => ({
    uid: 200000 + i,
    def: u.def,
    rank: u.rank,
    side: 1 as const,
    cell: u.cell,
    mods: { hpPct: u.hpPct ?? 0, atkPct: u.atkPct ?? 0 },
  }));
}
/** the specs the local seat fights this round (used by the Trial to preview and by tests) */
export function battleSpecs(m: Match, seat: Seat = 0): BattleSpec[] {
  const n = neutralAt(m);
  if (n) return [...seatSpecs(m, m.seats[seat], 0), ...neutralSpecs(n)];
  const foe = pairingsFor(m).find(p => p.a === seat || p.b === seat);
  if (!foe) return seatSpecs(m, m.seats[seat], 0);
  const mine = foe.a === seat ? foe.a : foe.b!,
    other = foe.a === seat ? (foe.b ?? echoOf(m, seat)) : foe.a;
  return [...seatSpecs(m, m.seats[mine], 0), ...seatSpecs(m, m.seats[other!], 1)];
}
export const echoOf = (m: Match, seat: Seat): Seat | null => {
  const others = alive(m).filter(s => s.id !== seat);
  return others.length ? others[hash32(m.seed, 'echo', m.round, seat) % others.length].id : null;
};
/** alive seats shuffled by a dedicated stream, avoiding last round's pairs when it can; an odd seat fights an echo of another seat's formation */
export function pairingsFor(m: Match): { a: Seat; b: Seat | null }[] {
  const live = alive(m).map(s => s.id),
    prev = new Set<string>();
  for (const p of m.history[m.history.length - 1]?.pairs ?? [])
    if (p.b !== null && !p.echo) prev.add(`${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`);
  let best: { a: Seat; b: Seat | null }[] = [],
    bestRepeat = 99;
  for (let t = 0; t < 8; t++) {
    const rng = new Rng(hash32(m.seed, 'pair', m.round, t)),
      order = [...live];
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const pairs: { a: Seat; b: Seat | null }[] = [];
    for (let i = 0; i + 1 < order.length; i += 2) pairs.push({ a: Math.min(order[i], order[i + 1]), b: Math.max(order[i], order[i + 1]) });
    if (order.length % 2) pairs.push({ a: order[order.length - 1], b: null });
    const rep = pairs.filter(p => p.b !== null && prev.has(`${p.a}-${p.b}`)).length;
    if (rep < bestRepeat) {
      bestRepeat = rep;
      best = pairs;
    }
    if (rep === 0) break;
  }
  return best.sort((x, y) => x.a - y.a);
}
const lossDamage = (round: number, survivors: number) =>
  Math.min(RULES.dmgCap, RULES.dmgBase + Math.floor(round / RULES.dmgRamp) + survivors);

/** locks every formation and fights the round for all seats; returns the local seat's battle for playback. Nothing is applied to the roster until `resolve` */
export function fight(m: Match, seat: Seat = 0, tap?: (f: FightLog, r: BattleResult) => void): BattleResult | null {
  if (m.phase !== 'prep') return null;
  for (const s of m.seats)
    while (s.pending.length) {
      if (!choose(m, s.id, firstLegal(s)).ok) s.pending.shift();
    }
  m.phase = 'combat';
  const neutral = neutralAt(m),
    outcome: PairOutcome[] = [];
  let view: BattleResult | null = null,
    viewPair: PairOutcome | null = null;
  m.fights = [];
  const run = (specs: BattleSpec[], key: number, a: Seat, b: Seat | null, nid: string | null) => {
    const seed = hash32(m.fightKey ?? m.seed, 'fight', m.round, key),
      f: FightLog = { a, b, neutral: nid, specs, seed };
    m.fights.push(f);
    const r = simulate(specs, seed);
    tap?.(f, r);
    return r;
  };
  const count = (r: BattleResult, a: number[]): [number, number] => {
    let x = 0,
      y = 0;
    for (const u of r.survivors) {
      if (a.includes(u)) x++;
      else y++;
    }
    return [x, y];
  };
  if (neutral) {
    for (const s of alive(m)) {
      const specs = [...seatSpecs(m, s, 0), ...neutralSpecs(neutral)];
      const r = run(specs, s.id, s.id, null, neutral.id),
        mine = specs.filter(x => x.side === 0).map(x => x.uid),
        sv = count(r, mine);
      const won = r.winner === 0,
        o: PairOutcome = {
          a: s.id,
          b: null,
          echo: false,
          winner: won ? s.id : null,
          reason: r.reason,
          hash: r.hash,
          ticks: r.ticks,
          survivors: sv,
          damage: [won ? 0 : RULES.neutralFail, 0],
          neutral: neutral.id,
        };
      if (!won && r.winner === null) o.damage = [0, 0];
      outcome.push(o);
      if (s.id === seat) {
        view = r;
        viewPair = o;
      }
    }
  } else {
    for (const [i, p] of pairingsFor(m).entries()) {
      const other = p.b ?? echoOf(m, p.a);
      if (other === null) continue;
      const specs = [...seatSpecs(m, m.seats[p.a], 0), ...seatSpecs(m, m.seats[other], 1)],
        r = run(specs, i, p.a, p.b, null),
        mine = specs.filter(x => x.side === 0).map(x => x.uid),
        sv = count(r, mine);
      const dmg: [number, number] = [0, 0];
      let winner: Seat | null = null;
      if (r.winner !== null) {
        winner = r.winner === 0 ? p.a : other;
        const lose = r.winner === 0 ? 1 : 0;
        dmg[lose] = lossDamage(lossRound(m), sv[r.winner]);
      } else dmg[0] = dmg[1] = 1;
      outcome.push({
        a: p.a,
        b: p.b,
        echo: p.b === null,
        winner,
        reason: r.reason,
        hash: r.hash,
        ticks: r.ticks,
        survivors: sv,
        damage: p.b === null ? [dmg[0], 0] : dmg,
        neutral: null,
      });
      if (p.a === seat) {
        view = r;
        viewPair = outcome[outcome.length - 1];
      }
    }
  }
  m.outcome = outcome;
  const vp = viewPair ?? outcome[0] ?? null;
  if (vp) {
    const viewPair = vp,
      foe = viewPair.b,
      sv = viewPair.survivors;
    const damage = Array(m.seats.length).fill(0);
    for (const o of outcome) {
      damage[o.a] += o.damage[0];
      if (o.b !== null) damage[o.b] += o.damage[1];
    }
    m.last = {
      round: m.round,
      kind: neutral ? 'neutral' : 'pvp',
      foe: neutral ? null : (foe ?? echoOf(m, seat)),
      neutral: neutral?.id ?? null,
      echo: viewPair.echo,
      winner: viewPair.winner,
      reason: viewPair.reason,
      hash: view?.hash ?? viewPair.hash,
      damage,
      income: Array(m.seats.length).fill(0),
      survivors: sv,
      ticks: view?.ticks ?? viewPair.ticks,
      pairs: outcome,
    };
  }
  return view;
}
const firstLegal = (s: SeatState): number => {
  const p = s.pending[0];
  if (p.kind === 'doctrine') return 0;
  const i = p.options.findIndex(o => o.kind === 'aether' || s.inventory.length < INVENTORY);
  return Math.max(0, i);
};

/* ------------------------------------------------------------------------------------ rewards and doctrines */
export function canChoose(m: Match, seat: Seat, index: number): Done {
  const s = m.seats[seat],
    p = s.pending[0];
  if (!p) return no('There is nothing to choose.');
  if (index < 0 || index >= p.options.length) return no('No such option.');
  if (p.kind === 'reward') {
    const o = p.options[index];
    if (o.kind === 'relic' && s.inventory.length >= INVENTORY) return no('Your inventory is full: take the Aether or free a slot first.');
  }
  return ok;
}
export function choose(m: Match, seat: Seat, index: number): Done {
  const c = canChoose(m, seat, index);
  if (!c.ok) return c;
  const s = m.seats[seat],
    p = s.pending.shift()!;
  if (p.kind === 'reward') {
    const o = p.options[index];
    if (o.kind === 'aether') s.aether += o.n;
    else grantRelic(m, s, o.relic);
  } else {
    const id = p.options[index];
    s.doctrines.push(id);
    const e = DOCTRINE[id].economy;
    if (e?.aether) s.aether += e.aether;
  }
  return ok;
}
function rewardFor(m: Match, s: SeatState, n: Neutral): Pending {
  const rng = new Rng(hash32(m.seed, 'reward', s.id, m.round)),
    defs = Object.values(s.pieces).map(p => UNIT[p.def]);
  const eligible = RELICS.filter(r => !defs.length || defs.some(d => relicFits(r, d).ok)),
    pool = [...(eligible.length >= 2 ? eligible : RELICS)],
    pair: string[] = [];
  while (pair.length < 2 && pool.length) pair.push(pool.splice(rng.int(pool.length), 1)[0].id);
  const options: RewardOption[] =
    n.round === 1
      ? pair.map(relic => ({ kind: 'relic' as const, relic }))
      : [{ kind: 'aether' as const, n: RULES.neutralAether }, ...pair.map(relic => ({ kind: 'relic' as const, relic }))];
  return { kind: 'reward', neutral: n.id, options };
}
function doctrineFor(m: Match, s: SeatState, round: number): Pending {
  const rng = new Rng(hash32(m.seed, 'doctrine', s.id, round)),
    left = DOCTRINES.filter(d => !s.doctrines.includes(d.id)),
    pick: string[] = [];
  while (pick.length < 3 && left.length) pick.push(left.splice(rng.int(left.length), 1)[0].id);
  if (pick.length === 3 && new Set(pick.map(id => DOCTRINE[id].kind)).size === 1) {
    const other = left.find(d => d.kind !== DOCTRINE[pick[0]].kind);
    if (other) pick[2] = other.id;
  }
  return { kind: 'doctrine', options: pick, round };
}

/* ------------------------------------------------------------------------------------ resolution */
function eliminate(m: Match, s: SeatState) {
  s.eliminated = true;
  s.out = m.eliminations++;
  releaseShop(m, s);
  for (const p of Object.values(s.pieces)) m.pool[p.def] += copies(p.rank);
  for (const r of [...s.inventory, ...Object.values(s.pieces).flatMap(p => p.gear)]) delete m.relics[r];
  s.pieces = {};
  s.board = {};
  s.bench = Array(RULES.bench).fill(null);
  s.inventory = [];
  s.pending = [];
}
/** applies the fought round: integrity, streaks, income, XP, rewards, doctrines, eliminations, the next shops or the end of the match */
export function resolve(m: Match): Done {
  if (m.phase !== 'combat' || !m.outcome || !m.last) return no('There is no round to resolve.');
  const before = m.seats.map(s => s.integrity),
    neutral = neutralAt(m);
  for (const o of m.outcome) {
    const a = m.seats[o.a],
      b = o.b !== null ? m.seats[o.b] : null;
    a.integrity = Math.max(0, a.integrity - o.damage[0]);
    if (b) b.integrity = Math.max(0, b.integrity - o.damage[1]);
    if (neutral) {
      if (o.winner === a.id) a.pending.push(rewardFor(m, a, neutral));
      continue;
    }
    const mark = (s: SeatState, res: 'win' | 'loss' | 'draw') => {
      if (res === 'draw') {
        s.streak = { kind: null, n: 0 };
        return;
      }
      if (res === 'win') s.wins++;
      else s.losses++;
      s.streak = s.streak.kind === res ? { kind: res, n: s.streak.n + 1 } : { kind: res, n: 1 };
    };
    if (o.winner === null) {
      mark(a, 'draw');
      if (b) mark(b, 'draw');
    } else {
      mark(a, o.winner === a.id ? 'win' : 'loss');
      if (b) mark(b, o.winner === b.id ? 'win' : 'loss');
    }
  }
  for (const s of alive(m)) {
    const e = econ(s);
    let inc = RULES.baseIncome + (m.short ? SHORT.income : 0) + interest(s) + e.income;
    const o = m.outcome.find(x => x.a === s.id || x.b === s.id);
    if (!neutral && o) {
      const won = o.winner === s.id,
        lost = o.winner !== null && o.winner !== s.id;
      if (won) inc += 1;
      if (won || lost) inc += streakBonus(s.streak.n);
      if (lost) inc += e.incomeOnLoss;
    }
    m.last.income[s.id] = inc;
    s.aether += inc;
    gainXp(s, m.short ? SHORT.xp : RULES.xpPerRound);
  }
  const newly = m.seats
    .filter(s => !s.eliminated && s.integrity <= 0)
    .sort((x, y) => before[y.id] - before[x.id] || hash32(m.seed, 'out', m.round, x.id) - hash32(m.seed, 'out', m.round, y.id));
  for (const s of newly.reverse()) eliminate(m, s);
  m.history.push(m.last);
  m.outcome = null;
  const live = alive(m);
  if (live.length <= 1 || m.round >= m.roundCap) {
    m.phase = 'over';
    const rank = [...live]
      .sort((x, y) => y.integrity - x.integrity || y.wins - x.wins || hash32(m.seed, 'tie', x.id) - hash32(m.seed, 'tie', y.id))
      .map(s => s.id);
    const out = m.seats
      .filter(s => s.eliminated)
      .sort((x, y) => y.out - x.out)
      .map(s => s.id);
    m.placements = [...rank, ...out];
    m.winner = m.placements[0] ?? null;
    return ok;
  }
  m.round++;
  m.phase = 'prep';
  for (const s of live) {
    s.freeUsed = false;
    if (doctrineAfter(m, m.round - 1)) s.pending.push(doctrineFor(m, s, m.round - 1));
    if (!s.locked) rollShop(m, s);
  }
  return ok;
}
