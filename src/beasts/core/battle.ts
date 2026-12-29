/** Fracture Beasts battle engine: one active creature per side, hidden simultaneous commands, deterministic resolution with a serialisable seeded RNG.
 *  Order of a turn: forced charge continues -> every action sorted by priority class (switch/flee 6, item/bind 5, brace 3, move -1..+2; a Dazed actor sorts last), then effective speed
 *  (Snare x0.7, floored at x0.5), then a seeded tie -> each action resolves (accuracy, hits, effects, faint check, replacement is requested after the action list) -> delayed strikes ->
 *  end-of-turn state ticks (Scorch, Mend) -> durations expire -> +15 energy for both actives -> guards clear -> next turn. Presentation only consumes the events. */
import type { Creature, Effect, MoveDef, MoveId, SpeciesDef, SpeciesId, StatusId, Stats, Rarity } from './types';
import { MOVE } from '../content/moves';
import { ITEM } from '../content/items';
import { SPECIES_BY_ID } from '../content/species';
import { affinityMul, duelBase, DUEL_LEVEL, hpAt, matchup, statAt } from './stats';
import { nextRng, seedState } from './rng';

const ENERGY_MAX = 100,
  ENERGY_START = 60,
  ENERGY_REGEN = 15,
  BRACE_ENERGY = 25;
const CRIT_CHANCE = 0.05,
  CRIT_MUL = 1.5,
  STAB = 1.1,
  SCORCH_PCT = 0.06,
  MEND_PCT = 0.06,
  EXPOSED_MUL = 1.25,
  SNARE_MUL = 0.7,
  MOD_MIN = 0.25,
  MOD_MAX = 2.25;
export interface Fighter {
  uid: string;
  species: SpeciesId;
  nick: string;
  level: number;
  max: Stats;
  hp: number;
  energy: number;
  moves: MoveId[];
  st: Partial<Record<StatusId, number>>;
  wardAmt: number;
  wardDur: number;
  guard: number;
  dazeImm: number;
  charging: MoveId | null;
  fainted: boolean;
  /** drawn in its rare colour */ rare?: true;
  /** a deep bond: outlasts one felling blow per battle (2 while that blow is still landing) */ loyal?: 1 | 2;
}
export interface Delayed {
  from: 0 | 1;
  move: MoveId;
  turns: number;
  atk: number;
  same: boolean;
}
export interface Side {
  name: string;
  fighters: Fighter[];
  active: number;
  items: Record<string, number>;
  itemsUsed: number;
  kind: 'player' | 'wild' | 'trainer' | 'duel';
  skill: number;
  fleeTries: number;
  delayed: Delayed[];
  switched: boolean;
}
export interface Rules {
  wild: boolean;
  canBind: boolean;
  canFlee: boolean;
  itemLimit: number;
  alwaysFlee: boolean;
  rarity: Rarity;
  storageFull: boolean;
  maxTurns: number /** a bound wild creature of a legend needs its trial: this id appears in bind forecasts only */;
  trial?: boolean;
}
export type Command =
  | { t: 'move'; slot: number }
  | { t: 'brace' }
  | { t: 'switch'; to: number }
  | { t: 'item'; item: string; target: number }
  | { t: 'bind'; seal: string; aff?: string }
  | { t: 'flee' };
