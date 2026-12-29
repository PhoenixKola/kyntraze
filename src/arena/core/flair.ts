/** What lets an athlete get past a rival: lifting the core, striking it in the air, bending a charged shot, winning it with a dash, and the element an awakening gives it. */
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { attackDir, goalX } from './geometry';
import type { Match } from './sim';
import { coreOf, special } from './special';
import { gravity } from './tricks';
import { douse, gain, kindle, noteTouch } from './touch';
import { CORE_R, DT, FIELD, GOAL_BOT, GOAL_TOP, PLAYER_R, STRIKE_KIND, type CoreS, type PlayerS } from './types';
import { T, aimOf, hyp, unit } from './units';

export const newCore = (x: number, y: number): CoreS => ({
  x,
  y,
  vx: 0,
  vy: 0,
  spin: 0,
  curve: 0,
  curveX: 0,
  curveY: 0,
  lastX: x,
  lastY: y,
  z: 0,
  vz: 0,
  juggle: 0,
  over: [],
  holder: -1,
  heat: '',
  heatT: 0,
  heatP: -1,
  phased: 0,
  bank: -1,
  loose: false,
  clashAt: -9999,
  fin: false,
  homed: 0,
});
/** a core this high passes over bodies */
export const overHead = (z: number) => z > TUNE.bodyHeight;
/** rivals reach a high core only from right below it; whoever lifted it, and their team, keep their full reach */
export const heightLoss = (match: Match, p: PlayerS) => {
  const last = match.touches[match.touches.length - 1];
  return match.core.z <= 0 || (last?.team === p.team && !match.core.loose) ? 0 : match.core.z * TUNE.heightLoss;
};

