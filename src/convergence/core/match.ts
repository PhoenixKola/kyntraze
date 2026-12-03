/** Trial match for ruleset cv-0.1: two seats (seat 0 is the human), shared finite pool, Aether economy, 5-offer shop, bench of 8, field cap equal to level. Every function validates first and mutates only on success, so a refused action changes nothing. */
import { RANK_STAT, TIER_COUNT, UNIT, UNITS } from '../content/units';
import { simulate, type BattleResult, type BattleSpec } from './battle';
import { NEAR_CELLS, isNear, mirror } from './hex';
import { Rng, hash32 } from './rng';

export const RULES = { version: 'cv-0.1', integrity: 80, aether: 10, level: 2, maxLevel: 8, bench: 8, shop: 5, reroll: 2, xpBuy: 4, xpCost: 4, xpPerRound: 2, xpNeed: [4, 6, 10, 16, 24, 36], baseIncome: 5, interestCap: 3, prepSeconds: 45, trialRounds: 6,
  odds: { 2: [80, 20, 0, 0, 0], 3: [60, 35, 5, 0, 0], 4: [45, 35, 18, 2, 0], 5: [30, 40, 25, 5, 0], 6: [20, 35, 30, 13, 2], 7: [15, 25, 35, 20, 5], 8: [10, 20, 30, 30, 10] } as Record<number, number[]> } as const;
export type Seat = 0 | 1;
export interface Piece { uid: number; def: string; rank: 1 | 2 | 3 }
export interface SeatState {
  id: Seat; human: boolean; integrity: number; aether: number; level: number; xp: number; pieces: Record<number, Piece>;
  board: Record<number, number>; bench: (number | null)[]; shop: (string | null)[]; locked: boolean; wins: number; losses: number; streak: { kind: 'win' | 'loss' | null; n: number }; shopSeq: number;
}
export interface RoundResult { round: number; winner: Seat | null; reason: BattleResult['reason']; hash: number; damage: [number, number]; income: [number, number]; survivors: [number, number]; ticks: number }
export interface Match {
  v: 1; rules: string; seed: number; round: number; phase: 'prep' | 'combat' | 'over'; seats: [SeatState, SeatState]; pool: Record<string, number>; nextUid: number;
  last: RoundResult | null; history: RoundResult[]; winner: Seat | null; botSeq: number;
}
export type Loc = { bench: number } | { cell: number };
export type Done = { ok: true } | { ok: false; reason: string };
const ok: Done = { ok: true }, no = (reason: string): Done => ({ ok: false, reason });

export const costOf = (def: string) => UNIT[def].tier;
export const copies = (rank: number) => 3 ** (rank - 1);
export const sellValue = (def: string, rank: number) => { const c = costOf(def); return rank === 1 ? c : rank === 2 ? 3 * c - 1 : 9 * c - 3; };
export const cap = (s: SeatState) => s.level;
export const fielded = (s: SeatState) => Object.keys(s.board).length;
export const xpToNext = (s: SeatState) => (s.level >= RULES.maxLevel ? 0 : RULES.xpNeed[s.level - 2] - s.xp);
export const interest = (s: SeatState) => Math.min(RULES.interestCap, Math.floor(s.aether / 10));
export const incomeFor = (s: SeatState) => RULES.baseIncome + interest(s) + (s.streak.kind === 'win' ? (s.streak.n >= 5 ? 2 : s.streak.n >= 3 ? 1 : 0) : 0);
const budget = (def: string) => TIER_COUNT[UNIT[def].tier];

function blankSeat(id: Seat, human: boolean): SeatState {
  return { id, human, integrity: RULES.integrity, aether: RULES.aether, level: RULES.level, xp: 0, pieces: {}, board: {}, bench: Array(RULES.bench).fill(null), shop: Array(RULES.shop).fill(null), locked: false, wins: 0, losses: 0, streak: { kind: null, n: 0 }, shopSeq: 0 };
}
export function newMatch(seed: number): Match {
  const pool: Record<string, number> = {}; for (const u of UNITS) pool[u.id] = budget(u.id);
  const m: Match = { v: 1, rules: RULES.version, seed: seed >>> 0, round: 1, phase: 'prep', seats: [blankSeat(0, true), blankSeat(1, false)], pool, nextUid: 1, last: null, history: [], winner: null, botSeq: 0 };
  for (const s of m.seats) rollShop(m, s);
  return m;
}

