/** Who stands where, and the log of what happened. */
import { type BattleSpec, type BEvent, type U, type EvKind, minTicks, type Battlefield } from './shared';
import { OD_RECOVER } from '../../content/forms';
import { RANK_ABILITY, RANK_STAT, type SummonDef, type UnitDef } from '../../content/units';
import { clampMods } from '../../content/mods';
import { distance, neighbors } from '../hex';

export function mk(bt: Battlefield, s: BattleSpec, d: UnitDef, owner: U | null): U {
  const m = clampMods(s.mods ?? {}),
    k = RANK_STAT[s.rank];
  let hp = Math.floor(d.hp * k * (1 + m.hpPct / 100)),
    atk = Math.floor(d.atk * k * (1 + m.atkPct / 100));
  if (owner) {
    const sd = d as SummonDef;
    hp = Math.max(1, Math.floor((owner.max * sd.hpPct) / 100));
    atk = Math.max(1, Math.floor((owner.atk * sd.atkPct) / 100));
  }
  const u: U = {
    idx: bt.units.length,
    uid: s.uid,
    d,
    rank: s.rank,
    side: s.side,
    cell: s.cell,
    dest: -1,
    max: hp,
    hp,
    atk,
    armor: d.armor + m.armor,
    resist: d.resist + m.resist,
    m,
    shield: 0,
    shieldT: 0,
    energy: Math.min(100, d.energy + m.energyStart),
    alive: true,
    phase: 'idle',
    t: 0,
    tgt: -1,
    castTgt: -1,
    ps: RANK_ABILITY[s.rank] * (1 + m.apPct / 100),
    stun: 0,
    immStun: 0,
    root: 0,
    immRoot: 0,
    slow: 0,
    slowPct: 0,
    expose: 0,
    exposePct: 0,
    mark: [0, 0],
    real: !owner,
    owner: owner ? owner.idx : -1,
    ttl: 0,
    orphan: false,
    lastUsed: false,
    base: d,
    fdef: d,
    hero: !owner && bt.forms ? (d.hero ?? null) : null,
    form: 0,
    res: 0,
    hp0: hp,
    atk0: atk,
    m0: m,
    pair: -1,
    bond: 0,
    merged: false,
    fused: false,
    od: 0,
    pend: -1,
    dirty: false,
    brandT: 0,
    brandSrc: -1,
    brandRaw: 0,
  };
  bt.units.push(u);
  bt.tally[s.uid] = { dealt: 0, taken: 0, healed: 0, kills: 0, casts: 0 };
  return u;
}
export function ev(bt: Battlefield, kind: EvKind, p: Partial<BEvent>) {
  bt.events.push({
    seq: bt.events.length,
    tick: bt.tick,
    kind,
    actor: -1,
    target: -1,
    from: -1,
    to: -1,
    cell: -1,
    amount: 0,
    absorbed: 0,
    hp: 0,
    energy: 0,
    ability: '',
    dur: 0,
    ...p,
  });
}
/** on the board and targetable: a familiar riding inside its hero is alive but absent */
export function pr(o: U) {
  return o.alive && !o.merged;
}
export function enemies(bt: Battlefield, u: U) {
  return bt.units.filter(o => pr(o) && o.side !== u.side);
}
export function allies(bt: Battlefield, u: U) {
  return bt.units.filter(o => pr(o) && o.side === u.side);
}
export function credit(bt: Battlefield, u: U) {
  return u.real ? u.uid : bt.units[u.owner].uid;
}
export function adjAllies(bt: Battlefield, u: U) {
  return neighbors(u.cell)
    .map(c => bt.occ[c])
    .filter(i => i >= 0 && pr(bt.units[i]) && bt.units[i].side === u.side && i !== u.idx)
    .map(i => bt.units[i]);
}
export function nearest(bt: Battlefield, u: U, list: U[], from = u.cell): U | null {
  let best = 99,
    c: U[] = [];
  for (const o of list) {
    const d = distance(from, o.cell);
    if (d < best) {
      best = d;
      c = [o];
    } else if (d === best) c.push(o);
  }
  return c.length ? (c.length === 1 ? c[0] : c[bt.rng.int(c.length)]) : null;
}
export function slowMul(u: U) {
  return u.slow > 0 ? 1 + u.slowPct / 100 : 1;
}
export function recoverFor(u: U, base: number) {
  return minTicks(base * (1 - u.m.recoverPct / 100 - (u.od > 0 ? OD_RECOVER : 0)) * slowMul(u));
}
export function stepFor(u: U) {
  return minTicks(u.d.move * (100 / (100 + u.m.speedPct)) * slowMul(u));
}
export function freeAround(bt: Battlefield, cell: number) {
  return neighbors(cell).filter(c => bt.occ[c] === -1);
}
/** where a unit is or is about to be (a step reserves its destination) */
export function spot(o: U) {
  return o.dest >= 0 ? o.dest : o.cell;
}