/** Lift the core off the ground, or lift it again while it falls. */
export function flick(match: Match, p: PlayerS): boolean {
  const c = match.core;
  if (p.flickCd > 0 || p.abilT > 0 || hyp(c.x - p.x, c.y - p.y) > PLAYER_R + CORE_R + TUNE.flickReach - heightLoss(match, p)) return false;
  if (c.z > TUNE.flickHigh || (c.z > 0 && c.vz > 0)) return false;
  const [dx, dy] = hyp(p.inp.mx, p.inp.my) > 0.1 ? unit(p.inp.mx, p.inp.my) : aimOf(p),
    pace = Math.max(TUNE.flickPace, hyp(p.vx, p.vy) + TUNE.flickExtra),
    last = match.touches[match.touches.length - 1],
    again = c.z > 0 && last?.p === p.idx;
  c.vx = dx * pace;
  c.vy = dy * pace;
  c.vz = TUNE.flickLift;
  c.z = Math.max(c.z, 1);
  c.curve = 0;
  c.juggle = again ? c.juggle + 1 : 1;
  c.over = [];
  p.flickCd = TUNE.flickCd;
  p.charging = false;
  noteTouch(match, p, 1, pace);
  kindle(match, p);
  match.emit({ t: 'flick', p: p.idx, n: c.juggle });
  return true;
}
/** Height of the core for one tick, and who it has just been lifted over. */
export function moveHeight(match: Match) {
  const c = match.core;
  if (c.z <= 0 && c.vz <= 0) return;
  c.vz -= TUNE.gravity * special(match).gravity * DT;
  c.z += c.vz * DT;
  if (c.z <= 0) {
    c.z = 0;
    c.vz = c.vz < -TUNE.bounceMin ? -c.vz * TUNE.bounceE : 0;
    if (c.vz === 0) {
      c.juggle = 0;
      c.over = [];
    }
    return;
  }
  const last = match.touches[match.touches.length - 1],
    by = last && match.players[last.p];
  if (!by || c.loose || !overHead(c.z)) return;
  for (const q of match.players)
    if (q.active && q.team !== by.team && !c.over.includes(q.idx) && hyp(q.x - c.x, q.y - c.y) < PLAYER_R + 10) {
      c.over.push(q.idx);
      gain(by, TUNE.resOver);
      match.emit({ t: 'over', p: by.idx, over: q.idx });
    }
}
/** A teammate takes a lob down to their own feet. */
export function receive(match: Match, p: PlayerS): boolean {
  const c = match.core,
    last = match.touches[match.touches.length - 1];
  if (last?.team !== p.team || last.p === p.idx || c.vz > 0 || c.loose) return false;
  const pace = hyp(c.vx - p.vx, c.vy - p.vy);
  c.z = 0;
  c.vz = 0;
  c.curve = 0;
  c.vx = p.vx + (c.vx - p.vx) * 0.15;
  c.vy = p.vy + (c.vy - p.vy) * 0.15;
  noteTouch(match, p, 0, pace);
  return true;
}
/** A charged strike or a volley hit while running sideways swings out and comes back to where it was aimed. */
export function bend(match: Match, p: PlayerS, ax: number, ay: number) {
  const c = match.core,
    side = p.inp.mx * -ay + p.inp.my * ax,
    v = hyp(c.vx, c.vy);
  if (Math.abs(side) < 0.5 || v < 700) return;
  const gx = goalX(p.team === 0 ? 1 : 0),
    d = clamp(ax * attackDir(p.team) > 0.2 ? (gx - c.x) / ax : 520, 160, 760),
    t = -Math.log(Math.max(0.15, 1 - (d * TUNE.coreFriction) / v)) / TUNE.coreFriction,
    a = TUNE.bend * side,
    turn = clamp((a * t) / 2 / v, -0.42, 0.42),
    cs = Math.cos(-turn),
    sn = Math.sin(-turn);
  [c.vx, c.vy] = [c.vx * cs - c.vy * sn, c.vx * sn + c.vy * cs];
  c.curve = Math.max(1, Math.round(t / DT));
  c.curveX = -ay * a;
  c.curveY = ax * a;
}
/** A dash into the athlete who carries the core knocks it loose. */
export function tackle(match: Match, a: PlayerS, b: PlayerS) {
  if (a.team === b.team) return;
  const [by, on] = a.dashT > 0 ? [a, b] : [b, a];
  coreOf(match, on);
  const c = match.core;
  if (by.dashT <= 0 || on.dashT > 0 || c.holder !== on.idx || c.z > 0) return;
  c.holder = -1;
  c.vx = by.dashDx * TUNE.tacklePower;
  c.vy = by.dashDy * TUNE.tacklePower;
  c.curve = 0;
  noteTouch(match, by, 1, TUNE.tacklePower);
  match.stagger(on, TUNE.tackleStagger, by.dashDx * 160, by.dashDy * 160);
  match.emit({ t: 'tackle', p: by.idx, on: on.idx });
}