export interface Result {
  winner: 0 | 1 | 'draw';
  reason: 'defeat' | 'bound' | 'fled' | 'timeout' | 'forfeit';
  captured?: boolean;
}
export interface BattleState {
  v: 1;
  turn: number;
  rng: number;
  evSeq: number;
  sides: [Side, Side];
  phase: 'choose' | 'replace' | 'over';
  need: [boolean, boolean];
  result: Result | null;
  rules: Rules;
}
export type EvBody =
  | { k: 'turn'; n: number }
  | { k: 'use'; side: 0 | 1; move: MoveId; free: boolean }
  | { k: 'charge'; side: 0 | 1; move: MoveId }
  | { k: 'miss'; side: 0 | 1; move: MoveId }
  | {
      k: 'hit';
      side: 0 | 1;
      amount: number;
      absorbed: number;
      hp: number;
      max: number;
      mul: 'advantage' | 'resisted' | 'even';
      crit: boolean;
      n: number;
      of: number;
      move: MoveId;
    }
  | { k: 'status'; side: 0 | 1; status: StatusId; on: boolean }
  | { k: 'heal'; side: 0 | 1; amount: number; hp: number }
  | { k: 'ward'; side: 0 | 1; amount: number }
  | { k: 'guard'; side: 0 | 1; pct: number }
  | { k: 'energy'; side: 0 | 1; delta: number; energy: number }
  | { k: 'switch'; side: 0 | 1; from: number; to: number }
  | { k: 'send'; side: 0 | 1; idx: number }
  | { k: 'faint'; side: 0 | 1; idx: number }
  | { k: 'item'; side: 0 | 1; item: string; target: number }
  | { k: 'bind'; side: 0 | 1; ok: boolean; p: number; seal: string }
  | { k: 'flee'; ok: boolean; p: number }
  | { k: 'brace'; side: 0 | 1 }
  | { k: 'hold'; side: 0 | 1 }
  | { k: 'delay'; side: 0 | 1; move: MoveId }
  | { k: 'tick'; side: 0 | 1; status: StatusId; amount: number; hp: number }
  | { k: 'daze'; side: 0 | 1 }
  | { k: 'immune'; side: 0 | 1; status: StatusId }
  | { k: 'recoil'; side: 0 | 1; amount: number; hp: number }
  | { k: 'silenced'; side: 0 | 1; move: MoveId }
  | { k: 'end'; winner: 0 | 1 | 'draw'; reason: Result['reason'] };
export type Ev = EvBody & { id: number };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const other = (s: 0 | 1): 0 | 1 => (s === 0 ? 1 : 0);

export function fighterFromCreature(c: Creature, opt: { duel?: boolean } = {}): Fighter {
  const sp = SPECIES_BY_ID[c.species];
  const base = opt.duel ? duelBase(sp) : sp.base;
  const level = opt.duel ? DUEL_LEVEL : c.level;
  const max: Stats = {
    hp: hpAt(base.hp, level),
    pow: statAt(base.pow, level),
    grd: statAt(base.grd, level),
    spi: statAt(base.spi, level),
    spd: statAt(base.spd, level),
  };
  return {
    uid: c.uid,
    species: c.species,
    nick: c.nick || sp.name,
    level,
    max,
    hp: opt.duel ? max.hp : Math.min(max.hp, Math.max(0, c.hp)),
    energy: ENERGY_START,
    moves: c.moves.slice(0, 4),
    st: {},
    wardAmt: 0,
    wardDur: 0,
    guard: 0,
    dazeImm: 0,
    charging: null,
    fainted: c.hp <= 0 && !opt.duel,
    ...(c.rare && !opt.duel ? { rare: true as const } : {}),
  };
}
export const defaultRules = (over: Partial<Rules> = {}): Rules => ({
  wild: false,
  canBind: false,
  canFlee: false,
  itemLimit: 4,
  alwaysFlee: false,
  rarity: 'common',
  storageFull: false,
  maxTurns: 60,
  ...over,
});
export function newBattle(
  a: Omit<Side, 'active' | 'itemsUsed' | 'fleeTries' | 'delayed' | 'switched'>,
  b: Omit<Side, 'active' | 'itemsUsed' | 'fleeTries' | 'delayed' | 'switched'>,
  rules: Rules,
  seed: number,
): BattleState {
  const mk = (s: typeof a): Side => ({
    ...s,
    active: Math.max(
      0,
      s.fighters.findIndex(f => !f.fainted),
    ),
    itemsUsed: 0,
    fleeTries: 0,
    delayed: [],
    switched: false,
  });
  return {
    v: 1,
    turn: 1,
    rng: seedState(seed),
    evSeq: 0,
    sides: [mk(a), mk(b)],
    phase: 'choose',
    need: [false, false],
    result: null,
    rules,
  };
}
export const activeOf = (s: BattleState, side: 0 | 1): Fighter => s.sides[side].fighters[s.sides[side].active];
export const alive = (side: Side) => side.fighters.filter(f => !f.fainted).length;
const hasStatus = (f: Fighter, id: StatusId) => (f.st[id] ?? 0) > 0;
export const effSpeed = (f: Fighter) => f.max.spd * Math.max(0.5, hasStatus(f, 'snare') ? SNARE_MUL : 1);
const isSelfOnly = (m: MoveDef) =>
  m.cat === 'status' && !m.effects.some(e => (e.k === 'inflict' && e.to === 'foe') || (e.k === 'energy' && e.to === 'foe'));

