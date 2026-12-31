/** What a battle state means: who stands, what is allowed, and what a technique would do. Reads only; `battle.ts` changes the state. */
import { BOSS } from '../content/bosses';
import { comboOf, type ComboDef } from '../content/combos';
import { ITEM } from '../content/items';
import { JOINT, MOVE } from '../content/moves';
import { PERK, traitOf, type HitView, type PerkDef } from '../content/perks';
import { SPECIES_BY_ID } from '../content/species';
import type { BattleState, Command, Fighter, Mul, Rules, Side, SideId, SideSetup, Slot } from './battleTypes';
import { nextRng, seedState } from './rng';
import { affinityMul, duelBase, DUEL_LEVEL, hpAt, matchup, statAt } from './stats';
import type { Affinity, Creature, Effect, MoveAffinity, MoveDef, Rarity, Role, Stats, StatusId } from './types';

export const ENERGY_MAX = 100,
  ENERGY_START = 60,
  RES_MAX = 100;
const STAB = 1.1,
  CRIT_MUL = 1.5,
  EXPOSED_MUL = 1.25,
  BROKEN_MUL = 1.3,
  READY_MUL = 1.2,
  SNARE_MUL = 0.7,
  MOD_MIN = 0.2,
  MOD_MAX = 2.6,
  /** each foe's share when a technique strikes two */ SPREAD_MUL = 0.7,
  /** all damage: with two on a side every creature is struck twice as often, so each blow weighs less */ PACE = 0.78;
export const CRIT_CHANCE = 0.05;
export const HARMFUL: StatusId[] = ['scorch', 'snare', 'daze', 'exposed', 'silence'];
const POISE: Record<Role, number> = { assault: 4, swift: 4, control: 4, support: 4, bulwark: 6 };

export const other = (s: SideId): SideId => (s === 0 ? 1 : 0);
export const has = (f: Fighter, id: StatusId) => (f.st[id] ?? 0) > 0;
export const affOf = (f: Fighter): Affinity => f.aff ?? SPECIES_BY_ID[f.species].aff;
export const perksOf = (f: Fighter): PerkDef[] => f.perks.flatMap(p => PERK[p] ?? []);
const product = (f: Fighter, get: (p: PerkDef) => number | undefined) => perksOf(f).reduce((n, p) => n * (get(p) ?? 1), 1);
export const sum = (f: Fighter, get: (p: PerkDef) => number | undefined) => perksOf(f).reduce((n, p) => n + (get(p) ?? 0), 0);
export const perkMul = product;
export const costOf = (f: Fighter, mv: MoveDef) => (mv.cost ? Math.max(0, mv.cost + sum(f, p => p.cost)) : 0);

