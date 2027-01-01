/** Fracture Beasts battle engine: one or two creatures a side, orders given at the same time, a deterministic resolution with a serialisable seeded generator.
 *  Order of a turn: every action is sorted by priority class (switch/flee 6, item/bind 5, cover 4, brace 3, joint attack 0, techniques -1..+2; a Dazed actor goes last), then by speed, then by a
 *  seeded tie. Each resolves in turn; then delayed strikes, states that tick, passives, energy, stances. Fallen creatures are replaced after the action list.
 *  Presses at the moment of impact are answers to numbered `beat` events: resolve with the answers so far, play up to `awaiting`, ask, and resolve again with one more. The same answers always give
 *  the same turn, and nothing before an unanswered beat ever changes. */
import { BOSS, phaseAt } from '../content/bosses';
import { comboOf, type ComboDef } from '../content/combos';
import { ITEM } from '../content/items';
import { JOINT, MOVE } from '../content/moves';
import type { Act, PerkDef } from '../content/perks';
import { SPECIES_BY_ID } from '../content/species';
import {
  affOf,
  aimed,
  alive,
  at,
  bindChance,
  costOf,
  CRIT_CHANCE,
  effSpeed,
  ENERGY_MAX,
  ENERGY_START,
  finisher,
  fleeChance,
  HARMFUL,
  has,
  hitDamage,
  isLegal,
  isSelfOnly,
  jointOf,
  legalCommands,
  other,
  partnerOf,
  perkMul,
  perksOf,
  poiseHit,
  RES_MAX,
  rollRng,
  setUp,
  slotOf,
  standing,
  sum,
} from './battleMath';
import type {
  BattleState,
  Command,
  Delayed,
  Ev,
  EvBody,
  Fighter,
  Grade,
  GuardRule,
  Mul,
  Orders,
  Rules,
  SideId,
  SideSetup,
  Slot,
} from './battleTypes';
import { matchup } from './stats';
import type { MoveDef, MoveId, StatusId } from './types';

export type * from './battleTypes';
export {
  activeOf,
  affOf,
  aimed,
  alive,
  asBoss,
  at,
  bindChance,
  canShare,
  chooseIdle,
  canUse,
  costOf,
  defaultRules,
  effSpeed,
  fighterFromCreature,
  fleeChance,
  forecast,
  isAllowed,
  isSelfOnly,
  jointOf,
  legalCommands,
  partnerOf,
  perksOf,
  replacements,
  RES_MAX,
  slotOf,
  standing,
} from './battleMath';

const REGEN = 15,
  BRACE_ENERGY = 25,
  COVER_ENERGY = 10,
  SCORCH_PCT = 0.06,
  MEND_PCT = 0.06,
  STRIKE: Record<Grade, number> = { 0: 1, 1: 1.08, 2: 1.18, 3: 1.18 },
  GUARD: Record<GuardRule, Record<Grade, number>> = {
    any: { 0: 1, 1: 0.8, 2: 0.55, 3: 0 },
    block: { 0: 1, 1: 0.75, 2: 0.5, 3: 1 },
    dodge: { 0: 1, 1: 0.92, 2: 0.8, 3: 0 },
  },
  GAIN = { advantage: 8, even: 4, resisted: 1, perfect: 5, saved: 7, combo: 14, break: 16, counter: 12, struck: 3 };

interface Entry {
  side: SideId;
  i: number;
  cmd: Command;
  prio: number;
  spd: number;
  tie: number;
}
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** All state changes funnel through this small mutable context so the pure entry points stay readable. */
class Ctx {
  events: Ev[] = [];
  queue: Entry[] = [];
  pos = -1;
  asked = 0;
  awaiting: number | null = null;
  constructor(
    public s: BattleState,
    readonly beats: readonly Grade[] = [],
  ) {}
  ev(b: EvBody) {
    this.events.push({ id: this.s.evSeq++, ...b } as Ev);
  }
  rand = () => rollRng(this.s);
  f = (side: SideId, i: number): Fighter => this.s.sides[side].fighters[i];
  beat(kind: 'strike' | 'guard', side: SideId, i: number, move: MoveId, rule: GuardRule = 'any'): Grade {
    if (side !== 0 || this.s.rules.timing === 'off') return 0;
    if (this.s.rules.timing === 'auto') return 1;
    const n = this.asked++;
    this.ev({ k: 'beat', n, kind, side, i, move, rule });
    if (n >= this.beats.length) {
      this.awaiting ??= n;
      return 0;
    }
    const grade = this.beats[n];
    this.ev({ k: 'timed', kind, side, i, grade });
    return grade;
  }
  energy(side: SideId, i: number, delta: number) {
    const f = this.f(side, i),
      before = f.energy;
    f.energy = Math.max(0, Math.min(ENERGY_MAX, f.energy + delta));
    if (f.energy !== before) this.ev({ k: 'energy', side, i, delta: f.energy - before, energy: f.energy });
  }
  heal(side: SideId, i: number, amount: number, by?: number) {
    const f = this.f(side, i);
    if (f.fainted) return;
    const care = by === undefined ? 1 : perkMul(this.f(side, by), p => p.care),
      amt = Math.min(f.max.hp - f.hp, Math.floor(amount * care));
    if (amt <= 0) return;
    f.hp += amt;
    this.ev({ k: 'heal', side, i, amount: amt, hp: f.hp, ...(by !== undefined && by !== i ? { by } : {}) });
  }
  res(side: SideId, n: number, who?: number) {
    const sd = this.s.sides[side],
      before = sd.res;
    sd.res = Math.max(
      0,
      Math.min(RES_MAX, Math.round(sd.res + n * (n > 0 && who !== undefined ? perkMul(this.f(side, who), p => p.res) : 1))),
    );
    if (sd.res !== before) this.ev({ k: 'res', side, value: sd.res });
  }
}

