/** B59 strategic bots. A bot is an ordinary seat: it sees its own shop, bench, board, gear, funds and doctrines plus what every player can see (opponent
 * boards, integrity, levels, the public pairing). It acts only through the public match functions, with an operation budget and stable tie-breaks. No
 * future shops, no hidden choices, no free Aether, no stat boosts. Difficulty changes how well it decides; personality changes what it wants. AI_VERSION
 * is bumped whenever a rule here changes so balance data stays comparable. */
import { UNIT, type Origin } from '../content/units';
import { RELIC } from '../content/relics';
import { DOCTRINE } from '../content/doctrines';
import { activeTraits } from '../content/synergy';
import { FAM_OF, FAM_UNIT, HERO_OF_UNIT } from '../content/forms';
import {
  buy,
  buyXp,
  canBuy,
  canEquip,
  canSell,
  cap,
  choose,
  copies,
  costOf,
  equip,
  isNeutralRound,
  locOf,
  pairingsFor,
  place,
  reroll,
  rerollCost,
  sell,
  xpCostOf,
  setLock,
  seatSpecs,
  type Done,
  type Match,
  type Piece,
  type Seat,
  type SeatState,
  RULES,
} from './match';
import { cellId, colOf, rowOf, COLS } from './hex';
import { simulate } from './battle';
import { Rng, hash32 } from './rng';

export const AI_VERSION = 'ai-1.0';
export type Difficulty = 'initiate' | 'adept' | 'ascendant';
export type Personality = 'saver' | 'tempo' | 'vertical' | 'flex' | 'bond' | 'ranged';
export const DIFFICULTIES: readonly Difficulty[] = ['initiate', 'adept', 'ascendant'];
export const PERSONALITIES: readonly Personality[] = ['saver', 'tempo', 'vertical', 'flex', 'bond', 'ranged'];
export interface BotProfile {
  difficulty: Difficulty;
  personality: Personality;
}
export interface BotReport {
  ops: number;
  actions: number;
  invalid: number;
  exhausted: boolean;
  ms: number;
  why?: string[];
}

export const DIFFICULTY_INFO: Record<Difficulty, { name: string; blurb: string }> = {
  initiate: {
    name: 'Initiate',
    blurb: 'Plays simply and sometimes spends badly. Reads only the board in front of it. A gentle first tournament.',
  },
  adept: {
    name: 'Adept',
    blurb:
      'Balances training and rerolls, builds around traits and adapts its gear and formation. The standard challenge once you know the rules.',
  },
  ascendant: {
    name: 'Ascendant',
    blurb:
      'Weighs more options, banks interest, times its levels and shapes its formation against the opponent it is about to face. It never sees hidden information.',
  },
};
export const PERSONALITY_INFO: Record<Personality, { name: string; blurb: string }> = {
  saver: { name: 'Economist', blurb: 'Banks Aether for interest and trains late.' },
  tempo: { name: 'Tempo', blurb: 'Spends early to win the first rounds.' },
  vertical: { name: 'Purist', blurb: 'Stacks one origin for a deep trait.' },
  flex: { name: 'Adaptive', blurb: 'Takes whatever the shop gives and covers many traits.' },
  bond: { name: 'Bondkeeper', blurb: 'Hunts the heroes and their matched familiars.' },
  ranged: { name: 'Sharpshooter', blurb: 'Shields a backline of marksmen and casters.' },
};
const DIFF = {
  initiate: {
    noise: 14,
    mergeBlind: 0.55,
    traits: false,
    place: false,
    gear: false,
    interest: false,
    rmul: 0,
    rerolls: 1,
    levelOffset: -1,
    waste: 0.2,
    scout: false,
    plan: false,
    ops: 900,
    lockSmart: false,
    chase: false,
  },
  adept: {
    noise: 9,
    mergeBlind: 0.2,
    traits: true,
    place: true,
    gear: true,
    interest: true,
    rmul: 0.5,
    rerolls: 2,
    levelOffset: 0,
    waste: 0,
    scout: false,
    plan: true,
    ops: 2400,
    lockSmart: false,
    chase: false,
  },
  ascendant: {
    noise: 0.5,
    mergeBlind: 0,
    traits: true,
    place: true,
    gear: true,
    interest: true,
    rmul: 1,
    rerolls: 6,
    levelOffset: 0,
    waste: 0,
    scout: true,
    plan: true,
    ops: 4800,
    lockSmart: true,
    chase: true,
  },
} as const;
/** how many Aether to keep unspent after buying, by personality and round (interest thresholds are multiples of ten) */
function reserve(p: Personality, round: number, hp: number): number {
  if (hp < 30) return 0;
  if (p === 'saver') return round < 4 ? 10 : round < 12 ? 20 : round < 20 ? 30 : 10;
  if (p === 'tempo') return round < 3 ? 0 : round < 9 ? 10 : 20;
  return round < 3 ? 0 : round < 6 ? 10 : round < 14 ? 20 : 30;
}
/** the level a personality wants by a given round */
function wantLevel(p: Personality, round: number): number {
  const base =
    p === 'saver'
      ? round < 5
        ? 3
        : round < 9
          ? 5
          : round < 14
            ? 7
            : 8
      : p === 'tempo'
        ? round < 3
          ? 3
          : round < 7
            ? 5
            : round < 12
              ? 6
              : 7
        : round < 4
          ? 3
          : round < 8
            ? 5
            : round < 13
              ? 6
              : round < 18
                ? 7
                : 8;
  return Math.min(RULES.maxLevel, base);
}
const TIER_VALUE = [0, 8, 15, 24, 35, 48];
const FRONT: Record<string, number[]> = { Warden: [4], Vanguard: [4], Duelist: [5, 4], Marksman: [7, 6], Arcanist: [7, 6], Weaver: [7, 6] };
const CENTRE_FIRST = [3, 2, 4, 1, 5, 0, 6],
  EDGE_FIRST = [0, 6, 1, 5, 2, 4, 3];