/** every copy of every unit is in the pool, in a shop offer, or in a piece; this returns the first unit that is not */
export function conservation(m: Match): string | null {
  const held: Record<string, number> = {}; for (const u of UNITS) held[u.id] = m.pool[u.id];
  for (const s of m.seats) { for (const p of Object.values(s.pieces)) held[p.def] += copies(p.rank); for (const o of s.shop) if (o) held[o]++; }
  for (const u of UNITS) { if (m.pool[u.id] < 0) return `${u.id} pool negative`; if (held[u.id] !== budget(u.id)) return `${u.id}: ${held[u.id]} of ${budget(u.id)}`; }
  return null;
}

/* ------------------------------------------------------------------------------------ shop */
function releaseShop(m: Match, s: SeatState) { s.shop = s.shop.map(o => { if (o) m.pool[o]++; return null; }); }
export function rollShop(m: Match, s: SeatState): void {
  releaseShop(m, s);
  const rng = new Rng(hash32(m.seed, 'shop', s.id, m.round, s.shopSeq++)), odds = RULES.odds[Math.min(RULES.maxLevel, Math.max(2, s.level))];
  for (let i = 0; i < RULES.shop; i++) {
    const have = [1, 2, 3, 4, 5].map(t => UNITS.filter(u => u.tier === t && m.pool[u.id] > 0)), w = odds.map((o, t) => (have[t].length ? o : 0));
    let tot = w.reduce((a, b) => a + b, 0); if (tot === 0) { const w2: number[] = have.map(h => (h.length ? 1 : 0)); tot = w2.reduce((a, b) => a + b, 0); if (tot === 0) continue; w.splice(0, 5, ...w2); }
    let r = rng.next() * tot, tier = 0; for (; tier < 4; tier++) { if (r < w[tier]) break; r -= w[tier]; }
    while (tier > 0 && w[tier] === 0) tier--;
    if (!have[tier].length) continue;
    const cands = have[tier], n = cands.reduce((a, u) => a + m.pool[u.id], 0); let k = rng.next() * n, pick = cands[cands.length - 1];
    for (const u of cands) { if (k < m.pool[u.id]) { pick = u; break; } k -= m.pool[u.id]; }
    m.pool[pick.id]--; s.shop[i] = pick.id;
  }
}
export function reroll(m: Match, seat: Seat): Done {
  const s = m.seats[seat]; if (m.phase !== 'prep') return no('Combat has started.'); if (s.aether < RULES.reroll) return no(`A reroll costs ${RULES.reroll} Aether.`);
  s.aether -= RULES.reroll; rollShop(m, s); return ok;
}
export function setLock(m: Match, seat: Seat, on: boolean): Done { if (m.phase !== 'prep') return no('Combat has started.'); m.seats[seat].locked = on; return ok; }

