/** The skill moves: the magnet and the perfect block, the fake shot, the wall pass, the flip out of a dash, the clash, and the one finisher of an awakening. */
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { attackDir, goalX } from './geometry';
import { trick } from './chain';
import { isUp, level, mouth, sendUp } from './levels';
import type { Match } from './sim';
import { gain, kindle, noteTouch } from './touch';
import { CORE_MAX, CORE_R, DT, FIELD, HELD, PLAYER_R, type CoreS, type PlayerS } from './types';
import { T, hyp, unit } from './units';

// ------------------------------------------------------------------ magnet and block
/** The magnet is on while its key is held; only a fresh press can meet a shot perfectly. */
export function magnetKey(p: PlayerS) {
  const on = !!(p.inp.held & HELD.MAGNET) && p.stagger <= 0 && p.abilT <= 0 && p.dashT <= 0 && p.slideT <= 0 && p.air !== 4;
  if (p.magArm > 0) p.magArm--;
  if (!on) {
    p.magT = 0;
    return;
  }
  if (p.magT === 0 && p.magCd <= 0) {
    p.magArm = T(TUNE.parryWindow);
    p.magCd = TUNE.parryCd;
  }
  p.magT++;
}
/** a rival's shot is about to arrive at this athlete */
function meets(match: Match, p: PlayerS): boolean {
  const c = match.core,
    last = match.touches[match.touches.length - 1],
    v = hyp(c.vx, c.vy),
    dx = p.x - c.x,
    dy = p.y - c.y,
    d = hyp(dx, dy);
  return (
    level(p, c) &&
    !!last &&
    last.team !== p.team &&
    last.kind === 1 &&
    v > TUNE.blockSpeed &&
    c.z <= TUNE.bodyHeight &&
    d < PLAYER_R + CORE_R + 16 + v * DT * 1.5 &&
    (dx * c.vx + dy * c.vy) / (v * (d || 1)) > 0.6
  );
}
export function magnet(match: Match) {
  const c = match.core;
  for (const p of match.players) {
    if (!p.active || p.magT <= 0) continue;
    if (meets(match, p)) {
      if (p.magArm > 0) parry(match, p);
      else trap(match, p);
      return;
    }
    const last = match.touches[match.touches.length - 1],
      d = hyp(c.x - p.x, c.y - p.y);
    if (d > TUNE.magnetR || d < PLAYER_R + CORE_R || c.z > TUNE.bodyHeight || !level(p, c)) continue;
    if (c.holder >= 0 && match.players[c.holder].team !== p.team) continue;
    if (last?.p === p.idx && last.kind === 1 && match.tick - last.tick < T(0.35)) continue;
    const [nx, ny] = unit(p.x - c.x, p.y - c.y),
      pull = TUNE.magnetPull * (1 - 0.5 * (d / TUNE.magnetR)) * DT;
    c.vx = c.vx * TUNE.magnetDrag + nx * pull;
    c.vy = c.vy * TUNE.magnetDrag + ny * pull;
    c.curve = 0;
  }
}
/** Pressed right as the shot arrives: it goes back to whoever sent it, faster. */
function parry(match: Match, p: PlayerS) {
  const c = match.core,
    from = match.players[match.touches[match.touches.length - 1].p],
    speed = clamp(hyp(c.vx, c.vy) * TUNE.parryGain + 150, 900, 1850),
    [nx, ny] = unit(from.x - c.x, from.y - c.y);
  // never back through your own goal line, wherever the shooter stands
  const [ax, ay] = nx * attackDir(p.team) > -0.2 ? [nx, ny] : [attackDir(p.team), 0];
  c.vx = ax * speed;
  c.vy = ay * speed;
  c.curve = 0;
  c.holder = -1;
  p.magArm = 0;
  p.magCd = 0;
  kindle(match, p, 0);
  noteTouch(match, p, 1, speed);
  gain(p, TUNE.resParry);
  match.emit({ t: 'parry', p: p.idx, on: from.idx, speed });
  trick(match, p, 'parry');
}
/** Held too early or too late: the shot dies at your feet. */
function trap(match: Match, p: PlayerS) {
  const c = match.core,
    speed = hyp(c.vx, c.vy);
  c.vx = p.vx;
  c.vy = p.vy;
  c.curve = 0;
  noteTouch(match, p, 0, speed);
  match.emit({ t: 'trap', p: p.idx });
}

// ------------------------------------------------------------------ fake
/** Pass while a strike is charging: the swing never comes, and the feet are free at once. */
export function fake(match: Match, p: PlayerS) {
  p.charging = false;
  p.charge = 0;
  p.heldT = 0;
  p.strikeCd = 0.12;
  p.fakeT = TUNE.fakeDur;
  match.emit({ t: 'fake', p: p.idx });
  if (match.players.some(q => q.active && q.team !== p.team && level(p, q) && hyp(q.x - p.x, q.y - p.y) < 260)) trick(match, p, 'fake');
}