/** Damage of one hit; `roll` is the variance (0.95..1.05) so the forecast and the real hit share one formula. */
function hitDamage(
  att: Fighter,
  def: Fighter,
  mv: MoveDef,
  o: { roll: number; crit: boolean; power?: number; extra?: number; atkStat?: number; same?: boolean },
): { dmg: number; mul: 'advantage' | 'resisted' | 'even' } {
  const attSp = SPECIES_BY_ID[att.species],
    defSp = SPECIES_BY_ID[def.species];
  const A = o.atkStat ?? (mv.cat === 'phys' ? att.max.pow : att.max.spi),
    D = mv.cat === 'phys' ? def.max.grd : def.max.spi;
  const aff = affinityMul(mv.aff, defSp.aff),
    stab = (o.same ?? (mv.aff !== 'neutral' && mv.aff === attSp.aff)) ? STAB : 1;
  let mods = (o.extra ?? 1) * (hasStatus(def, 'exposed') ? EXPOSED_MUL : 1) * (o.crit ? CRIT_MUL : 1) * (def.guard > 0 ? 1 - def.guard : 1);
  mods = Math.min(MOD_MAX, Math.max(MOD_MIN, mods));
  const dmg = Math.max(1, Math.floor((o.power ?? mv.power) * (0.7 + A / (A + D)) * aff * stab * mods * o.roll));
  return {
    dmg,
    mul: matchup(mv.aff, defSp.aff) === 'advantage' ? 'advantage' : matchup(mv.aff, defSp.aff) === 'resisted' ? 'resisted' : 'even',
  };
}
/** What the command dock shows: damage range (no crit, no ward), accuracy, cost, priority and whether the matchup helps. */
export function forecast(state: BattleState, side: 0 | 1, slot: number) {
  const f = activeOf(state, side),
    foe = activeOf(state, other(side)),
    mv = MOVE[f.moves[slot]];
  if (!mv) return null;
  const hits = mv.hits ?? 1;
  const same = mv.aff !== 'neutral' && mv.aff === SPECIES_BY_ID[f.species].aff;
  const extra = mv.effects.some(e => e.k === 'finisher' && foe.hp / foe.max.hp < (e as Extract<Effect, { k: 'finisher' }>).below / 100)
    ? 1.3
    : 1;
  let min = 0,
    max = 0,
    mul: 'advantage' | 'resisted' | 'even' = 'even';
  if (mv.cat !== 'status')
    for (let i = 0; i < hits; i++) {
      const lo = hitDamage(f, foe, mv, { roll: 0.95, crit: false, extra, same }),
        hi = hitDamage(f, foe, mv, { roll: 1.05, crit: false, extra, same });
      min += lo.dmg;
      max += hi.dmg;
      mul = hi.mul;
    }
  else mul = mv.aff === 'neutral' ? 'even' : matchup(mv.aff, SPECIES_BY_ID[foe.species].aff);
  return {
    move: mv,
    min,
    max,
    acc: mv.acc,
    cost: mv.cost,
    prio: mv.prio,
    hits,
    mul,
    affordable: f.energy >= mv.cost || f.charging === mv.id,
    blocked: !!mv.signature && hasStatus(f, 'silence'),
  };
}
export function canUse(f: Fighter, slot: number): { ok: boolean; why?: string } {
  const id = f.moves[slot];
  const mv = id ? MOVE[id] : null;
  if (!mv) return { ok: false, why: 'No technique in that slot.' };
  if (f.charging) return f.charging === id ? { ok: true } : { ok: false, why: 'Charging a technique.' };
  if (mv.signature && hasStatus(f, 'silence')) return { ok: false, why: 'Silenced: signature techniques are blocked.' };
  if (f.energy < mv.cost) return { ok: false, why: `Needs ${mv.cost} energy (has ${f.energy}).` };
  return { ok: true };
}
export function bindChance(foe: Fighter, rarity: Rarity, seal: string, sealAff?: string): number {
  const it = ITEM[seal];
  if (it?.kind !== 'seal') return 0;
  const missing = 1 - foe.hp / foe.max.hp;
  const bad = (['scorch', 'snare', 'daze', 'exposed', 'silence'] as StatusId[]).filter(s => hasStatus(foe, s)).length;
  const status = Math.min(0.1, bad * 0.05);
  let quality = it.amount ?? 0;
  if (seal === 'seal_aff') quality = sealAff && SPECIES_BY_ID[foe.species].aff === sealAff ? 0.15 : 0.03;
  const pen = rarity === 'uncommon' ? 0.06 : rarity === 'rare' ? 0.14 : 0;
  return Math.min(0.95, Math.max(0.05, 0.08 + missing * 0.55 + status + quality - pen));
}
export function fleeChance(state: BattleState): number {
  if (state.rules.alwaysFlee) return 1;
  const me = activeOf(state, 0),
    foe = activeOf(state, 1);
  return Math.min(0.95, Math.max(0.15, 0.35 + (effSpeed(me) / Math.max(1, effSpeed(foe)) - 1) * 0.4 + state.sides[0].fleeTries * 0.2));
}
export function legalCommands(state: BattleState, side: 0 | 1): Command[] {
  if (state.phase !== 'choose') return [];
  const s = state.sides[side],
    f = activeOf(state, side),
    out: Command[] = [];
  if (f.charging) {
    const slot = f.moves.indexOf(f.charging);
    return slot >= 0 ? [{ t: 'move', slot }] : [{ t: 'brace' }];
  }
  f.moves.forEach((_, slot) => {
    if (canUse(f, slot).ok) out.push({ t: 'move', slot });
  });
  out.push({ t: 'brace' });
  s.fighters.forEach((g, i) => {
    if (i !== s.active && !g.fainted) out.push({ t: 'switch', to: i });
  });
  if (s.kind === 'player' || s.kind === 'trainer') {
    if (s.itemsUsed < state.rules.itemLimit && (side === 0 || s.kind === 'trainer'))
      for (const [item, n] of Object.entries(s.items)) {
        if (n <= 0) continue;
        const def = ITEM[item];
        if (!def) continue;
        s.fighters.forEach((g, i) => {
          const ok =
            def.kind === 'heal'
              ? !g.fainted && g.hp < g.max.hp
              : def.kind === 'revive'
                ? g.fainted
                : def.kind === 'energy'
                  ? !g.fainted && i === s.active && g.energy < ENERGY_MAX
                  : def.kind === 'cleanse'
                    ? !g.fainted && Object.keys(g.st).some(k => ['scorch', 'snare', 'daze', 'exposed', 'silence'].includes(k))
                    : false;
          if (ok && def.kind !== 'seal') out.push({ t: 'item', item, target: i });
        });
      }
  }
  if (side === 0 && state.rules.wild) {
    if (state.rules.canBind && !state.rules.storageFull)
      for (const [item, n] of Object.entries(s.items)) if (n > 0 && ITEM[item]?.kind === 'seal') out.push({ t: 'bind', seal: item });
    if (state.rules.canFlee) out.push({ t: 'flee' });
  }
  return out;
}
const isLegal = (state: BattleState, side: 0 | 1, c: Command): boolean =>
  legalCommands(state, side).some(
    x =>
      x.t === c.t &&
      (c.t === 'move'
        ? (x as typeof c).slot === c.slot
        : c.t === 'switch'
          ? (x as typeof c).to === c.to
          : c.t === 'item'
            ? (x as typeof c).item === c.item && (x as typeof c).target === c.target
            : c.t === 'bind'
              ? (x as typeof c).seal === c.seal
              : true),
  );