interface Ctx {
  m: Match;
  s: SeatState;
  seat: Seat;
  prof: BotProfile;
  d: (typeof DIFF)[Difficulty];
  rng: Rng;
  ops: number;
  actions: number;
  invalid: number;
  why: string[];
  rerolls: number;
  focus: Origin | null;
  foe: SeatState | null;
}
const tick = (c: Ctx, n = 1) => {
  c.ops += n;
  return c.ops <= c.d.ops;
};
const budgetLeft = (c: Ctx) => c.ops <= c.d.ops;
const owned = (s: SeatState): Piece[] => Object.values(s.pieces);
/** copy-equivalents held of one unit; three make the next rank */
const equiv = (s: SeatState, def: string) =>
  owned(s)
    .filter(p => p.def === def)
    .reduce((n, p) => n + copies(p.rank), 0);

function leadOrigin(c: Ctx): Origin | null {
  const n: Record<string, number> = {};
  for (const p of owned(c.s)) {
    const o = UNIT[p.def].origin;
    n[o] = (n[o] ?? 0) + copies(p.rank);
  }
  let best: Origin | null = null,
    top = 0;
  for (const o of ['Gloam', 'Ashen', 'Aetherfall', 'Paradox'] as Origin[])
    if ((n[o] ?? 0) > top) {
      top = n[o];
      best = o;
    }
  return best;
}
function traitGain(c: Ctx, def: string): number {
  const have = [...new Set(owned(c.s).map(p => p.def))];
  if (have.includes(def)) return 0;
  const before = activeTraits(have),
    after = activeTraits([...have, def]);
  let g = 0;
  for (const a of after) {
    const b = before.find(x => x.id === a.id);
    g += (a.tier - (b?.tier ?? -1)) * 7 + (a.count - (b?.count ?? 0)) * 1.5;
  }
  return g;
}
function wantScore(c: Ctx, def: string): number {
  const u = UNIT[def],
    p = c.prof.personality,
    e = equiv(c.s, def);
  let v = TIER_VALUE[u.tier];
  if (e > 0 && !(c.rng.next() < c.d.mergeBlind)) v += 14 + (e % 3) * 7 + (e % 3 === 2 ? 22 : 0);
  if (c.d.traits) v += traitGain(c, def);
  if (p === 'vertical') {
    c.focus ??= leadOrigin(c);
    if (c.focus && u.origin === c.focus) v += 11;
  } else if (p === 'ranged')
    v += u.role === 'Marksman' || u.role === 'Arcanist' ? 10 : u.role === 'Warden' ? 4 : u.role === 'Weaver' ? 3 : -2;
  else if (p === 'bond') {
    const hero = HERO_OF_UNIT[def],
      fam = Object.entries(FAM_UNIT).find(([, x]) => x === def)?.[0] as keyof typeof FAM_UNIT | undefined;
    if (hero) v += 14 + (equiv(c.s, FAM_UNIT[FAM_OF[hero]]) > 0 ? 8 : 0);
    else if (fam) {
      const owner = (Object.keys(FAM_OF) as (keyof typeof FAM_OF)[]).find(h => FAM_OF[h] === fam)!;
      v += 10 + (equiv(c.s, owner) > 0 ? 10 : 0);
    }
  } else if (p === 'tempo') v += u.tier <= 2 ? 6 : 0;
  else if (p === 'saver') v -= 2;
  if (c.d.scout && c.foe) {
    const foeRanged = Object.values(c.foe.board).filter(x =>
      ['Marksman', 'Arcanist', 'Weaver'].includes(UNIT[c.foe!.pieces[x].def].role),
    ).length;
    if (foeRanged >= 3 && u.role === 'Duelist') v += 3;
  }
  // contested pool: a unit that more of the field already holds is less likely to reach another copy
  if (c.d.scout) {
    let held = 0;
    for (const o of c.m.seats) if (o.id !== c.seat) for (const q of Object.values(o.pieces)) if (q.def === def) held += copies(q.rank);
    v -= Math.min(6, held * 0.6);
  }
  return v + (c.d.noise ? (c.rng.next() - 0.5) * 2 * c.d.noise : 0);
}
const tryDone = (c: Ctx, r: Done, tag = '') => {
  if (r.ok) c.actions++;
  else {
    c.invalid++;
    if (c.why.length < 6) c.why.push(`${tag}${r.reason}`);
  }
  return r.ok;
};