export function fighterFromCreature(c: Creature, opt: { duel?: boolean; bond?: 0 | 1 | 2 | 3 } = {}): Fighter {
  const sp = SPECIES_BY_ID[c.species],
    base = opt.duel ? duelBase(sp) : sp.base,
    level = opt.duel ? DUEL_LEVEL : c.level,
    bond = opt.bond ?? 0;
  const max: Stats = {
    hp: hpAt(base.hp, level),
    pow: statAt(base.pow, level),
    grd: statAt(base.grd, level),
    spi: statAt(base.spi, level),
    spd: statAt(base.spd, level),
  };
  const perks = [
    sp.family,
    ...(opt.duel ? [] : [traitOf(c).id]),
    ...(c.charm ? [c.charm] : []),
    ...['bond1', 'bond2', 'bond3'].slice(0, bond),
  ].filter((p, i, all) => PERK[p] && all.indexOf(p) === i);
  const poise = POISE[sp.role] + perks.reduce((n, p) => n + (PERK[p].poise ?? 0), 0);
  return {
    uid: c.uid,
    species: c.species,
    nick: c.nick || sp.name,
    level,
    max,
    hp: opt.duel ? max.hp : Math.min(max.hp, Math.max(0, c.hp)),
    energy: ENERGY_START + (bond >= 1 ? 15 : 0),
    moves: c.moves.slice(0, 4),
    st: {},
    wardAmt: 0,
    wardDur: 0,
    guard: 0,
    dazeImm: 0,
    charging: null,
    fainted: c.hp <= 0 && !opt.duel,
    poise,
    poiseMax: poise,
    broken: 0,
    perks,
    since: 0,
    ...(c.rare && !opt.duel ? { rare: true as const } : {}),
    ...(bond >= 3 ? { loyal: 1 as const } : {}),
  };
}
/** Turns a guardian or a legend into the boss it is: more health, a harder stance, its rules and its great attack. `alone` when no escort stands beside it. */
export function asBoss(f: Fighter, alone: boolean, id = f.species): Fighter {
  const b = BOSS[id];
  if (!b) return f;
  const hp = Math.round(f.max.hp * (alone ? b.hp : 1 + (b.hp - 1) * 0.5)),
    first = b.phases[0];
  return {
    ...f,
    max: { ...f.max, hp },
    hp,
    poise: b.poise,
    poiseMax: b.poise,
    moves: b.great ? [...f.moves, b.great.move] : f.moves,
    perks: [...f.perks, ...(first?.perks ?? [])],
    boss: { id: b.id, phase: 0, acts: first?.acts ?? 1 },
    ...(b.shift ? { aff: b.shift[0] } : {}),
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
  size: 1,
  timing: 'off',
  ...over,
});
/** Two stand on each side only when both sides can fill two places; a boss faces two on its own. */
export function setUp(a: SideSetup, b: SideSetup, rules: Rules, seed: number): BattleState {
  const up = (s: SideSetup) => s.fighters.flatMap((f, i) => (f.fainted ? [] : [i])),
    boss = [a, b].some(s => s.fighters.some(f => f.boss)),
    size = rules.size === 2 && (boss || (up(a).length > 1 && up(b).length > 1)) ? 2 : 1;
  const mk = (s: SideSetup): Side => ({
    ...s,
    active: up(s).length ? up(s).slice(0, size) : [0],
    itemsUsed: 0,
    fleeTries: 0,
    delayed: [],
    switched: false,
    res: 0,
  });
  return {
    v: 2,
    turn: 1,
    rng: seedState(seed),
    evSeq: 0,
    sides: [mk(a), mk(b)],
    phase: 'choose',
    need: [[], []],
    result: null,
    rules: { ...rules, size },
  };
}
export const at = (s: BattleState, side: SideId, slot = 0): Fighter => {
  const sd = s.sides[side];
  return sd.fighters[sd.active[slot] ?? sd.active[0]];
};
/** the first creature of a side that still stands, or the one in its first place */
export const activeOf = (s: BattleState, side: SideId): Fighter => {
  const sd = s.sides[side],
    i = sd.active.find(n => !sd.fighters[n].fainted) ?? sd.active[0];
  return sd.fighters[i];
};
/** places on a side whose creature still stands */
export const standing = (s: BattleState, side: SideId): Slot[] =>
  s.sides[side].active.flatMap((i, slot) => (s.sides[side].fighters[i].fainted ? [] : [slot as Slot]));
export const slotOf = (s: BattleState, side: SideId, i: number) => s.sides[side].active.indexOf(i);
/** index of the partner that stands beside fighter `i`, or -1 */
export const partnerOf = (s: BattleState, side: SideId, i: number): number =>
  s.sides[side].active.find(n => n !== i && !s.sides[side].fighters[n].fainted) ?? -1;
export const alive = (side: Side) => side.fighters.filter(f => !f.fainted).length;
export const effSpeed = (f: Fighter) => f.max.spd * (has(f, 'snare') ? SNARE_MUL : 1) * product(f, p => p.speed);

export const isSelfOnly = (m: MoveDef) =>
  m.cat === 'status' && !m.effects.some(e => (e.k === 'inflict' && e.to === 'foe') || (e.k === 'energy' && e.to === 'foe'));
/** a caring technique can also be given to the partner */
export const canShare = (m: MoveDef) => isSelfOnly(m) && !m.effects.some(e => e.k === 'guard' && m.effects.length === 1);
/** the place a technique really strikes: the chosen one, or the other when nobody stands there */
export const aimed = (s: BattleState, side: SideId, want: Slot | undefined): Slot => {
  const up = standing(s, other(side));
  return want !== undefined && up.includes(want) ? want : (up[0] ?? 0);
};