function ward(c: Ctx, side: SideId, i: number, pct: number, dur = 3) {
  const f = c.f(side, i);
  f.wardAmt = Math.max(f.wardAmt, Math.floor((f.max.hp * pct) / 100));
  f.wardDur = Math.max(f.wardDur, dur);
  c.ev({ k: 'ward', side, i, amount: f.wardAmt });
}
function cleanse(c: Ctx, side: SideId, i: number) {
  const f = c.f(side, i);
  for (const k of HARMFUL)
    if (f.st[k]) {
      delete f.st[k];
      c.ev({ k: 'status', side, i, status: k, on: false });
    }
}
function setStatus(c: Ctx, side: SideId, i: number, status: StatusId, dur: number, by?: Fighter): boolean {
  const f = c.f(side, i);
  if (f.fainted) return false;
  if (perksOf(f).some(p => p.immune?.includes(status)) || (status === 'daze' && f.dazeImm > 0)) {
    c.ev({ k: 'immune', side, i, status });
    return false;
  }
  if (status === 'daze') {
    // a Daze before the target has acted sends its pending action to the back of this turn; otherwise it waits for next turn
    const n = c.queue.findIndex((q, k) => k > c.pos && q.side === side && q.i === i);
    if (n >= 0) {
      c.queue.push(...c.queue.splice(n, 1));
      f.dazeImm = 2;
      c.ev({ k: 'daze', side, i });
      return true;
    }
  }
  f.st[status] = Math.max(f.st[status] ?? 0, dur + (by && status !== 'daze' ? sum(by, p => p.linger) : 0));
  c.ev({ k: 'status', side, i, status, on: true });
  return true;
}
/** Runs what a passive does. `foe` is the creature on the other side that caused it, when there is one. */
function act(c: Ctx, side: SideId, i: number, a: Act, foe?: number): boolean {
  const mate = partnerOf(c.s, side, i),
    whom = (to?: 'self' | 'ally' | 'team' | 'foe') =>
      to === 'ally' ? (mate >= 0 ? [mate] : []) : to === 'team' ? [i, ...(mate >= 0 ? [mate] : [])] : [i];
  switch (a.k) {
    case 'energy':
      if (a.to === 'foe') {
        if (foe === undefined) return false;
        c.energy(other(side), foe, a.n);
      } else for (const n of whom(a.to)) c.energy(side, n, a.n);
      return true;
    case 'heal': {
      const list = whom(a.to).filter(n => !c.f(side, n).fainted && c.f(side, n).hp < c.f(side, n).max.hp);
      for (const n of list) c.heal(side, n, (c.f(side, n).max.hp * a.pct) / 100, i);
      return list.length > 0;
    }
    case 'ward': {
      const list = whom(a.to).filter(n => c.f(side, n).wardAmt < Math.floor((c.f(side, n).max.hp * a.pct) / 100));
      for (const n of list) ward(c, side, n, a.pct);
      return list.length > 0;
    }
    case 'cleanse':
      cleanse(c, side, i);
      return true;
    case 'res':
      c.res(side, a.n);
      return true;
    case 'inflict': {
      if (a.chance !== undefined && c.rand() * 100 >= a.chance) return false;
      if (a.to === 'self') return setStatus(c, side, i, a.status, a.dur);
      const them = other(side),
        list = a.to === 'foes' ? standing(c.s, them).map(n => c.s.sides[them].active[n]) : foe === undefined ? [] : [foe];
      return list.map(n => setStatus(c, them, n, a.status, a.dur, c.f(side, i))).some(Boolean);
    }
  }
}
function runPerks(c: Ctx, side: SideId, i: number, pick: (p: PerkDef) => Act[] | undefined, foe?: number, say = true) {
  for (const p of perksOf(c.f(side, i))) {
    const acts = pick(p);
    if (!acts?.length) continue;
    const at = c.events.length,
      did = acts.map(a => act(c, side, i, a, foe)).some(Boolean);
    if (did && say) c.events.splice(at, 0, { id: 0, k: 'perk', side, i, perk: p.id });
  }
}
function faint(c: Ctx, side: SideId, i: number) {
  const f = c.f(side, i);
  f.fainted = true;
  f.charging = null;
  f.st = {};
  f.broken = 0;
  for (const k of ['stunned', 'cover', 'mark', 'joined', 'ready', 'aim'] as const) delete f[k];
  c.ev({ k: 'faint', side, i });
}
/** A boss passes into its next phase when its health falls far enough. */
function phase(c: Ctx, side: SideId, i: number) {
  const f = c.f(side, i),
    def = f.boss && BOSS[f.boss.id];
  if (!f.boss || !def?.phases.length || f.fainted) return;
  const n = phaseAt(def, f.hp / f.max.hp);
  if (n <= f.boss.phase) return;
  const old = new Set(def.phases.flatMap(p => p.perks)),
    now = def.phases[n];
  f.perks = [...f.perks.filter(p => !old.has(p)), ...now.perks];
  f.boss = { ...f.boss, phase: n, acts: now.acts ?? 1 };
  cleanse(c, side, i);
  c.ev({ k: 'phase', side, i, phase: n });
}
function applyDamage(
  c: Ctx,
  side: SideId,
  i: number,
  amount: number,
  o: { mul: Mul; crit?: boolean; n?: number; of?: number; move: MoveId; by: number },
): number {
  const f = c.f(side, i),
    n = o.n ?? 1,
    of = o.of ?? 1;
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
  if (has(f, 'exposed') && amount > 0) {
    delete f.st.exposed;
    c.ev({ k: 'status', side, i, status: 'exposed', on: false });
  }
  c.ev({ k: 'hit', side, i, amount: dealt, absorbed, hp: f.hp, max: f.max.hp, mul: o.mul, crit: !!o.crit, n, of, move: o.move, by: o.by });
  if (first) c.ev({ k: 'hold', side, i });
  if (f.hp <= 0) faint(c, side, i);
  else {
    if (!f.rallied && f.hp / f.max.hp < 1 / 3 && perksOf(f).some(p => p.rally)) {
      f.rallied = true;
      runPerks(c, side, i, p => p.rally);
    }
    phase(c, side, i);
  }
  return dealt + absorbed;
}
/** Stance damage. A broken creature loses its next action, whatever it was gathering, and takes more damage until the end of the next turn. */
function crack(c: Ctx, side: SideId, i: number, n: number, by: number) {
  const f = c.f(side, i);
  if (f.fainted || f.broken || n <= 0) return;
  f.poise = Math.max(0, f.poise - n);
  c.ev({ k: 'poise', side, i, poise: f.poise, max: f.poiseMax });
  if (f.poise > 0) return;
  f.broken = 2;
  f.charging = null;
  f.guard = 0;
  f.wardAmt = 0;
  f.wardDur = 0;
  delete f.cover;
  const waiting = c.queue.some((q, k) => k > c.pos && q.side === side && q.i === i);
  if (waiting) c.queue = c.queue.filter((q, k) => k <= c.pos || q.side !== side || q.i !== i);
  else f.stunned = true;
  c.ev({ k: 'break', side, i, lost: waiting });
  c.res(other(side), GAIN.break, by);
  c.res(side, -10);
}
/** Where a single strike ends up: a partner that covers takes it instead. */
function shielded(c: Ctx, side: SideId, i: number): number {
  const p = partnerOf(c.s, side, i);
  if (p < 0 || !c.f(side, p).cover) return i;
  c.ev({ k: 'shield', side, i: p, for: i });
  return p;
}
interface Blow {
  strike: Grade;
  guard: Grade;
  rule: GuardRule;
  spread: boolean;
}
/** One technique landing on one creature: its hits, the elements that meet, stance, states and passives. Returns the damage done. */
function land(c: Ctx, side: SideId, i: number, foe: number, mv: MoveDef, b: Blow): number {
  const them = other(side),
    me = c.f(side, i),
    f = c.f(them, foe),
    mul = matchup(mv.aff, affOf(f)),
    mate = partnerOf(c.s, them, foe);
  if (b.guard === 3 && b.rule !== 'block') {
    c.res(them, GAIN.saved, foe);
    return 0;
  }
  let combo: ComboDef | null = null;
  if (f.mark && f.mark.by !== i && !f.joined) {
    combo = comboOf(f.mark.aff, mv.aff);
    f.joined = true;
    c.ev({ k: 'combo', side: them, i: foe, combo: combo.id });
  } else if (!f.mark) f.mark = { aff: mv.aff, by: i };
  let countered = false;
  if (f.arrived && mul === 'resisted') {
    countered = true;
    f.ready = true;
    c.ev({ k: 'counter', side: them, i: foe });
    c.energy(them, foe, 20);
    c.res(them, GAIN.counter, foe);
  }
  const hits = mv.hits ?? 1,
    pursuit = mv.effects.some(e => e.k === 'pursuit') && c.s.sides[them].switched,
    paired = partnerOf(c.s, side, i) >= 0;
  let total = 0,
    crits = 0;
  for (let n = 0; n < hits && !f.fainted; n++) {
    const crit = c.rand() < CRIT_CHANCE + sum(me, p => p.crit),
      roll = 0.95 + c.rand() * 0.1,
      extra =
        (pursuit ? 1.5 : 1) *
        finisher(mv, f) *
        (1 + (combo?.mul ?? 0)) *
        STRIKE[b.strike] *
        GUARD[b.rule][b.guard] *
        (countered ? 0.75 : 1);
    const { dmg } = hitDamage(me, f, mv, { roll, crit, extra, spread: b.spread, paired, covered: mate >= 0 ? c.f(them, mate) : undefined });
    if (crit) crits++;
    total += applyDamage(c, them, foe, dmg, { mul: mv.aff === 'neutral' ? 'even' : mul, crit, n: n + 1, of: hits, move: mv.id, by: i });
  }
  c.res(side, GAIN[mv.aff === 'neutral' ? 'even' : mul] + (b.strike === 2 ? GAIN.perfect : 0) + (combo ? GAIN.combo : 0), i);
  c.res(them, b.guard >= 2 ? GAIN.saved : GAIN.struck, foe);
  const base = poiseHit(me, f, mv, mul);
  crack(
    c,
    them,
    foe,
    base ? base + (b.strike === 2 ? 1 : 0) + (combo ? 1 + (combo.poise ?? 0) : 0) + (crits ? 1 : 0) - (b.guard ? 1 : 0) : 0,
    i,
  );
  if (combo) meet(c, side, i, foe, combo, total);
  if (!f.fainted) runPerks(c, them, foe, p => p.struck, i);
  if (!me.fainted) {
    if (!f.fainted) runPerks(c, side, i, p => p.landed, foe, false);
    else runPerks(c, side, i, p => p.felled);
  }
  return total;
}
/** The side effects of two elements meeting. */
function meet(c: Ctx, side: SideId, i: number, foe: number, combo: ComboDef, total: number) {
  const them = other(side),
    f = c.f(them, foe),
    mate = partnerOf(c.s, them, foe);
  if (combo.inflict && !f.fainted) setStatus(c, them, foe, combo.inflict[0], combo.inflict[1], c.f(side, i));
  if (combo.sap && !f.fainted) c.energy(them, foe, -combo.sap);
  if (combo.mend) for (const n of [i, partnerOf(c.s, side, i)]) if (n >= 0) c.heal(side, n, (c.f(side, n).max.hp * combo.mend) / 100);
  if (combo.splash && mate >= 0)
    applyDamage(c, them, mate, Math.max(1, Math.floor(total * combo.splash)), { mul: 'even', move: 'joint', by: i });
}
function doMove(c: Ctx, side: SideId, i: number, cmd: Extract<Command, { t: 'move' }>) {
  const s = c.s,
    me = c.f(side, i),
    them = other(side),
    id = me.moves[cmd.slot],
    mv = MOVE[id];
  if (!mv) return;
  const continuing = me.charging === id;
  if (mv.signature && has(me, 'silence')) {
    me.charging = null;
    c.ev({ k: 'silenced', side, i, move: id });
    return;
  }
  if (!continuing) {
    const cost = costOf(me, mv);
    if (me.energy < cost) return;
    if (cost) c.energy(side, i, -cost);
    if (mv.charge) {
      me.charging = id;
      me.aim = aimed(s, side, cmd.at);
      if (!mv.great) me.guard = Math.max(me.guard, 0.3);
      c.ev({ k: 'charge', side, i, move: id });
      return;
    }
  } else me.charging = null;
  const want = continuing ? me.aim : cmd.at;
  delete me.aim;
  const up = standing(s, them).map(n => s.sides[them].active[n]),
    selfOnly = isSelfOnly(mv),
    mate = partnerOf(s, side, i),
    onto = selfOnly && cmd.ally && mate >= 0 ? mate : i;
  let targets = selfOnly ? [] : mv.spread ? up : up.length ? [s.sides[them].active[aimed(s, side, want)]] : [];
  c.ev({ k: 'use', side, i, move: id, free: continuing, to: selfOnly ? [onto] : targets, toSide: selfOnly ? side : them });
  if (!selfOnly && !targets.length) return;
  if (!mv.spread && targets.length && mv.power > 0) targets = [shielded(c, them, targets[0])];
  const strike = mv.power > 0 ? c.beat('strike', side, i, id) : 0,
    rule: GuardRule = mv.spread ? 'block' : mv.charge ? 'dodge' : 'any',
    guard = mv.power > 0 && targets.length ? c.beat('guard', them, targets[0], id, rule) : 0,
    spread = !!mv.spread && targets.length > 1;
  let total = 0;
  const landed: number[] = [];
  for (const t of targets) {
    if (c.f(them, t).fainted) continue;
    if (mv.acc < 100 && c.rand() * 100 >= mv.acc) {
      c.ev({ k: 'miss', side, i, move: id, at: t });
      continue;
    }
    if (mv.power > 0) {
      const dealt = land(c, side, i, t, mv, { strike, guard, rule, spread });
      total += dealt;
      if (dealt || guard !== 3) landed.push(t);
    } else landed.push(t);
    if (guard === 2) c.energy(them, t, 8);
    if (me.fainted) break;
  }
  if (mv.power > 0) delete me.ready;
  if (mv.delay && targets.length) {
    s.sides[side].delayed.push({
      by: i,
      at: Math.max(0, slotOf(s, them, targets[0])) as Slot,
      move: id,
      turns: mv.delay,
      atk: mv.cat === 'phys' ? me.max.pow : me.max.spi,
      same: mv.aff === SPECIES_BY_ID[me.species].aff,
    });
    c.ev({ k: 'delay', side, i, move: id });
  }
  effects(c, side, i, onto, mv, landed, total);
}
function effects(c: Ctx, side: SideId, i: number, onto: number, mv: MoveDef, landed: number[], total: number) {
  const them = other(side),
    me = c.f(side, i);
  for (const e of mv.effects) {
    if (e.k === 'inflict') {
      if (e.to === 'self') setStatus(c, side, onto, e.status, e.dur, me);
      else
        for (const t of landed)
          if (!c.f(them, t).fainted && (e.chance >= 100 || c.rand() * 100 < e.chance)) setStatus(c, them, t, e.status, e.dur, me);
    } else if (me.fainted) continue;
    else if (e.k === 'heal') c.heal(side, onto, (c.f(side, onto).max.hp * e.pct) / 100, i);
    else if (e.k === 'cleanse') cleanse(c, side, onto);
    else if (e.k === 'guard') {
      me.guard = Math.max(me.guard, e.pct / 100);
      c.ev({ k: 'guard', side, i, pct: e.pct });
    } else if (e.k === 'energy') {
      if (e.to === 'self') c.energy(side, onto, e.amount);
      else for (const t of landed) if (!c.f(them, t).fainted) c.energy(them, t, e.amount);
    } else if (e.k === 'drain') c.heal(side, i, (total * e.pct) / 100, i);
    else if (e.k === 'recoil') {
      const amt = Math.min(me.hp, Math.floor((total * e.pct) / 100));
      if (amt > 0) {
        me.hp -= amt;
        c.ev({ k: 'recoil', side, i, amount: amt, hp: me.hp });
        if (me.hp <= 0) faint(c, side, i);
      }
    } else if (e.k === 'ward') ward(c, side, onto, e.pct, e.dur);
  }
}
function doJoint(c: Ctx, side: SideId, i: number, want: Slot | undefined) {
  const s = c.s,
    them = other(side),
    up = standing(s, them);
  if (s.sides[side].res < RES_MAX || !up.length) return;
  const from = slotOf(s, side, i),
    j = jointOf(s, side, from, aimed(s, side, want)),
    main = s.sides[them].active[aimed(s, side, want)],
    rest = j.mate ? up.map(n => s.sides[them].active[n]).filter(n => n !== main) : [];
  c.res(side, -RES_MAX);
  c.ev({ k: 'joint', side, i, with: j.pi >= 0 ? j.pi : null, combo: j.combo.id, to: [main, ...rest] });
  const strike = c.beat('strike', side, i, JOINT.id),
    guard = c.beat('guard', them, main, JOINT.id, 'block');
  for (const t of [main, ...rest]) {
    const f = c.f(them, t);
    if (f.fainted) continue;
    const { dmg, mul } = hitDamage(j.me, f, JOINT, {
      ...j.opts,
      roll: 0.95 + c.rand() * 0.1,
      extra: STRIKE[strike] * GUARD.block[guard] * (t === main ? 1 : j.other),
    });
    const total = applyDamage(c, them, t, dmg, { mul, move: JOINT.id, by: i });
    crack(c, them, t, t === main ? 4 : 2, i);
    if (t === main) meet(c, side, i, t, { ...j.combo, splash: undefined }, total);
  }
}
function doAction(c: Ctx, side: SideId, i: number, cmd: Command) {
  const s = c.s,
    me = c.f(side, i),
    sd = s.sides[side];
  if (me.fainted) return;
  switch (cmd.t) {
    case 'move':
      return doMove(c, side, i, cmd);
    case 'joint':
      return doJoint(c, side, i, cmd.at);
    case 'wait':
      if (me.stunned) {
        delete me.stunned;
        c.ev({ k: 'stunned', side, i });
      }
      return;
    case 'brace':
      me.guard = Math.max(me.guard, 0.5);
      c.ev({ k: 'brace', side, i });
      c.energy(side, i, BRACE_ENERGY);
      if (!me.broken && me.poise < me.poiseMax) {
        me.poise = Math.min(me.poiseMax, me.poise + 1);
        c.ev({ k: 'poise', side, i, poise: me.poise, max: me.poiseMax });
      }
      return;
    case 'cover':
      me.guard = Math.max(me.guard, 0.35);
      me.cover = true;
      c.ev({ k: 'cover', side, i });
      c.energy(side, i, COVER_ENERGY);
      return;
    case 'switch': {
      const slot = slotOf(s, side, i);
      if (slot < 0 || sd.active.includes(cmd.to) || sd.fighters[cmd.to]?.fainted) return;
      leave(me);
      sd.active[slot] = cmd.to;
      sd.switched = true;
      c.ev({ k: 'switch', side, slot, from: i, to: cmd.to });
      enter(c, side, cmd.to);
      sd.fighters[cmd.to].fought = sd.fighters[cmd.to].arrived = true;
      return;
    }
    case 'item':
      return spendItem(c, side, cmd);
    case 'bind': {
      if ((sd.items[cmd.seal] ?? 0) <= 0) return;
      sd.items[cmd.seal]--;
      const idx = s.sides[other(side)].active[aimed(s, side, cmd.at)],
        p = bindChance(c.f(other(side), idx), SPECIES_BY_ID[c.f(other(side), idx).species].rarity, cmd.seal, cmd.aff),
        ok = c.rand() < p;
      c.ev({ k: 'bind', side, ok, p, seal: cmd.seal, at: idx });
      if (ok) over(c, { winner: side, reason: 'bound', captured: true, idx });
      return;
    }
    case 'flee': {
      const p = fleeChance(s),
        ok = c.rand() < p;
      sd.fleeTries++;
      c.ev({ k: 'flee', ok, p });
      if (ok) over(c, { winner: 'draw', reason: 'fled' });
    }
  }
}
function spendItem(c: Ctx, side: SideId, cmd: Extract<Command, { t: 'item' }>) {
  const sd = c.s.sides[side],
    def = ITEM[cmd.item],
    tgt = sd.fighters[cmd.target];
  if (!def || !tgt || (sd.items[cmd.item] ?? 0) <= 0) return;
  sd.items[cmd.item]--;
  sd.itemsUsed++;
  c.ev({ k: 'item', side, item: cmd.item, target: cmd.target });
  if (def.kind === 'heal') c.heal(side, cmd.target, (tgt.max.hp * (def.amount ?? 0)) / 100);
  else if (def.kind === 'revive' && tgt.fainted) {
    tgt.fainted = false;
    tgt.hp = Math.floor((tgt.max.hp * (def.amount ?? 50)) / 100);
    tgt.energy = ENERGY_START;
    tgt.poise = tgt.poiseMax;
    c.ev({ k: 'heal', side, i: cmd.target, amount: tgt.hp, hp: tgt.hp });
  } else if (def.kind === 'energy') c.energy(side, cmd.target, def.amount ?? 0);
  else if (def.kind === 'cleanse') cleanse(c, side, cmd.target);
}
/** A creature that leaves the field drops its states, wards and whatever it was gathering, and catches its stance again. */
function leave(f: Fighter) {
  f.st = {};
  f.wardAmt = 0;
  f.wardDur = 0;
  f.guard = 0;
  f.charging = null;
  f.broken = 0;
  f.poise = f.poiseMax;
  for (const k of ['stunned', 'cover', 'mark', 'joined', 'ready', 'arrived', 'aim'] as const) delete f[k];
}
function enter(c: Ctx, side: SideId, i: number) {
  c.f(side, i).since = 0;
  runPerks(c, side, i, p => p.enter);
}
function over(c: Ctx, result: NonNullable<BattleState['result']>) {
  c.s.result = result;
  c.s.phase = 'over';
  c.ev({ k: 'end', winner: result.winner, reason: result.reason });
}
const PRIO: Partial<Record<Command['t'], number>> = { switch: 6, flee: 6, item: 5, bind: 5, cover: 4, brace: 3 };
const prioOf = (f: Fighter, cmd: Command): number => PRIO[cmd.t] ?? (cmd.t === 'move' ? (MOVE[f.moves[cmd.slot]]?.prio ?? 0) : 0);
const isOver = (s: BattleState) => s.phase === 'over';
function checkEnd(c: Ctx): boolean {
  const s = c.s;
  if (isOver(s)) return true;
  const a = alive(s.sides[0]),
    b = alive(s.sides[1]);
  if (a && b) return false;
  over(c, { winner: !a && !b ? 'draw' : !a ? 1 : 0, reason: 'defeat' });
  return true;
}
/** What a side really does: orders that are not allowed become a Brace, so a late or broken message can never stall or cheat a turn. */
function settle(s: BattleState, side: SideId, orders: Orders): { i: number; cmd: Command }[] {
  const list = Array.isArray(orders) ? orders : [orders],
    sd = s.sides[side],
    out: { i: number; cmd: Command }[] = [],
    lead = list.findIndex(c => c.t === 'joint');
  if (lead >= 0 && lead < sd.active.length && isLegal(s, side, list[lead], lead))
    return sd.active.flatMap((i, slot) =>
      slot === lead ? [{ i, cmd: list[lead] }] : sd.fighters[i].fainted ? [] : [{ i, cmd: { t: 'assist' } as Command }],
    );
  sd.active.forEach((i, slot) => {
    if (sd.fighters[i].fainted) return;
    const forced = legalCommands(s, side, slot, out[0]?.cmd),
      want = list[slot];
    const cmd =
      forced.length === 1 && (forced[0].t === 'wait' || sd.fighters[i].charging)
        ? forced[0]
        : want && (isLegal(s, side, want, slot, out[0]?.cmd) || begins(sd.fighters[i], want))
          ? want
          : ({ t: 'brace' } as Command);
    out.push({ i, cmd });
  });
  // a boss that acts twice gives its second order after the others
  sd.active.forEach((i, slot) => {
    const f = sd.fighters[i],
      more = list[sd.active.length];
    if ((f.boss?.acts ?? 1) > 1 && !f.fainted && !f.stunned && !f.charging && more?.t === 'move' && isLegal(s, side, more, slot))
      out.push({ i, cmd: more });
  });
  return out;
}
/** a boss may begin its great attack; nobody else is ever offered one */
const begins = (f: Fighter, c: Command) => !!f.boss && c.t === 'move' && !!MOVE[f.moves[c.slot]]?.great;