function resolvePending(c: Ctx) {
  const { m, s } = c;
  while (s.pending.length && tick(c)) {
    const p = s.pending[0];
    let idx = 0;
    if (p.kind === 'doctrine') {
      const sc = p.options.map((id, i) => {
        const d = DOCTRINE[id];
        let v = d.kind === 'economy' ? (c.prof.personality === 'saver' ? 8 : 3) : d.kind === 'combat' ? 6 : 5;
        if (c.prof.personality === 'tempo' && d.kind === 'combat') v += 3;
        if (c.prof.personality === 'ranged' && d.where === 'back') v += 4;
        if (d.capBonus) v += 5;
        if (c.d.noise > 4) v += c.rng.next() * 6;
        return { i, v };
      });
      sc.sort((a, b) => b.v - a.v || a.i - b.i);
      idx = sc[0].i;
    } else {
      const rel = p.options.findIndex(o => o.kind === 'relic'),
        aeth = p.options.findIndex(o => o.kind === 'aether');
      idx =
        aeth >= 0 && ((c.prof.personality === 'saver' && s.aether < 30) || s.inventory.length >= 8)
          ? aeth
          : rel >= 0
            ? rel
            : Math.max(0, aeth);
    }
    if (!tryDone(c, choose(m, c.seat, idx))) {
      if (!tryDone(c, choose(m, c.seat, 0))) s.pending.shift();
    }
  }
}

function spend(c: Ctx) {
  const { m, s, seat } = c,
    p = c.prof.personality;
  for (let guard = 0; guard < 24 && tick(c, 3); guard++) {
    const rsv = Math.round(c.d.interest ? reserve(p, m.round, s.integrity) * c.d.rmul : 0);
    const offers = s.shop.map((def, i) => ({ def, i })).filter((o): o is { def: string; i: number } => !!o.def);
    const cands = offers
      .map(o => {
        tick(c);
        const merge = equiv(s, o.def) % 3 === 2;
        return { ...o, merge, score: wantScore(c, o.def), cost: costOf(o.def) };
      })
      .sort((a, b) => b.score - a.score || a.i - b.i);
    let did = false;
    for (const o of cands) {
      const threshold = 12 + o.cost * 1.8; // the better the offer relative to its price the likelier the buy
      if (o.score < threshold && !o.merge) continue;
      const after = s.aether - o.cost;
      if (after < 0) continue;
      if (!o.merge && after < rsv && m.round >= 3 && s.integrity >= 30) continue;
      if (!canBuy(m, seat, o.i).ok) {
        if (s.bench.includes(null)) continue;
        if (!makeRoom(c, o.score)) continue;
        if (!canBuy(m, seat, o.i).ok) continue;
      }
      if (tryDone(c, buy(m, seat, o.i))) {
        did = true;
        break;
      }
    }
    if (!did) break;
  }
}
/** free one bench slot by selling the least useful piece, only when the offer is clearly better */
function makeRoom(c: Ctx, offerScore: number): boolean {
  const { m, s, seat } = c;
  if (offerScore < 28) return false;
  const bench = s.bench
    .filter((u): u is number => u !== null)
    .map(u => s.pieces[u])
    .filter(p => p.rank === 1 && equiv(s, p.def) < 2 && canSell(m, seat, p.uid).ok);
  if (!bench.length) return false;
  bench.sort((a, b) => wantScore(c, a.def) - wantScore(c, b.def) || a.uid - b.uid);
  return wantScore(c, bench[0].def) + 12 < offerScore && tryDone(c, sell(m, seat, bench[0].uid));
}