/* ------------------------------------------------------------------------------------ pieces */
const where = (s: SeatState, uid: number): Loc | null => { const b = s.bench.indexOf(uid); if (b >= 0) return { bench: b }; for (const [c, u] of Object.entries(s.board)) if (u === uid) return { cell: Number(c) }; return null; };
export const locOf = where;
function remove(s: SeatState, uid: number) { const l = where(s, uid); if (l) { if ('bench' in l) s.bench[l.bench] = null; else delete s.board[l.cell]; } delete s.pieces[uid]; }
/** merge any three identical pieces of the same rank into one of the next rank; the target is a fielded copy first, then the lowest bench uid */
function combine(s: SeatState): boolean {
  let any = false;
  for (let again = true; again;) {
    again = false;
    for (const def of Object.keys(UNIT)) for (const rank of [1, 2] as const) {
      const ps = Object.values(s.pieces).filter(p => p.def === def && p.rank === rank).sort((a, b) => (where(s, a.uid) && 'cell' in where(s, a.uid)! ? 0 : 1) - (where(s, b.uid) && 'cell' in where(s, b.uid)! ? 0 : 1) || a.uid - b.uid);
      if (ps.length >= 3) { const t = ps[0]; remove(s, ps[1].uid); remove(s, ps[2].uid); t.rank = (rank + 1) as 2 | 3; any = again = true; }
    }
  }
  return any;
}
const free = (s: SeatState) => s.bench.indexOf(null);
export function canBuy(m: Match, seat: Seat, slot: number): Done {
  const s = m.seats[seat], def = s.shop[slot]; if (m.phase !== 'prep') return no('Combat has started.'); if (!def) return no('That offer is empty.');
  if (s.aether < costOf(def)) return no(`Not enough Aether: ${UNIT[def].name} costs ${costOf(def)}.`);
  if (free(s) < 0 && Object.values(s.pieces).filter(p => p.def === def && p.rank === 1).length < 2) return no('Your bench is full.');
  return ok;
}
export function buy(m: Match, seat: Seat, slot: number): Done {
  const r = canBuy(m, seat, slot); if (!r.ok) return r; const s = m.seats[seat], def = s.shop[slot]!;
  const p: Piece = { uid: m.nextUid++, def, rank: 1 }; s.pieces[p.uid] = p; s.aether -= costOf(def); s.shop[slot] = null;
  const b = free(s); if (b >= 0) s.bench[b] = p.uid; combine(s);
  if (!where(s, p.uid) && s.pieces[p.uid]) { const f = free(s); if (f >= 0) s.bench[f] = p.uid; }
  return ok;
}
export function sell(m: Match, seat: Seat, uid: number): Done {
  const s = m.seats[seat], p = s.pieces[uid]; if (m.phase !== 'prep') return no('Combat has started.'); if (!p) return no('No such unit.');
  s.aether += sellValue(p.def, p.rank); m.pool[p.def] += copies(p.rank); remove(s, uid); return ok;
}
export function buyXp(m: Match, seat: Seat): Done {
  const s = m.seats[seat]; if (m.phase !== 'prep') return no('Combat has started.'); if (s.level >= RULES.maxLevel) return no('You are at the top level.'); if (s.aether < RULES.xpCost) return no(`Training costs ${RULES.xpCost} Aether.`);
  s.aether -= RULES.xpCost; gainXp(s, RULES.xpBuy); return ok;
}
function gainXp(s: SeatState, n: number) { s.xp += n; while (s.level < RULES.maxLevel && s.xp >= RULES.xpNeed[s.level - 2]) { s.xp -= RULES.xpNeed[s.level - 2]; s.level++; } if (s.level >= RULES.maxLevel) s.xp = 0; }

/** moves or swaps `uid` into `to` on the given board/bench copies */
function move(board: Record<number, number>, bench: (number | null)[], uid: number, to: Loc): void {
  let from: Loc | null = null; const b = bench.indexOf(uid); if (b >= 0) from = { bench: b }; else for (const [c, u] of Object.entries(board)) if (u === uid) from = { cell: Number(c) };
  const occupant = 'bench' in to ? bench[to.bench] : board[to.cell] ?? null; if (occupant === uid || !from) return;
  const put = (l: Loc, u: number | null) => { if ('bench' in l) bench[l.bench] = u; else if (u === null) delete board[l.cell]; else board[l.cell] = u; };
  put(to, uid); put(from, occupant);
}
export function canPlace(m: Match, seat: Seat, uid: number, to: Loc): Done {
  const s = m.seats[seat]; if (m.phase !== 'prep') return no('The formation is locked.'); if (!s.pieces[uid]) return no('No such unit.');
  if ('cell' in to && !isNear(to.cell)) return no('Deploy on your own half of the board.');
  if ('bench' in to && (to.bench < 0 || to.bench >= RULES.bench)) return no('No such bench slot.');
  const board = { ...s.board }, bench = [...s.bench]; move(board, bench, uid, to);
  const defs = Object.values(board).map(u => s.pieces[u].def);
  if (new Set(defs).size !== defs.length) return no('Only one copy of each unit can take the field.');
  if (defs.length > cap(s) && defs.length > fielded(s)) return no(`Your field is full (${cap(s)}). Raise your level or bench a unit first.`);
  return ok;
}
export function place(m: Match, seat: Seat, uid: number, to: Loc): Done {
  const r = canPlace(m, seat, uid, to); if (!r.ok) return r; const s = m.seats[seat]; move(s.board, s.bench, uid, to); return ok;
}
/** put a piece wherever it is legal: board first when there is room, else bench */
export function autoDeploy(m: Match, seat: Seat, uid: number, prefer: number): Done {
  const s = m.seats[seat], order = [prefer, ...NEAR_CELLS.filter(c => c !== prefer)];
  for (const c of order) if (s.board[c] === undefined && canPlace(m, seat, uid, { cell: c }).ok) return place(m, seat, uid, { cell: c });
  return no('No legal cell.');
}

