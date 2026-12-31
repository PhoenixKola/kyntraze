/** Damage, shields, healing, energy, status and what they feed. */
import { type U, SHIELD_LIFE, SURGE_FROM, SURGE_PER_100, MARK_CAP, MARK_TICKS, type Battlefield } from './shared';
import { BOND, OD_ATK, RES } from '../../content/forms';
import type { Status } from '../../content/units';
import { distance } from '../hex';
import { pr, ev, credit, adjAllies } from './field';

/** Resonance (heroes) and Bond (matched pair) only ever grow from real combat events routed through here, and only while both partners are on the board */
export function gainRes(u: U, n: number) {
  if (!u.hero || !pr(u) || u.res >= 100 || n <= 0) return;
  u.res = Math.min(100, u.res + n);
  u.dirty = true;
}
export function gainBond(bt: Battlefield, u: U, n: number) {
  const h = u.hero ? u : u.pair >= 0 ? bt.units[u.pair] : null,
    f = h && h.pair >= 0 ? bt.units[h.pair] : null;
  if (!h || !f || h.fused || h.bond >= BOND.full || !pr(h) || !pr(f) || (u !== h && u !== f)) return;
  h.bond = Math.min(BOND.full, h.bond + n);
  h.dirty = true;
}
export function shield(bt: Battlefield, src: U, dst: U, amount: number, sup = false) {
  const a = Math.floor(amount * (sup ? 1 + src.m.support / 100 : 1)),
    n = Math.max(0, Math.min(a, Math.floor(dst.max / 2) - dst.shield));
  if (n <= 0) return;
  dst.shield += n;
  dst.shieldT = SHIELD_LIFE;
  ev(bt, 'shield', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp });
}
export function heal(bt: Battlefield, src: U, dst: U, amount: number, sup = false) {
  const a = Math.floor(amount * (sup ? 1 + src.m.support / 100 : 1)),
    n = Math.max(0, Math.min(a, dst.max - dst.hp));
  if (n <= 0) return;
  dst.hp += n;
  bt.tally[credit(bt, src)].healed += n;
  ev(bt, 'heal', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp, energy: dst.energy });
}
export function giveEnergy(bt: Battlefield, src: U, dst: U, n: number) {
  const g = Math.min(100 - dst.energy, n);
  if (g <= 0) return;
  dst.energy += g;
  ev(bt, 'energy', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: g, energy: dst.energy });
}
export function deal(bt: Battlefield, src: U, dst: U, raw: number, a: { ability?: string; pierce?: number; basic?: boolean }): number {
  const pierce = Math.min(0.9, (a.pierce ?? 0) + src.m.pierce / 100),
    adj = adjAllies(bt, dst);
  let def =
    (src.d.type === 'phys' ? dst.armor : dst.resist) +
    Math.min(
      30,
      adj.reduce((s, o) => s + o.m.auraArmor, 0),
    );
  if (dst.expose > 0) def *= 1 - dst.exposePct / 100;
  def *= 1 - pierce;
  let r =
    raw *
    (1 +
      Math.min(
        20,
        adjAllies(bt, src).reduce((s, o) => s + o.m.auraAtk, 0),
      ) /
        100) *
    (src.od > 0 ? OD_ATK : 1);
  if (distance(src.cell, dst.cell) >= 3) r *= 1 + src.m.farPct / 100;
  if (dst.hp < dst.max / 2) r *= 1 + src.m.lowPct / 100;
  if (bt.markPct[src.side] > 0 && dst.mark[src.side] > 0) r *= 1 + bt.markPct[src.side] / 100;
  if (bt.tick > SURGE_FROM) r *= 1 + ((bt.tick - SURGE_FROM) / 100) * SURGE_PER_100;
  let total = Math.max(1, Math.floor((r * 100) / (100 + def)));
  if (dst.m.adjDR > 0 && adj.length) total = Math.max(1, Math.floor((total * (100 - dst.m.adjDR)) / 100));
  const soak = Math.min(dst.shield, total);
  dst.shield -= soak;
  dst.hp -= total - soak;
  bt.lastHit.set(dst.uid, credit(bt, src));
  bt.tally[credit(bt, src)].dealt += total;
  bt.tally[dst.uid].taken += total;
  if (a.basic) src.energy = Math.min(100, src.energy + 10 + src.m.energyHit);
  dst.energy = Math.min(100, dst.energy + 5);
  if (a.basic) {
    gainRes(src, RES.hit);
    gainBond(bt, src, src.hero ? BOND.heroHit : BOND.famHit);
  }
  if (dst.hero) gainRes(dst, Math.min(RES.takenCap, (total / dst.max) * 100 * RES.taken));
  ev(bt, 'hit', {
    actor: src.uid,
    target: dst.uid,
    cell: dst.cell,
    amount: total,
    absorbed: soak,
    hp: Math.max(0, dst.hp),
    energy: dst.energy,
    ability: a.ability ?? '',
  });
  if (src.m.lifesteal > 0 && src.alive) heal(bt, src, src, (total * src.m.lifesteal) / 100);
  if (
    src.real &&
    src.m.markPct > 0 &&
    dst.mark[src.side] === 0 &&
    bt.units.filter(o => o.alive && o.mark[src.side] > 0).length < MARK_CAP
  ) {
    dst.mark[src.side] = MARK_TICKS;
    ev(bt, 'status', { actor: src.uid, target: dst.uid, cell: dst.cell, ability: 'mark', dur: MARK_TICKS });
  }
  if (dst.m.lastStand > 0 && !dst.lastUsed && dst.hp > 0 && dst.hp < dst.max * 0.35) {
    dst.lastUsed = true;
    shield(bt, dst, dst, (dst.max * dst.m.lastStand) / 100);
  }
  return total;
}
export function interrupt(bt: Battlefield, u: U) {
  if (u.phase === 'windup') {
    u.phase = 'idle';
    u.t = 0;
    ev(bt, 'interrupt', { actor: u.uid, cell: u.cell });
  }
}
export function applyStatus(bt: Battlefield, src: U, dst: U, s: Status) {
  if (s.kind === 'stun') {
    if (dst.stun > 0) dst.stun = Math.max(dst.stun, s.ticks);
    else if (dst.immStun > 0) return;
    else dst.stun = s.ticks;
    interrupt(bt, dst);
    ev(bt, 'stun', { actor: src.uid, target: dst.uid, cell: dst.cell, dur: s.ticks });
    return;
  }
  if (s.kind === 'root') {
    if (dst.root > 0) dst.root = Math.max(dst.root, s.ticks);
    else if (dst.immRoot > 0) return;
    else dst.root = s.ticks;
  } else if (s.kind === 'slow') {
    dst.slow = Math.max(dst.slow, s.ticks);
    dst.slowPct = Math.max(dst.slowPct, s.pct ?? 0);
  } else {
    dst.expose = Math.max(dst.expose, s.ticks);
    dst.exposePct = Math.max(dst.exposePct, s.pct ?? 0);
  }
  ev(bt, 'status', { actor: src.uid, target: dst.uid, cell: dst.cell, ability: s.kind, dur: s.ticks, amount: s.pct ?? 0 });
}