function economy(c: Ctx) {
  const { m, s, seat } = c,
    p = c.prof.personality,
    rsv = Math.round(c.d.interest ? reserve(p, m.round, s.integrity) * c.d.rmul : 0);
  // train toward the personality's level curve, never below the reserve
  for (let g = 0; g < 4 && tick(c); g++) {
    const spare = c.d.chase && s.aether >= rsv + RULES.xpCost + 10 ? 1 : 0;
    if (s.level >= RULES.maxLevel || s.level >= wantLevel(p, m.round) + c.d.levelOffset + spare) break;
    const cost = xpCostOf(s);
    if (s.aether < cost || (s.aether - cost < Math.min(rsv, c.d.plan ? 20 : 0) && s.integrity >= 30)) break;
    if (!tryDone(c, buyXp(m, seat))) break;
  }
}
function rolls(c: Ctx) {
  const { m, s, seat } = c,
    p = c.prof.personality,
    rsv = Math.round(c.d.interest ? reserve(p, m.round, s.integrity) * c.d.rmul : 0);
  // reroll for a better shop only while there is room to improve and Aether to spare
  while (c.rerolls < c.d.rerolls && tick(c, 4)) {
    const rc = rerollCost(s),
      slots = cap(s) - Object.keys(s.board).length,
      best = Math.max(-99, ...s.shop.filter((x): x is string => !!x).map(x => wantScore(c, x)));
    const progress = owned(s).some(x => equiv(s, x.def) % 3 >= 1 && !s.shop.includes(x.def)),
      hungry = slots > 0 || best < 18 + (m.round > 8 ? 4 : 0) || (c.d.chase && progress && best < 34);
    if (!hungry) break;
    const floor = c.d.chase && m.round >= 4 && m.round < 18 && s.integrity >= 30 ? Math.max(rsv, 30) : rsv;
    if (s.aether - rc < floor + (p === 'tempo' ? -4 : 0) || s.aether < rc) break;
    if (!tryDone(c, reroll(m, seat))) break;
    c.rerolls++;
    spend(c);
  }
}

function equipAll(c: Ctx) {
  const { m, s, seat } = c;
  for (const inst of [...s.inventory]) {
    if (!tick(c, 2)) return;
    const r = RELIC[m.relics[inst]],
      fielded = Object.values(s.board).map(u => s.pieces[u]);
    const sc = fielded
      .filter(p => canEquip(m, seat, inst, p.uid).ok)
      .map(p => {
        const role = UNIT[p.def].role;
        let v = -p.gear.length * 6 + UNIT[p.def].tier * 2 + p.rank * 3;
        if (c.d.plan) {
          if (r.family === 'guard' || r.family === 'sustain') v += role === 'Warden' || role === 'Vanguard' ? 8 : 0;
          else if (r.family === 'support') v += role === 'Weaver' || role === 'Warden' ? 8 : -2;
          else if (r.family === 'casting') v += role === 'Arcanist' || role === 'Weaver' ? 8 : 0;
          else v += role === 'Duelist' || role === 'Marksman' ? 6 : 0;
        }
        return { p, v };
      })
      .sort((a, b) => b.v - a.v || a.p.uid - b.p.uid);
    if (sc.length) tryDone(c, equip(m, seat, inst, sc[0].p.uid));
  }
}