/** All state changes funnel through this small mutable context so the pure entry points stay readable. */
class Ctx {
  events: Ev[] = [];
  constructor(public s: BattleState) {}
  ev(b: EvBody) {
    this.events.push({ id: this.s.evSeq++, ...b } as Ev);
  }
  rand(): number {
    const [v, n] = nextRng(this.s.rng);
    this.s.rng = n;
    return v;
  }
  f(side: 0 | 1) {
    return activeOf(this.s, side);
  }
}
function setStatus(c: Ctx, side: 0 | 1, status: StatusId, dur: number, queue?: { order: number[]; pos: number }): boolean {
  const f = c.f(side);
  if (f.fainted) return false;
  if (status === 'daze') {
    if (f.dazeImm > 0) {
      c.ev({ k: 'immune', side, status });
      return false;
    }
    // a Daze before the target has acted sends its pending action to the back of this turn; otherwise it waits for next turn
    if (queue) {
      const idx = queue.order.indexOf(side, queue.pos);
      if (idx >= 0) {
        queue.order.splice(idx, 1);
        queue.order.push(side);
        f.dazeImm = 2;
        c.ev({ k: 'daze', side });
        return true;
      }
    }
  }
  f.st[status] = Math.max(f.st[status] ?? 0, dur);
  c.ev({ k: 'status', side, status, on: true });
  return true;
}
function applyDamage(
  c: Ctx,
  side: 0 | 1,
  amount: number,
  mul: 'advantage' | 'resisted' | 'even',
  crit: boolean,
  n: number,
  of: number,
  move: MoveId,
): number {
  const f = c.f(side);
  let dmg = amount,
    absorbed = 0;
  if (f.wardAmt > 0) {
    absorbed = Math.min(f.wardAmt, dmg);
    f.wardAmt -= absorbed;
    dmg -= absorbed;
    if (f.wardAmt <= 0) f.wardDur = 0;
  }
  const held = !!f.loyal && dmg >= f.hp,
    first = held && f.loyal === 1,
    dealt = Math.min(held ? f.hp - 1 : f.hp, dmg);
  if (held) f.loyal = 2;
  if (f.loyal === 2 && n === of) delete f.loyal;
  f.hp -= dealt;
  if (hasStatus(f, 'exposed') && amount > 0) {
    delete f.st.exposed;
    c.ev({ k: 'status', side, status: 'exposed', on: false });
  }
  c.ev({ k: 'hit', side, amount: dealt, absorbed, hp: f.hp, max: f.max.hp, mul, crit, n, of, move });
  if (first) c.ev({ k: 'hold', side });
  if (f.hp <= 0) {
    f.fainted = true;
    c.ev({ k: 'faint', side, idx: c.s.sides[side].active });
  }
  return dealt + absorbed;
}
function doMove(c: Ctx, side: 0 | 1, slot: number, q: { order: number[]; pos: number }) {
  const s = c.s,
    me = c.f(side),
    foeSide = other(side),
    foe = c.f(foeSide),
    id = me.moves[slot],
    mv = MOVE[id];
  if (!mv) return;
  const continuing = me.charging === id;
  const hitsFoe = !isSelfOnly(mv) || mv.cat !== 'status';
  if (mv.signature && hasStatus(me, 'silence')) {
    c.ev({ k: 'silenced', side, move: id });
    return;
  }
  if (!continuing) {
    if (me.energy < mv.cost) return;
    me.energy -= mv.cost;
    if (mv.cost) c.ev({ k: 'energy', side, delta: -mv.cost, energy: me.energy });
    if (mv.charge) {
      me.charging = id;
      me.guard = Math.max(me.guard, 0.3);
      c.ev({ k: 'charge', side, move: id });
      return;
    }
  } else me.charging = null;
  c.ev({ k: 'use', side, move: id, free: continuing });
  if (foe.fainted && hitsFoe) return;
  if (hitsFoe && mv.acc < 100 && c.rand() * 100 >= mv.acc) {
    c.ev({ k: 'miss', side, move: id });
    return;
  }
  let dealtTotal = 0,
    landed = false;
  if (mv.cat !== 'status') {
    const hits = mv.hits ?? 1;
    const pursuit = mv.effects.some(e => e.k === 'pursuit') && s.sides[foeSide].switched;
    const fin = mv.effects.find((e): e is Extract<Effect, { k: 'finisher' }> => e.k === 'finisher');
    for (let i = 0; i < hits && !foe.fainted; i++) {
      const crit = c.rand() < CRIT_CHANCE,
        roll = 0.95 + c.rand() * 0.1;
      const extra = (pursuit ? 1.5 : 1) * (fin && foe.hp / foe.max.hp < fin.below / 100 ? 1.3 : 1);
      const { dmg, mul } = hitDamage(me, foe, mv, { roll, crit, extra });
      dealtTotal += applyDamage(c, foeSide, dmg, mul, crit, i + 1, hits, id);
      landed = true;
    }
    if (mv.delay) {
      s.sides[side].delayed.push({
        from: side,
        move: id,
        turns: mv.delay,
        atk: mv.cat === 'phys' ? me.max.pow : me.max.spi,
        same: mv.aff === SPECIES_BY_ID[me.species].aff,
      });
      c.ev({ k: 'delay', side, move: id });
    }
  } else landed = true;
  for (const e of mv.effects) {
    if (e.k === 'inflict') {
      const tgt = e.to === 'foe' ? foeSide : side;
      if (e.to === 'foe' && (!landed || c.f(tgt).fainted)) continue;
      if (e.chance >= 100 || c.rand() * 100 < e.chance) setStatus(c, tgt, e.status, e.dur, tgt === side ? undefined : q);
    } else if (e.k === 'heal') {
      const amt = Math.min(me.max.hp - me.hp, Math.floor((me.max.hp * e.pct) / 100));
      if (amt > 0) {
        me.hp += amt;
        c.ev({ k: 'heal', side, amount: amt, hp: me.hp });
      }
    } else if (e.k === 'cleanse') {
      for (const k of ['scorch', 'snare', 'daze', 'exposed', 'silence'] as StatusId[])
        if (me.st[k]) {
          delete me.st[k];
          c.ev({ k: 'status', side, status: k, on: false });
        }
    } else if (e.k === 'guard') {
      me.guard = Math.max(me.guard, e.pct / 100);
      c.ev({ k: 'guard', side, pct: e.pct });
    } else if (e.k === 'energy') {
      const tgt = e.to === 'foe' ? foe : me,
        ts = e.to === 'foe' ? foeSide : side;
      if (e.to === 'foe' && !landed) continue;
      const before = tgt.energy;
      tgt.energy = Math.max(0, Math.min(ENERGY_MAX, tgt.energy + e.amount));
      if (tgt.energy !== before) c.ev({ k: 'energy', side: ts, delta: tgt.energy - before, energy: tgt.energy });
    } else if (e.k === 'drain') {
      const amt = Math.min(me.max.hp - me.hp, Math.floor((dealtTotal * e.pct) / 100));
      if (amt > 0 && !me.fainted) {
        me.hp += amt;
        c.ev({ k: 'heal', side, amount: amt, hp: me.hp });
      }
    } else if (e.k === 'recoil') {
      const amt = Math.min(me.hp, Math.floor((dealtTotal * e.pct) / 100));
      if (amt > 0) {
        me.hp -= amt;
        c.ev({ k: 'recoil', side, amount: amt, hp: me.hp });
        if (me.hp <= 0) {
          me.fainted = true;
          c.ev({ k: 'faint', side, idx: s.sides[side].active });
        }
      }
    } else if (e.k === 'ward') {
      me.wardAmt = Math.max(me.wardAmt, Math.floor((me.max.hp * e.pct) / 100));
      me.wardDur = Math.max(me.wardDur, e.dur);
      c.ev({ k: 'ward', side, amount: me.wardAmt });
    }
  }
}
function doAction(c: Ctx, side: 0 | 1, cmd: Command, q: { order: number[]; pos: number }) {
  const s = c.s,
    me = c.f(side),
    sd = s.sides[side];
  if (me.fainted) return;
  if (cmd.t === 'move') return doMove(c, side, cmd.slot, q);
  if (cmd.t === 'brace') {
    me.guard = Math.max(me.guard, 0.5);
    const before = me.energy;
    me.energy = Math.min(ENERGY_MAX, me.energy + BRACE_ENERGY);
    c.ev({ k: 'brace', side });
    if (me.energy !== before) c.ev({ k: 'energy', side, delta: me.energy - before, energy: me.energy });
    return;
  }
  if (cmd.t === 'switch') {
    const from = sd.active;
    const old = me;
    old.st = {};
    old.wardAmt = 0;
    old.wardDur = 0;
    old.guard = 0;
    old.charging = null;
    sd.active = cmd.to;
    sd.switched = true;
    c.ev({ k: 'switch', side, from, to: cmd.to });
    return;
  }
  if (cmd.t === 'item') {
    const def = ITEM[cmd.item],
      tgt = sd.fighters[cmd.target];
    if (!def || !tgt || (sd.items[cmd.item] ?? 0) <= 0) return;
    sd.items[cmd.item]--;
    sd.itemsUsed++;
    if (def.kind === 'heal' && !tgt.fainted) {
      const amt = Math.min(tgt.max.hp - tgt.hp, Math.floor((tgt.max.hp * (def.amount ?? 0)) / 100));
      tgt.hp += amt;
      c.ev({ k: 'item', side, item: cmd.item, target: cmd.target });
      c.ev({ k: 'heal', side, amount: amt, hp: tgt.hp });
    } else if (def.kind === 'revive' && tgt.fainted) {
      tgt.fainted = false;
      tgt.hp = Math.floor((tgt.max.hp * (def.amount ?? 50)) / 100);
      tgt.energy = ENERGY_START;
      c.ev({ k: 'item', side, item: cmd.item, target: cmd.target });
      c.ev({ k: 'heal', side, amount: tgt.hp, hp: tgt.hp });
    } else if (def.kind === 'energy') {
      tgt.energy = Math.min(ENERGY_MAX, tgt.energy + (def.amount ?? 0));
      c.ev({ k: 'item', side, item: cmd.item, target: cmd.target });
      c.ev({ k: 'energy', side, delta: def.amount ?? 0, energy: tgt.energy });
    } else if (def.kind === 'cleanse') {
      for (const k of ['scorch', 'snare', 'daze', 'exposed', 'silence'] as StatusId[])
        if (tgt.st[k]) {
          delete tgt.st[k];
          c.ev({ k: 'status', side, status: k, on: false });
        }
      c.ev({ k: 'item', side, item: cmd.item, target: cmd.target });
    }
    return;
  }
  if (cmd.t === 'bind') {
    if ((sd.items[cmd.seal] ?? 0) <= 0) return;
    sd.items[cmd.seal]--;
    const foe = c.f(other(side));
    const p = bindChance(foe, s.rules.rarity, cmd.seal, cmd.aff),
      ok = c.rand() < p;
    c.ev({ k: 'bind', side, ok, p, seal: cmd.seal });
    if (ok) {
      s.result = { winner: side, reason: 'bound', captured: true };
      s.phase = 'over';
      c.ev({ k: 'end', winner: side, reason: 'bound' });
    }
    return;
  }
  if (cmd.t === 'flee') {
    const p = fleeChance(s),
      ok = c.rand() < p;
    sd.fleeTries++;
    c.ev({ k: 'flee', ok, p });
    if (ok) {
      s.result = { winner: 'draw', reason: 'fled' };
      s.phase = 'over';
      c.ev({ k: 'end', winner: 'draw', reason: 'fled' });
    }
  }
}
const prioOf = (f: Fighter, cmd: Command): number =>
  cmd.t === 'switch' || cmd.t === 'flee'
    ? 6
    : cmd.t === 'item' || cmd.t === 'bind'
      ? 5
      : cmd.t === 'brace'
        ? 3
        : (MOVE[f.moves[cmd.slot]]?.prio ?? 0);