export interface HitOpts {
  roll: number;
  crit: boolean;
  power?: number;
  extra?: number;
  atkStat?: number;
  same?: boolean;
  spread?: boolean;
  paired?: boolean;
  covered?: Fighter;
  /** a boss's own guard is ignored */ pierce?: boolean;
  aff?: MoveAffinity;
}
/** Damage of one hit; `roll` is the variance (0.95..1.05), so a forecast and the real hit share one formula. */
export function hitDamage(att: Fighter, def: Fighter, mv: MoveDef, o: HitOpts): { dmg: number; mul: Mul } {
  const el = o.aff ?? mv.aff,
    A = o.atkStat ?? (mv.cat === 'phys' ? att.max.pow : att.max.spi),
    D = mv.cat === 'phys' ? def.max.grd : def.max.spi,
    mul = matchup(el, affOf(def)),
    stab = (o.same ?? (el !== 'neutral' && el === SPECIES_BY_ID[att.species].aff)) ? STAB : 1,
    view: HitView = { me: att, foe: def, mv, mul, paired: !!o.paired, covered: !!o.covered };
  let mods =
    (o.extra ?? 1) *
    (has(def, 'exposed') ? EXPOSED_MUL : 1) *
    (def.broken ? BROKEN_MUL : 1) *
    (att.ready ? READY_MUL : 1) *
    (o.crit ? CRIT_MUL : 1) *
    (o.spread ? SPREAD_MUL : 1) *
    (def.guard > 0 && !o.pierce ? 1 - def.guard : 1) *
    product(att, p => p.dealt?.(view)) *
    product(def, p => p.taken?.(view)) *
    (o.covered ? product(o.covered, p => p.shelter) : 1);
  mods = Math.min(MOD_MAX, Math.max(MOD_MIN, mods));
  return {
    dmg: Math.max(1, Math.floor((o.power ?? mv.power) * (0.7 + A / (A + D)) * affinityMul(el, affOf(def)) * stab * mods * PACE * o.roll)),
    mul,
  };
}
export const finisher = (mv: MoveDef, foe: Fighter) => {
  const fin = mv.effects.find((e): e is Extract<Effect, { k: 'finisher' }> => e.k === 'finisher');
  return fin && foe.hp / foe.max.hp < fin.below / 100 ? 1.3 : 1;
};
/** stance damage of a technique: none when resisted, double when it is super effective */
export const poiseHit = (att: Fighter, def: Fighter, mv: MoveDef, mul: Mul) =>
  mv.power <= 0
    ? 0
    : (mul === 'resisted' ? 0 : mul === 'advantage' ? 2 : 1) * (def.charging ? 2 : 1) + (mul === 'resisted' ? 0 : sum(att, p => p.breaks));