export interface Resolved {
  state: BattleState;
  events: Ev[];
  /** the first beat nobody answered; what follows it is only a guess */ awaiting: number | null;
}
export function resolveTurn(prev: BattleState, cmds: [Orders, Orders], beats: readonly Grade[] = []): Resolved {
  const s = clone(prev),
    c = new Ctx(s, beats);
  if (s.phase !== 'choose') return { state: s, events: [], awaiting: null };
  c.ev({ k: 'turn', n: s.turn });
  for (const sd of [0, 1] as const)
    for (const { i, cmd } of settle(s, sd, cmds[sd])) {
      const f = c.f(sd, i);
      c.queue.push({ side: sd, i, cmd, prio: prioOf(f, cmd) - (has(f, 'daze') ? 10 : 0), spd: effSpeed(f), tie: c.rand() });
    }
  for (const sd of s.sides) sd.switched = false;
  c.queue.sort((x, y) => y.prio - x.prio || y.spd - x.spd || y.tie - x.tie);
  for (c.pos = 0; c.pos < c.queue.length; c.pos++) {
    const { side, i, cmd } = c.queue[c.pos],
      f = c.f(side, i);
    if (has(f, 'daze')) {
      delete f.st.daze;
      f.dazeImm = 2;
      c.ev({ k: 'daze', side, i });
    }
    doAction(c, side, i, cmd);
    if (isOver(s)) break;
  }
  if (!isOver(s)) endTurn(c);
  renumber(c, prev.evSeq);
  return { state: s, events: c.events, awaiting: c.awaiting };
}
/** passives are announced before what they did, so the numbers are given once the order is final */
function renumber(c: Ctx, from: number) {
  c.events.forEach((e, n) => {
    e.id = from + n;
  });
  c.s.evSeq = from + c.events.length;
}
const field = (s: BattleState): [SideId, number][] =>
  ([0, 1] as const).flatMap(sd => standing(s, sd).map(n => [sd, s.sides[sd].active[n]] as [SideId, number]));