// ------------------------------------------------------------------ awakening
/** The awakening itself: rivals close by are thrown back, a loose core comes to you, and you are ready to play at once. */
export function awakenBurst(match: Match, p: PlayerS) {
  const c = match.core;
  p.energy = TUNE.energyMax;
  p.abCd = [0, 0];
  p.sigCd *= 0.5;
  p.dashCd = 0;
  p.stagger = 0;
  for (const q of match.players) {
    const d = hyp(q.x - p.x, q.y - p.y);
    if (!q.active || q.team === p.team || d > TUNE.burstR) continue;
    const [nx, ny] = unit(q.x - p.x, q.y - p.y),
      k = 1 - 0.5 * (d / TUNE.burstR);
    match.stagger(q, TUNE.burstStagger, nx * TUNE.burstPush * k, ny * TUNE.burstPush * k);
  }
  const d = hyp(c.x - p.x, c.y - p.y);
  if (d > TUNE.burstR || d < PLAYER_R + CORE_R) return;
  const [nx, ny] = unit(p.x - c.x, p.y - c.y),
    v = Math.min(620, d * 3.2);
  c.vx = nx * v;
  c.vy = ny * v;
  c.curve = 0;
  noteTouch(match, p, 0, v);
}
/** Kai's fire knocks the first rival over and drops in front of them; Vex's rift slips through one. True when the core does not bounce. */
export function passes(match: Match, q: PlayerS): boolean {
  const c = match.core,
    by = match.players[c.heatP];
  if (c.heatT <= 0 || !by || by.team === q.team) return false;
  const v = hyp(c.vx, c.vy);
  if (c.fin && v > 260) {
    if (c.heat === 'kai') match.stagger(q, 0.4, (c.vx / v) * 420, (c.vy / v) * 420);
    if (c.heat === 'kai' || c.heat === 'vex') return true;
  }
  if (c.heat === 'kai' && c.phased === q.idx + 2) return true;
  if (c.heat === 'kai' && c.phased === 1 && v > TUNE.fireSpeed && q.staggerImm <= 0) {
    match.stagger(q, 0.32, (c.vx / v) * 300, (c.vy / v) * 300);
    c.vx *= TUNE.fireLoss;
    c.vy *= TUNE.fireLoss;
    c.phased = q.idx + 2;
    c.heatT = Math.min(c.heatT, T(0.35));
    return true;
  }
  if (c.heat === 'vex' && v > 260 && (c.phased === 1 || c.phased === q.idx + 2)) {
    c.phased = q.idx + 2;
    return true;
  }
  if (c.heat === 'ren') match.stagger(q, 0.15, 0, 0);
  return false;
}
/** What the element does while the core rolls. Rivals only; a strike or a guard field still stops every one of them. */
export function heatCore(match: Match) {
  const c = match.core;
  if (c.heatT <= 0) return;
  const by = match.players[c.heatP];
  if (--c.heatT === 0 || !by) return douse(c);
  const v = hyp(c.vx, c.vy);
  if (c.heat === 'sora' && v > 300 && c.holder < 0) {
    const [gx, gy] = guideTo(match, by);
    if (gx === 0 && gy === 0) return;
    const guide = TUNE.guideTurn * (c.fin ? 2.2 : 1),
      turn = clamp(Math.atan2(c.vx * gy - c.vy * gx, c.vx * gx + c.vy * gy), -guide, guide),
      cs = Math.cos(turn),
      sn = Math.sin(turn);
    [c.vx, c.vy] = [c.vx * cs - c.vy * sn, c.vx * sn + c.vy * cs];
  } else if (c.heat === 'astra' || c.heat === 'ren') {
    const r = c.heat === 'astra' ? (c.fin ? 240 : 160) : 90;
    for (const q of match.players) {
      if (!q.active || q.team === by.team) continue;
      const d = hyp(q.x - c.x, q.y - c.y);
      if (d > r) continue;
      if (c.heat === 'astra') gravity(c, q, d);
      q.zoneSlow = Math.min(q.zoneSlow, c.heat === 'astra' ? 0.62 : 0.72);
    }
  }
}
/** Sora's light looks for the open goal ahead of it, else for the teammate ahead of it */
function guideTo(match: Match, by: PlayerS): [number, number] {
  const c = match.core,
    dir = attackDir(by.team),
    v = hyp(c.vx, c.vy);
  if ((c.vx * dir) / v > 0.5) {
    const gx = goalX(by.team === 0 ? 1 : 0),
      keeper = match.players.filter(q => q.active && q.team !== by.team).sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx))[0],
      y = keeper && keeper.y > FIELD.h / 2 ? GOAL_TOP + 44 : GOAL_BOT - 44;
    return unit(gx - c.x, y - c.y);
  }
  let best: PlayerS | null = null,
    top = 0.6;
  for (const q of match.players) {
    if (!q.active || q === by || q.team !== by.team) continue;
    const [dx, dy] = unit(q.x - c.x, q.y - c.y),
      cos = (dx * c.vx + dy * c.vy) / v;
    if (cos > top) {
      top = cos;
      best = q;
    }
  }
  return best ? unit(best.x - c.x, best.y - c.y) : [0, 0];
}
export const coreDrag = (c: CoreS) => (c.heatT > 0 && c.heat === 'kai' ? 0.85 : 1);
export const wallBack = (c: CoreS) => (c.heatT > 0 && c.heat === 'ren' ? 1 : TUNE.wallE);
export const strikeKindOf = (z: number, kind: number) =>
  z <= TUNE.volleyHeight || kind === STRIKE_KIND.pass ? kind : kind === STRIKE_KIND.charged ? STRIKE_KIND.spike : STRIKE_KIND.volley;