export interface Forecast {
  move: MoveDef;
  min: number;
  max: number;
  acc: number;
  cost: number;
  prio: number;
  hits: number;
  mul: Mul;
  affordable: boolean;
  blocked: boolean;
  /** stance damage */ poise: number;
  /** it would break the stance */ breaks: boolean;
  /** the elements would meet when the partner struck first */ combo?: ComboDef;
}
/** What a technique would do to one foe: damage range without a critical hit, ward or timing. `after` is the element a partner strikes the same foe with first. */
export function forecast(s: BattleState, side: SideId, slot: number, from: number = 0, to?: Slot, after?: MoveAffinity): Forecast | null {
  const sd = s.sides[side],
    me = at(s, side, from),
    foeSide = other(side),
    foe = at(s, foeSide, aimed(s, side, to)),
    mv = MOVE[me.moves[slot]];
  if (!mv) return null;
  const fi = s.sides[foeSide].fighters.indexOf(foe),
    guardian = s.sides[foeSide].fighters[partnerOf(s, foeSide, fi)],
    combo = after !== undefined && mv.power > 0 ? comboOf(after, mv.aff) : undefined,
    opts = {
      crit: false,
      extra: finisher(mv, foe) * (1 + (combo?.mul ?? 0)),
      spread: !!mv.spread && standing(s, foeSide).length > 1,
      paired: partnerOf(s, side, sd.fighters.indexOf(me)) >= 0,
      covered: guardian,
    };
  const hits = mv.hits ?? 1;
  let min = 0,
    max = 0;
  const mul = matchup(mv.aff, affOf(foe));
  if (mv.cat !== 'status') {
    min = hitDamage(me, foe, mv, { ...opts, roll: 0.95 }).dmg * hits;
    max = hitDamage(me, foe, mv, { ...opts, roll: 1.05 }).dmg * hits;
  }
  const poise = poiseHit(me, foe, mv, mul) + (poiseHit(me, foe, mv, mul) ? (combo?.poise ?? 0) : 0);
  return {
    move: mv,
    min,
    max,
    acc: mv.acc,
    cost: costOf(me, mv),
    prio: mv.prio,
    hits,
    mul: mv.aff === 'neutral' ? 'even' : mul,
    affordable: me.energy >= costOf(me, mv) || me.charging === mv.id,
    blocked: !!mv.signature && has(me, 'silence'),
    poise,
    breaks: !foe.broken && poise >= foe.poise && poise > 0,
    combo,
  };
}
/** The joint attack: the pair, its combined strength and the better of their two elements against this foe. */
export function jointOf(s: BattleState, side: SideId, from: number, to?: Slot) {
  const me = at(s, side, from),
    i = s.sides[side].fighters.indexOf(me),
    pi = partnerOf(s, side, i),
    mate = pi >= 0 ? s.sides[side].fighters[pi] : null,
    foe = at(s, other(side), aimed(s, side, to)),
    best = (f: Fighter) => Math.max(f.max.pow, f.max.spi),
    atkStat = mate ? (best(me) + best(mate)) / 2 : best(me),
    els = [affOf(me), ...(mate ? [affOf(mate)] : [])],
    aff = els.reduce((a, b) => (affinityMul(b, affOf(foe)) > affinityMul(a, affOf(foe)) ? b : a)),
    combo = mate ? comboOf(els[0], els[1]) : comboOf(els[0], els[0]),
    power = mate ? JOINT.power : 84;
  const opts = { crit: false, power, atkStat, aff, same: true, pierce: true, paired: !!mate };
  return {
    me,
    mate,
    i,
    pi,
    foe,
    aff,
    combo,
    opts,
    /** part that also reaches the other foe */ other: 0.55,
    min: hitDamage(me, foe, JOINT, { ...opts, roll: 0.95 }).dmg,
    max: hitDamage(me, foe, JOINT, { ...opts, roll: 1.05 }).dmg,
    mul: matchup(aff, affOf(foe)),
  };
}
export function canUse(f: Fighter, slot: number): { ok: boolean; why?: string } {
  const id = f.moves[slot];
  const mv = id ? MOVE[id] : null;
  if (!mv) return { ok: false, why: 'No technique in that slot.' };
  if (f.charging) return f.charging === id ? { ok: true } : { ok: false, why: 'Charging a technique.' };
  if (mv.signature && has(f, 'silence')) return { ok: false, why: 'Silenced: signature techniques are blocked.' };
  if (f.energy < costOf(f, mv)) return { ok: false, why: `Needs ${costOf(f, mv)} energy (has ${f.energy}).` };
  return { ok: true };
}
export function bindChance(foe: Fighter, rarity: Rarity, seal: string, sealAff?: string): number {
  const it = ITEM[seal];
  if (it?.kind !== 'seal') return 0;
  const missing = 1 - foe.hp / foe.max.hp;
  const bad = HARMFUL.filter(s => has(foe, s)).length;
  const status = Math.min(0.1, bad * 0.05) + (foe.broken ? 0.12 : 0);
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
/** Everything the creature in place `from` may do. `mate` is what its partner already chose this turn. */
export function legalCommands(state: BattleState, side: SideId, from = 0, mate?: Command): Command[] {
  if (state.phase !== 'choose') return [];
  const s = state.sides[side],
    f = at(state, side, from),
    me = s.active[from],
    out: Command[] = [];
  if (f.fainted || f.stunned) return [{ t: 'wait' }];
  if (mate?.t === 'joint') return [{ t: 'assist' }];
  if (f.charging) {
    const slot = f.moves.indexOf(f.charging);
    return slot >= 0 ? [{ t: 'move', slot, ...(f.aim !== undefined ? { at: f.aim } : {}) }] : [{ t: 'brace' }];
  }
  const foes = standing(state, other(side)),
    pi = partnerOf(state, side, me),
    partner = pi >= 0 ? s.fighters[pi] : null;
  f.moves.forEach((id, slot) => {
    if (!canUse(f, slot).ok || MOVE[id].great) return;
    const mv = MOVE[id];
    if (isSelfOnly(mv)) {
      out.push({ t: 'move', slot });
      if (partner && canShare(mv)) out.push({ t: 'move', slot, ally: true });
    } else if (mv.spread || foes.length < 2) out.push({ t: 'move', slot });
    else for (const n of foes) out.push({ t: 'move', slot, at: n });
  });
  if (s.res >= RES_MAX && (!partner || (!partner.stunned && !partner.charging && (!mate || mate.t === 'assist'))))
    for (const n of foes) out.push({ t: 'joint', ...(foes.length > 1 ? { at: n } : {}) });
  out.push({ t: 'brace' });
  if (partner) out.push({ t: 'cover' });
  s.fighters.forEach((g, i) => {
    if (!s.active.includes(i) && !g.fainted && !(mate?.t === 'switch' && mate.to === i)) out.push({ t: 'switch', to: i });
  });
  if (s.kind === 'player' || s.kind === 'trainer') {
    if (s.itemsUsed + (mate?.t === 'item' ? 1 : 0) < state.rules.itemLimit)
      for (const [item, n] of Object.entries(s.items)) {
        if (n - (mate?.t === 'item' && mate.item === item ? 1 : 0) <= 0) continue;
        const def = ITEM[item];
        if (!def) continue;
        s.fighters.forEach((g, i) => {
          const ok =
            def.kind === 'heal'
              ? !g.fainted && g.hp < g.max.hp
              : def.kind === 'revive'
                ? g.fainted
                : def.kind === 'energy'
                  ? !g.fainted && s.active.includes(i) && g.energy < ENERGY_MAX
                  : def.kind === 'cleanse'
                    ? !g.fainted && HARMFUL.some(k => g.st[k])
                    : false;
          if (ok) out.push({ t: 'item', item, target: i });
        });
      }
  }
  if (side === 0 && state.rules.wild) {
    if (state.rules.canBind && !state.rules.storageFull && mate?.t !== 'bind')
      for (const [item, n] of Object.entries(s.items))
        if (n > 0 && ITEM[item]?.kind === 'seal')
          for (const k of foes) out.push({ t: 'bind', seal: item, ...(foes.length > 1 ? { at: k } : {}) });
    if (state.rules.canFlee) out.push({ t: 'flee' });
  }
  return out;
}
const same = (a: Command, b: Command): boolean => {
  if (a.t !== b.t) return false;
  switch (b.t) {
    case 'move':
      return (a as typeof b).slot === b.slot && !!(a as typeof b).ally === !!b.ally;
    case 'switch':
      return (a as typeof b).to === b.to;
    case 'item':
      return (a as typeof b).item === b.item && (a as typeof b).target === b.target;
    case 'bind':
      return (a as typeof b).seal === b.seal;
    default:
      return true;
  }
};
/** A whole side's orders at once: one allowed command for each place, or a joint attack that uses both. */
export function isAllowed(s: BattleState, side: SideId, orders: readonly Command[]): boolean {
  const n = s.sides[side].active.length,
    lead = orders.findIndex(c => c.t === 'joint');
  if (orders.length !== n) return false;
  if (lead >= 0) return isLegal(s, side, orders[lead], lead) && orders.every((c, k) => k === lead || c.t === 'assist' || c.t === 'wait');
  return orders.every((c, slot) => isLegal(s, side, c, slot, slot ? orders[0] : undefined));
}
/** What a side does when nobody answers in time: the first technique it can use. */
export function chooseIdle(s: BattleState, side: SideId): Command[] {
  const out: Command[] = [];
  s.sides[side].active.forEach((_, slot) => {
    const legal = legalCommands(s, side, slot, out[0]);
    out.push(legal.find(c => c.t === 'move') ?? legal.find(c => c.t === 'brace') ?? legal[0]);
  });
  return out;
}
/** Creatures that may take over an empty place. */
export const replacements = (s: BattleState, side: SideId): number[] =>
  s.sides[side].fighters.flatMap((f, i) => (f.fainted || s.sides[side].active.includes(i) ? [] : [i]));
/** A foe place that is empty or missing never makes a command illegal: it lands on whoever stands. */
export const isLegal = (s: BattleState, side: SideId, c: Command, from = 0, mate?: Command): boolean =>
  legalCommands(s, side, from, mate).some(x => same(x, c));
export const rollRng = (s: BattleState): number => {
  const [v, n] = nextRng(s.rng);
  s.rng = n;
  return v;
};
export { CRIT_MUL };