/** the strongest legal set to field: one of each unit up to the cap, preferring rank and traits */
function chooseField(c: Ctx): number[] {
  const { s } = c,
    capn = cap(s),
    best = new Map<string, Piece>();
  for (const p of owned(s)) {
    const cur = best.get(p.def);
    if (!cur || p.rank > cur.rank || (p.rank === cur.rank && (locOf(s, p.uid) && 'cell' in locOf(s, p.uid)! ? p.uid < cur.uid : false)))
      best.set(p.def, p);
  }
  const pool = [...best.values()],
    base = (p: Piece) =>
      p.rank * 12 + UNIT[p.def].tier * 5 + p.gear.length * 2 + (HERO_OF_UNIT[p.def] && c.prof.personality === 'bond' ? 6 : 0);
  const picked: Piece[] = [],
    left = [...pool].sort((a, b) => base(b) - base(a) || a.uid - b.uid);
  while (picked.length < capn && left.length && tick(c, left.length)) {
    let bi = 0,
      bv = -Infinity;
    for (let i = 0; i < left.length; i++) {
      const defs = [...picked, left[i]].map(p => p.def),
        tr = c.d.traits ? activeTraits(defs).reduce((n, t) => n + (t.tier + 1) * 6 + t.count, 0) : 0;
      let v = base(left[i]) + tr;
      if (c.prof.personality === 'vertical' && c.focus && UNIT[left[i].def].origin === c.focus) v += 5;
      if (c.d.noise > 4) v += c.rng.next() * c.d.noise;
      if (v > bv + 1e-9) {
        bv = v;
        bi = i;
      }
    }
    picked.push(left.splice(bi, 1)[0]);
  }
  // a line of five or more with no front is fragile: make sure at least one tank-role unit is in if owned
  if (c.d.plan && !picked.some(p => ['Warden', 'Vanguard'].includes(UNIT[p.def].role)) && picked.length === capn) {
    const tank = left.find(p => ['Warden', 'Vanguard'].includes(UNIT[p.def].role));
    if (tank) picked[picked.length - 1] = tank;
  }
  return picked.map(p => p.uid);
}

function arrange(c: Ctx) {
  const { m, s, seat } = c,
    want = chooseField(c);
  for (const u of Object.values(s.board))
    if (!want.includes(u)) {
      const b = s.bench.indexOf(null);
      if (b >= 0) tryDone(c, place(m, seat, u, { bench: b }));
    }
  const rangedFoe =
    c.d.scout && c.foe
      ? Object.values(c.foe.board).filter(x => ['Marksman', 'Arcanist'].includes(UNIT[c.foe!.pieces[x].def].role)).length
      : 0;
  const diveFoe = c.d.scout && c.foe ? Object.values(c.foe.board).filter(x => UNIT[c.foe!.pieces[x].def].role === 'Duelist').length : 0;
  const colOrder = (role: string) =>
    diveFoe >= 2 && ['Marksman', 'Arcanist', 'Weaver'].includes(role)
      ? CENTRE_FIRST
      : rangedFoe >= 2 && role === 'Duelist'
        ? EDGE_FIRST
        : c.d.plan
          ? ['Warden', 'Vanguard'].includes(role)
            ? CENTRE_FIRST
            : EDGE_FIRST
          : CENTRE_FIRST;
  const order = [...want].sort(
    (a, b) =>
      ['Warden', 'Vanguard', 'Duelist', 'Marksman', 'Arcanist', 'Weaver'].indexOf(UNIT[s.pieces[a].def].role) -
        ['Warden', 'Vanguard', 'Duelist', 'Marksman', 'Arcanist', 'Weaver'].indexOf(UNIT[s.pieces[b].def].role) || a - b,
  );
  for (const u of order) {
    const at = locOf(s, u);
    if (at && 'cell' in at) continue;
    const role = UNIT[s.pieces[u].def].role;
    let done = false;
    for (const row of c.d.place ? FRONT[role] : [5, 6, 4, 7])
      for (const col of colOrder(role)) {
        const id = cellId(col, row);
        if (!done && s.board[id] === undefined && place(m, seat, u, { cell: id }).ok) {
          done = true;
          c.actions++;
        }
      }
    if (!done)
      for (let id = 28; id < 56 && !done; id++)
        if (s.board[id] === undefined && place(m, seat, u, { cell: id }).ok) {
          done = true;
          c.actions++;
        }
    if (!done) {
      const vic = Object.entries(s.board).find(([, x]) => !want.includes(x));
      if (vic && place(m, seat, u, { cell: Number(vic[0]) }).ok) {
        done = true;
        c.actions++;
      }
    }
    if (!done && Object.keys(s.board).length >= cap(s)) done = true;
    if (!done) {
      c.invalid++;
      if (c.why.length < 6)
        c.why.push(
          `no cell for ${s.pieces[u].def} (field ${Object.keys(s.board).length}/${cap(s)}, bench free ${s.bench.filter(x => x === null).length})`,
        );
    }
  }
}