// ------------------------------------------------------------------ wall pass
/** how much faster than it came an angled strike leaves the wall, or 0 when it hits too straight or too flat */
export const bankPace = (vn: number, speed: number) => {
  const k = speed > 0 ? Math.abs(vn) / speed : 0;
  return speed > 320 && k > 0.2 && k < 0.95 ? TUNE.bankGain : 0;
};
/** a strike still counts for one lively bounce */
export function canBank(match: Match): boolean {
  const last = match.touches[match.touches.length - 1];
  return !!last && last.kind === 1 && match.core.bank < 0 && match.tick - last.tick < T(TUNE.bankWindow);
}
export function bank(match: Match, vn: number, before: number) {
  const c = match.core,
    k = canBank(match) ? bankPace(vn, before) : 0;
  if (!k) return;
  const v = hyp(c.vx, c.vy) || 1,
    speed = Math.min(CORE_MAX, before * k);
  c.vx *= speed / v;
  c.vy *= speed / v;
  c.bank = match.touches[match.touches.length - 1].p;
  match.emit({ t: 'bank', p: c.bank, x: c.x, y: c.y });
}

// ------------------------------------------------------------------ clash
/** Two rivals strike in the same moment: the core goes straight up and belongs to nobody. */
export function clash(match: Match, p: PlayerS): boolean {
  const c = match.core,
    last = match.touches[match.touches.length - 1];
  if (last?.kind !== 1 || last.team === p.team || c.loose || match.tick - last.tick > TUNE.clashTicks) return false;
  if (match.tick - c.clashAt < T(TUNE.clashGap)) return false;
  const q = match.players[last.p],
    [nx, ny] = unit(q.x - p.x, q.y - p.y);
  c.vx *= 0.06;
  c.vy *= 0.06;
  c.curve = 0;
  c.z = Math.max(1, c.z);
  c.vz = TUNE.clashLift;
  c.juggle = 0;
  c.over = [];
  c.holder = -1;
  p.vx -= nx * TUNE.clashPush;
  p.vy -= ny * TUNE.clashPush;
  q.vx += nx * TUNE.clashPush;
  q.vy += ny * TUNE.clashPush;
  kindle(match, p, -1);
  noteTouch(match, p, 1, 0);
  c.loose = true;
  c.clashAt = match.tick;
  match.pending = null;
  match.emit({ t: 'clash', p: p.idx, on: q.idx, x: c.x, y: c.y });
  if (c.deck === 0) sendUp(match, 1);
  return true;
}

// ------------------------------------------------------------------ finisher
/** What the armed strike of an awakening adds once it has left the foot. */
export function finisher(match: Match, p: PlayerS, ax: number, ay: number) {
  const c = match.core;
  p.fin = 0;
  kindle(match, p, TUNE.finT);
  c.fin = true;
  if (p.hero === 'vex') {
    // the core slips out of the pitch and comes back further on, never beyond the goal line
    const edge = CORE_R + 34,
      far = Math.max(0, Math.min(TUNE.finBlink, ax > 0 ? (FIELD.w - edge - c.x) / ax : ax < 0 ? (edge - c.x) / ax : TUNE.finBlink));
    c.x += ax * far;
    c.y = clamp(c.y + ay * far, edge, FIELD.h - edge);
  }
  match.emit({ t: 'finisher', p: p.idx });
}
/** Ren's finisher turns every wall into a second shot at the open corner. */
export function homing(match: Match): boolean {
  const c = match.core,
    by = match.players[c.heatP];
  if (!c.fin || c.heat !== 'ren' || !by || c.homed >= 2) return false;
  const gx = goalX(by.team === 0 ? 1 : 0),
    keeper = match.players.filter(q => q.active && q.team !== by.team).sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx))[0],
    [top, bot] = mouth(isUp(c)),
    y = keeper && keeper.y > FIELD.h / 2 ? top + 44 : bot - 44,
    [nx, ny] = unit(gx - c.x, y - c.y),
    speed = Math.min(CORE_MAX, hyp(c.vx, c.vy) * 1.1 + 200);
  c.vx = nx * speed;
  c.vy = ny * speed;
  c.homed++;
  return true;
}
/** Astra's finisher drags rivals along with it. */
export function gravity(c: CoreS, q: PlayerS, d: number) {
  if (!c.fin || d < 1) return;
  const k = Math.min(TUNE.finPull * DT, Math.max(0, d - PLAYER_R - CORE_R)) / d;
  q.x += (c.x - q.x) * k;
  q.y += (c.y - q.y) * k;
}