function checkEnd(c: Ctx): boolean {
  const s = c.s;
  if (s.phase === 'over') return true;
  const a = alive(s.sides[0]),
    b = alive(s.sides[1]);
  if (a === 0 || b === 0) {
    const winner: 0 | 1 | 'draw' = a === 0 && b === 0 ? 'draw' : a === 0 ? 1 : 0;
    s.result = { winner, reason: 'defeat' };
    s.phase = 'over';
    c.ev({ k: 'end', winner, reason: 'defeat' });
    return true;
  }
  return false;
}
/** Resolve one turn. Illegal commands become a Brace so a timeout or a bad network message can never stall or cheat the turn. */
export function resolveTurn(prev: BattleState, cmds: [Command, Command]): { state: BattleState; events: Ev[] } {
  const s = clone(prev),
    c = new Ctx(s);
  if (s.phase !== 'choose') return { state: s, events: [] };
  const used: [Command, Command] = [0, 1].map(i => {
    const f = activeOf(s, i as 0 | 1);
    if (f.charging) {
      const slot = f.moves.indexOf(f.charging);
      return slot >= 0 ? ({ t: 'move', slot } as Command) : ({ t: 'brace' } as Command);
    }
    return isLegal(s, i as 0 | 1, cmds[i]) ? cmds[i] : ({ t: 'brace' } as Command);
  }) as [Command, Command];
  c.ev({ k: 'turn', n: s.turn });
  s.sides[0].switched = false;
  s.sides[1].switched = false;
  const keys = [0, 1].map(i => {
    const f = activeOf(s, i as 0 | 1);
    return { side: i as 0 | 1, prio: prioOf(f, used[i]) - (hasStatus(f, 'daze') ? 10 : 0), spd: effSpeed(f), tie: c.rand() };
  });
  keys.sort((x, y) => y.prio - x.prio || y.spd - x.spd || y.tie - x.tie);
  const q = { order: keys.map(k => k.side as number), pos: 0 };
  for (; q.pos < q.order.length; q.pos++) {
    const side = q.order[q.pos] as 0 | 1,
      f = activeOf(s, side);
    if (hasStatus(f, 'daze')) {
      delete f.st.daze;
      f.dazeImm = 2;
      c.ev({ k: 'daze', side });
    }
    doAction(c, side, used[side], q);
    if ((s.phase as BattleState['phase']) === 'over') break;
  }
  if ((s.phase as BattleState['phase']) !== 'over') endTurn(c);
  return { state: s, events: c.events };
}
function endTurn(c: Ctx) {
  const s = c.s;
  for (const sd of [0, 1] as const) {
    const side = s.sides[sd];
    side.delayed = side.delayed.filter(d => {
      d.turns--;
      if (d.turns > 0) return true;
      const foe = c.f(other(sd));
      if (foe.fainted) return false;
      const mv = MOVE[d.move];
      const crit = c.rand() < CRIT_CHANCE,
        roll = 0.95 + c.rand() * 0.1;
      const ghost = activeOf(s, sd);
      const { dmg, mul } = hitDamage(ghost, foe, mv, { roll, crit, atkStat: d.atk, same: d.same });
      applyDamage(c, other(sd), dmg, mul, crit, 1, 1, d.move);
      return false;
    });
  }
  for (const sd of [0, 1] as const) {
    const f = c.f(sd);
    if (f.fainted) continue;
    if (hasStatus(f, 'scorch')) {
      const amt = Math.min(f.hp, Math.max(1, Math.floor(f.max.hp * SCORCH_PCT)));
      f.hp -= amt;
      c.ev({ k: 'tick', side: sd, status: 'scorch', amount: amt, hp: f.hp });
      if (f.hp <= 0) {
        f.fainted = true;
        c.ev({ k: 'faint', side: sd, idx: s.sides[sd].active });
        continue;
      }
    }
    if (hasStatus(f, 'mend')) {
      const amt = Math.min(f.max.hp - f.hp, Math.max(1, Math.floor(f.max.hp * MEND_PCT)));
      if (amt > 0) {
        f.hp += amt;
        c.ev({ k: 'tick', side: sd, status: 'mend', amount: amt, hp: f.hp });
      }
    }
  }
  for (const sd of [0, 1] as const) {
    const f = c.f(sd);
    if (f.fainted) continue;
    for (const k of ['scorch', 'snare', 'ward', 'exposed', 'mend', 'silence'] as StatusId[]) {
      if (k === 'ward') continue;
      const v = f.st[k];
      if (v) {
        if (v - 1 <= 0) {
          delete f.st[k];
          c.ev({ k: 'status', side: sd, status: k, on: false });
        } else f.st[k] = v - 1;
      }
    }
    if (f.wardDur > 0) {
      f.wardDur--;
      if (f.wardDur === 0) f.wardAmt = 0;
    }
    if (f.dazeImm > 0) f.dazeImm--;
    f.guard = 0;
    const before = f.energy;
    f.energy = Math.min(ENERGY_MAX, f.energy + ENERGY_REGEN);
    if (f.energy !== before) c.ev({ k: 'energy', side: sd, delta: f.energy - before, energy: f.energy });
  }
  s.turn++;
  if (checkEnd(c)) return;
  s.need = [c.f(0).fainted, c.f(1).fainted];
  if (s.need[0] || s.need[1]) s.phase = 'replace';
  else if (s.turn > s.rules.maxTurns) {
    s.result = { winner: 'draw', reason: 'timeout' };
    s.phase = 'over';
    c.ev({ k: 'end', winner: 'draw', reason: 'timeout' });
  }
}
/** A side sends in a reserve after a faint. Replacement never costs an action. */
export function replaceFainted(prev: BattleState, side: 0 | 1, idx: number): { state: BattleState; events: Ev[] } {
  const s = clone(prev),
    c = new Ctx(s);
  const g = s.sides[side].fighters[idx];
  if (s.phase !== 'replace' || !s.need[side] || !g || g.fainted) return { state: s, events: [] };
  s.sides[side].active = idx;
  s.need[side] = false;
  c.ev({ k: 'send', side, idx });
  if (!s.need[0] && !s.need[1]) s.phase = 'choose';
  return { state: s, events: c.events };
}
export const bestReplacement = (state: BattleState, side: 0 | 1): number => {
  const sd = state.sides[side],
    foe = activeOf(state, other(side)),
    foeAff = SPECIES_BY_ID[foe.species].aff;
  let best = -1,
    score = -1e9;
  sd.fighters.forEach((g, i) => {
    if (g.fainted) return;
    const sp: SpeciesDef = SPECIES_BY_ID[g.species];
    const sc =
      (matchup(sp.aff, foeAff) === 'advantage' ? 30 : matchup(sp.aff, foeAff) === 'resisted' ? -30 : 0) +
      (matchup(foeAff, sp.aff) === 'advantage' ? -25 : matchup(foeAff, sp.aff) === 'resisted' ? 25 : 0) +
      (g.hp / g.max.hp) * 20;
    if (sc > score) {
      score = sc;
      best = i;
    }
  });
  return best;
};