/** Ascendant only: try a few permutations of the formation against the opponent's visible lineup in a private rehearsal fight (its own seed, never the real one) and keep the best */
function rehearse(c: Ctx) {
  const { m, s, seat } = c;
  if (!c.foe || !tick(c, 50)) return;
  const cells = Object.entries(s.board).map(([cell, uid]) => ({ uid, cell: Number(cell) }));
  if (cells.length < 2) return;
  const mirrorCols = cells.map(x => ({ uid: x.uid, cell: cellId(COLS - 1 - colOf(x.cell), rowOf(x.cell)) }));
  const variants = [cells, mirrorCols],
    fielded = new Set(cells.map(x => s.pieces[x.uid].def));
  const benchPieces = s.bench
    .filter((u): u is number => u !== null)
    .map(u => s.pieces[u])
    .filter(p => !fielded.has(p.def))
    .sort((x, y) => y.rank - x.rank || UNIT[y.def].tier - UNIT[x.def].tier || x.uid - y.uid)
    .slice(0, 4);
  const weakest = [...cells].sort((x, y) => {
    const px = s.pieces[x.uid],
      py = s.pieces[y.uid];
    return px.rank * 12 + UNIT[px.def].tier * 5 - (py.rank * 12 + UNIT[py.def].tier * 5) || x.uid - y.uid;
  });
  for (const bp of benchPieces)
    for (const w of weakest.slice(0, 2)) variants.push(cells.map(x => (x.uid === w.uid ? { uid: bp.uid, cell: x.cell } : x)));
  const foeSpecs = seatSpecs(m, c.foe, 1),
    saved = { ...s.board };
  let best = 0,
    bestScore = -Infinity;
  for (let i = 0; i < variants.length; i++) {
    const board: Record<number, number> = {};
    for (const x of variants[i]) board[x.cell] = x.uid;
    if (Object.keys(board).length !== cells.length) continue;
    const dupe = new Set(Object.values(board).map(u => s.pieces[u].def)).size !== cells.length;
    if (dupe) continue;
    s.board = board;
    const mine = seatSpecs(m, s, 0);
    s.board = saved;
    const r = simulate([...mine, ...foeSpecs], hash32(m.seed, 'rehearse', seat, m.round, i));
    tick(c, 20);
    const score = (r.winner === 0 ? 1000 : r.winner === null ? 0 : -1000) + r.hpLeft[0] - r.hpLeft[1] - i * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best === 0) return;
  const target = variants[best];
  for (let pass = 0; pass < target.length * 2; pass++) {
    let moved = false;
    for (const x of target)
      if (s.board[x.cell] !== x.uid) {
        if (place(m, seat, x.uid, { cell: x.cell }).ok) {
          c.actions++;
          moved = true;
        }
      }
    if (!moved) break;
  }
}

/** a full planning phase for one bot seat; always ends legal (the caller just fights) */
export function playBot(m: Match, seat: Seat, prof: BotProfile): BotReport {
  const s = m.seats[seat],
    t0 = Date.now();
  if (s.eliminated) return { ops: 0, actions: 0, invalid: 0, exhausted: false, ms: 0 };
  const d = DIFF[prof.difficulty];
  const pairs = d.scout ? pairingsFor(m) : [],
    pr = pairs.find(p => p.a === seat || p.b === seat),
    foeSeat = pr ? (pr.a === seat ? pr.b : pr.a) : null;
  const c: Ctx = {
    m,
    s,
    seat,
    prof,
    d,
    rng: new Rng(hash32(m.seed, 'ai', seat, m.round, m.botSeq++)),
    ops: 0,
    actions: 0,
    invalid: 0,
    why: [],
    rerolls: 0,
    focus: null,
    foe: foeSeat !== null && !isNeutralRound(m.round) ? m.seats[foeSeat] : null,
  };
  resolvePending(c);
  if (d.waste && c.rng.next() < d.waste && m.round > 2) {
    /* a distracted turn: does not shop */
  } else if (budgetLeft(c)) {
    economy(c);
    spend(c);
    rolls(c);
    spend(c);
  }
  if (d.gear && budgetLeft(c)) equipAll(c);
  arrange(c);
  if (d.gear && budgetLeft(c)) equipAll(c);
  if (d.scout && c.foe) rehearse(c);
  // keep a shop that holds an offer we want but cannot yet afford, when we are banking anyway
  if (d.lockSmart && s.shop.some(x => x && wantScore(c, x) > 40 && costOf(x) > s.aether)) setLock(m, seat, true);
  else setLock(m, seat, false);
  return { ops: c.ops, actions: c.actions, invalid: c.invalid, exhausted: c.ops > d.ops, ms: Date.now() - t0, why: c.why };
}
