/** New forms, Bond, fusion and the familiar's return. */
import type { U, Battlefield } from './shared';
import {
  FORM_COUNT,
  FORM_TICKS,
  ARRIVE_TICKS,
  BOND,
  OD_TICKS,
  OVERDRIVE,
  REFORM_WAIT,
  formOf,
  formUnit,
  odUnit,
} from '../../content/forms';
import { addMods, clampMods } from '../../content/mods';
import { CELLS, distance } from '../hex';
import { ev, pr } from './field';
import { deal } from './harm';

export function applyForm(u: U, to: number) {
  const fd = formOf(u.hero!, to),
    old = u.max;
  u.form = to;
  u.fdef = formUnit(u.base, fd);
  if (u.od <= 0) u.d = u.fdef;
  u.m = clampMods(addMods(u.m0, fd.mods ?? {}));
  u.max = Math.max(1, Math.floor(u.hp0 * fd.hpMul));
  u.atk = Math.floor(u.atk0 * fd.atkMul);
  u.hp = Math.max(1, Math.min(u.max, Math.round((u.hp * u.max) / old)));
  u.armor = u.fdef.armor + u.m.armor;
  u.resist = u.fdef.resist + u.m.resist;
}
export function transform(bt: Battlefield, u: U) {
  const to = u.form + 1;
  applyForm(u, to);
  u.phase = 'transform';
  u.t = FORM_TICKS;
  u.tgt = -1;
  u.castTgt = -1;
  ev(bt, 'form', {
    actor: u.uid,
    cell: u.cell,
    amount: to,
    hp: u.hp,
    to: u.max,
    energy: u.energy,
    dur: FORM_TICKS,
    ability: formOf(u.hero!, to).id,
  });
}
export function canFuse(bt: Battlefield, u: U) {
  return !!u.hero && u.form === FORM_COUNT[u.hero] - 1 && !u.fused && u.bond >= BOND.full && u.pair >= 0 && pr(u) && pr(bt.units[u.pair]);
}
export function fuse(bt: Battlefield, u: U) {
  const f = bt.units[u.pair];
  f.merged = true;
  bt.occ[f.cell] = -1;
  if (f.dest >= 0) {
    bt.occ[f.dest] = -1;
    f.dest = -1;
  }
  f.phase = 'idle';
  f.t = 0;
  f.tgt = -1;
  f.castTgt = -1;
  f.brandT = 0;
  f.pend = -1;
  u.fused = true;
  u.od = bt.tick + OD_TICKS;
  u.d = odUnit(u.fdef, u.hero!);
  u.energy = 100;
  u.phase = 'transform';
  u.t = ARRIVE_TICKS;
  u.tgt = -1;
  u.castTgt = -1;
  u.dirty = true;
  ev(bt, 'merge', {
    actor: f.uid,
    target: u.uid,
    cell: f.cell,
    to: u.cell,
    hp: f.hp,
    energy: u.energy,
    dur: OD_TICKS,
    ability: OVERDRIVE[u.hero!].ability.id,
  });
}
export function endOd(bt: Battlefield, u: U) {
  u.od = 0;
  u.d = u.fdef;
  const f = u.pair >= 0 ? bt.units[u.pair] : null;
  if (f?.merged && f.pend === -1) f.pend = bt.tick;
}
/** the familiar steps out at the nearest free cell (distance, then cell id); a blocked return retries until REFORM_WAIT, then the familiar stays out for the round */
export function processReforms(bt: Battlefield) {
  for (const f of bt.units) {
    if (!f.alive || !f.merged || f.pair < 0 || f.pend === -2) continue;
    const h = bt.units[f.pair];
    if (f.pend === -1 && !h.alive) f.pend = bt.tick;
    if (f.pend < 0) continue;
    const cands: number[] = [];
    for (let c = 0; c < CELLS; c++) if (bt.occ[c] === -1 && distance(h.cell, c) <= 3) cands.push(c);
    cands.sort((a, b) => distance(h.cell, a) - distance(h.cell, b) || a - b);
    if (cands.length) {
      const c = cands[0];
      f.cell = c;
      bt.occ[c] = f.idx;
      f.merged = false;
      f.phase = 'idle';
      f.t = 0;
      f.pend = -1;
      ev(bt, 'reform', { actor: f.uid, target: h.uid, cell: c, hp: f.hp, energy: f.energy, ability: h.alive ? 'return' : 'eject' });
    } else if (bt.tick - f.pend >= REFORM_WAIT) {
      f.pend = -2;
      ev(bt, 'reform', { actor: f.uid, target: h.uid, cell: -1, hp: f.hp, ability: 'absent' });
    }
  }
}
export function detonate(bt: Battlefield, u: U) {
  const src = bt.units[u.brandSrc];
  u.brandT = 0;
  if (!pr(u) || u.hp <= 0 || !src) return;
  ev(bt, 'zone', { actor: src.uid, cell: u.cell, amount: 1, dur: 4, ability: 'ash_brand' });
  for (const o of [u, ...bt.units.filter(x => pr(x) && x.side === u.side && x !== u && distance(x.cell, u.cell) === 1)])
    deal(bt, src, o, u.brandRaw * (o === u ? 1 : 0.6), { ability: 'ash_brand' });
}