/* ------------------------------------------------------------------------------------ battle and rounds */
export function battleSpecs(m: Match): BattleSpec[] {
  const out: BattleSpec[] = [];
  for (const s of m.seats) for (const [c, u] of Object.entries(s.board)) { const p = s.pieces[u]; out.push({ uid: p.uid, def: p.def, rank: p.rank, side: s.id, cell: s.id === 0 ? Number(c) : mirror(Number(c)) }); }
  return out;
}
/** locks the formations and fights the round; the roster is not touched, only `last` is set until `resolve` */
export function fight(m: Match): BattleResult | null {
  if (m.phase !== 'prep') return null; m.phase = 'combat';
  const r = simulate(battleSpecs(m), hash32(m.seed, 'fight', m.round));
  const sv: [number, number] = [0, 0]; for (const uid of r.survivors) { if (m.seats[0].pieces[uid]) sv[0]++; else sv[1]++; }
  const dmg: [number, number] = [0, 0];
  if (r.winner !== null) { const lose = (1 - r.winner) as Seat; dmg[lose] = Math.min(20, 2 + Math.floor(m.round / 4) + sv[r.winner]); } else dmg[0] = dmg[1] = 1;
  m.last = { round: m.round, winner: r.winner, reason: r.reason, hash: r.hash, damage: dmg, income: [0, 0], survivors: sv, ticks: r.ticks };
  return r;
}
/** applies the fought round: integrity, streaks, income, XP, the next shop, or the end of the trial */
export function resolve(m: Match): Done {
  if (m.phase !== 'combat' || !m.last) return no('There is no round to resolve.');
  const L = m.last;
  for (const s of m.seats) {
    s.integrity = Math.max(0, s.integrity - L.damage[s.id]);
    if (L.winner === s.id) { s.wins++; s.streak = s.streak.kind === 'win' ? { kind: 'win', n: s.streak.n + 1 } : { kind: 'win', n: 1 }; }
    else if (L.winner === null) s.streak = { kind: null, n: 0 };
    else { s.losses++; s.streak = s.streak.kind === 'loss' ? { kind: 'loss', n: s.streak.n + 1 } : { kind: 'loss', n: 1 }; }
  }
  for (const s of m.seats) { const inc = RULES.baseIncome + interest(s) + (L.winner === s.id ? 1 : 0) + (L.winner === s.id && s.streak.n >= 5 ? 2 : L.winner === s.id && s.streak.n >= 3 ? 1 : 0); L.income[s.id] = inc; s.aether += inc; gainXp(s, RULES.xpPerRound); }
  m.history.push(L);
  const [a, b] = m.seats;
  if (a.integrity <= 0 || b.integrity <= 0 || m.round >= RULES.trialRounds) {
    m.phase = 'over';
    m.winner = a.integrity !== b.integrity ? (a.integrity > b.integrity ? 0 : 1) : a.wins !== b.wins ? (a.wins > b.wins ? 0 : 1) : (hash32(m.seed, 'tie') & 1) as Seat;
    return ok;
  }
  m.round++; m.phase = 'prep'; for (const s of m.seats) if (!s.locked) rollShop(m, s);
  return ok;
}
export const statsOf = (def: string, rank: 1 | 2 | 3) => { const d = UNIT[def], k = RANK_STAT[rank]; return { hp: Math.floor(d.hp * k), atk: Math.floor(d.atk * k) }; };