function strikeLater(c: Ctx, sd: SideId, d: Delayed) {
  const them = other(sd),
    up = standing(c.s, them);
  if (!up.length) return;
  const t = c.s.sides[them].active[up.includes(d.at) ? d.at : up[0]],
    crit = c.rand() < CRIT_CHANCE,
    { dmg, mul } = hitDamage(c.f(sd, d.by), c.f(them, t), MOVE[d.move], {
      roll: 0.95 + c.rand() * 0.1,
      crit,
      atkStat: d.atk,
      same: d.same,
    });
  applyDamage(c, them, t, dmg, { mul, crit, move: d.move, by: d.by });
}
function endTurn(c: Ctx) {
  const s = c.s;
  for (const sd of [0, 1] as const) {
    const side = s.sides[sd],
      due = side.delayed.filter(d => --d.turns <= 0);
    side.delayed = side.delayed.filter(d => d.turns > 0);
    for (const d of due) strikeLater(c, sd, d);
  }
  for (const [sd, i] of field(s)) {
    const f = c.f(sd, i);
    if (has(f, 'scorch')) {
      const amt = Math.min(f.hp, Math.max(1, Math.floor(f.max.hp * SCORCH_PCT * (f.boss ? 0.5 : 1))));
      f.hp -= amt;
      c.ev({ k: 'tick', side: sd, i, status: 'scorch', amount: amt, hp: f.hp });
      if (f.hp <= 0) {
        faint(c, sd, i);
        continue;
      }
      phase(c, sd, i);
    }
    if (has(f, 'mend')) {
      const amt = Math.min(f.max.hp - f.hp, Math.max(1, Math.floor(f.max.hp * MEND_PCT)));
      if (amt > 0) {
        f.hp += amt;
        c.ev({ k: 'tick', side: sd, i, status: 'mend', amount: amt, hp: f.hp });
      }
    }
  }
  for (const [sd, i] of field(s)) {
    const f = c.f(sd, i);
    if (!f.broken) runPerks(c, sd, i, p => p.turn);
    for (const k of ['scorch', 'snare', 'exposed', 'mend', 'silence'] as StatusId[]) {
      const v = f.st[k];
      if (!v) continue;
      if (v > 1) f.st[k] = v - 1;
      else {
        delete f.st[k];
        c.ev({ k: 'status', side: sd, i, status: k, on: false });
      }
    }
    if (f.wardDur > 0 && --f.wardDur === 0) f.wardAmt = 0;
    if (f.dazeImm > 0) f.dazeImm--;
    f.guard = 0;
    f.since++;
    for (const k of ['cover', 'mark', 'joined', 'arrived'] as const) delete f[k];
    if (f.broken && --f.broken === 0) {
      f.poiseMax = Math.min(f.poiseMax + 1, 12);
      f.poise = f.poiseMax;
      c.ev({ k: 'mended', side: sd, i, poise: f.poise, max: f.poiseMax });
    }
    const shift = f.boss && f.perks.includes('b_scale') ? BOSS[f.boss.id].shift : undefined;
    if (shift && s.turn % 2 === 0) {
      f.aff = shift[(shift.indexOf(affOf(f)) + 1) % shift.length];
      c.ev({ k: 'shift', side: sd, i, aff: f.aff });
    }
    c.energy(sd, i, REGEN + sum(f, p => p.regen));
  }
  s.turn++;
  if (checkEnd(c)) return;
  for (const sd of [0, 1] as const) {
    const side = s.sides[sd],
      empty = side.active.flatMap((i, slot) => (side.fighters[i].fainted ? [slot] : [])),
      spare = side.fighters.filter((f, i) => !f.fainted && !side.active.includes(i)).length;
    s.need[sd] = empty.slice(0, spare);
  }
  if (s.need[0].length || s.need[1].length) s.phase = 'replace';
  else if (s.turn > s.rules.maxTurns) over(c, { winner: 'draw', reason: 'timeout' });
}
export function newBattle(a: SideSetup, b: SideSetup, rules: Rules, seed: number): BattleState {
  const s = clone(setUp(a, b, rules, seed)),
    c = new Ctx(s);
  for (const [sd, i] of field(s)) {
    s.sides[sd].fighters[i].fought = true;
    runPerks(c, sd, i, p => p.enter);
  }
  s.evSeq = 0;
  return s;
}
/** A side sends in a reserve after a faint. Replacement never costs an action. */
export function replaceFainted(prev: BattleState, side: SideId, idx: number): { state: BattleState; events: Ev[] } {
  const s = clone(prev),
    c = new Ctx(s),
    sd = s.sides[side],
    g = sd.fighters[idx],
    slot = s.need[side][0];
  if (s.phase !== 'replace' || slot === undefined || !g || g.fainted || sd.active.includes(idx)) return { state: s, events: [] };
  sd.active[slot] = idx;
  g.fought = true;
  s.need[side] = s.need[side].slice(1);
  c.ev({ k: 'send', side, slot, idx });
  enter(c, side, idx);
  if (!s.need[0].length && !s.need[1].length) s.phase = 'choose';
  renumber(c, prev.evSeq);
  return { state: s, events: c.events };
}
/** The reserve that stands best against the creatures on the other side. */
export const bestReplacement = (state: BattleState, side: SideId): number => {
  const sd = state.sides[side],
    foes = standing(state, other(side)).map(n => affOf(at(state, other(side), n)));
  let best = -1,
    score = -1e9;
  sd.fighters.forEach((g, i) => {
    if (g.fainted || sd.active.includes(i)) return;
    const mine = affOf(g),
      sc =
        foes.reduce(
          (n, a) =>
            n +
            (matchup(mine, a) === 'advantage' ? 30 : matchup(mine, a) === 'resisted' ? -30 : 0) +
            (matchup(a, mine) === 'advantage' ? -25 : matchup(a, mine) === 'resisted' ? 25 : 0),
          0,
        ) +
        (g.hp / g.max.hp) * 20;
    if (sc > score) {
      score = sc;
      best = i;
    }
  });
  return best;
};
