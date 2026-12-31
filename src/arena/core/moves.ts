/** How an athlete moves beyond running: the dash and the wall kick, supersonic speed and the knockout, the slide and the steal, flight and the dive. */
import { clamp } from '../../core/Math';
import { TUNE, formMods } from '../content/kits';
import { trick } from './chain';
import { hit } from './contact';
import { PADS } from './geometry';
import { isDown, isUp, level } from './levels';
import type { Match } from './sim';
import { coreOf } from './special';
import { gain, noteTouch } from './touch';
import { CORE_R, DT, HELD, PAD, PLAYER_R, STRIKE_KIND, type PlayerS } from './types';
import { T, aimOf, hyp, unit } from './units';

/** where the feet want to go: the stick, else the aim */
const heading = (p: PlayerS): [number, number] => (hyp(p.inp.mx, p.inp.my) > 0.1 ? unit(p.inp.mx, p.inp.my) : aimOf(p));

// ------------------------------------------------------------------ dash and wall kick
/** Tap: a dash. Right after a wall it is a wall kick, in the last moment of a slide a slide cancel; both are supersonic at once. */
export function startDash(match: Match, p: PlayerS): boolean {
  if (p.abilT > 0 || p.dashT > 0 || p.air === 4) return false;
  const kick = p.wallT > 0,
    cancel = p.slideT > 0 && p.slideT <= T(TUNE.cancelWindow),
    cost = kick ? TUNE.kickCost : TUNE.dashCost;
  if ((!kick && p.dashCd > 0) || p.energy < cost) return false;
  let [dx, dy] = heading(p);
  if (kick && dx * p.wallX + dy * p.wallY < 0.35) {
    // still pushing at the wall: the kick turns the run away from it
    const into = dx * p.wallX + dy * p.wallY;
    [dx, dy] = unit(dx - 2 * into * p.wallX + p.wallX * 0.6, dy - 2 * into * p.wallY + p.wallY * 0.6, p.wallX, p.wallY);
  }
  const M = formMods(p.hero, p.formT > 0 ? p.form : 0);
  p.dashV = Math.max(TUNE.dashSpeed * M.speed, Math.min(hyp(p.vx, p.vy) + 80, TUNE.sonicSpeed * 1.2));
  p.dashT = T(TUNE.dashDur);
  p.dashDx = dx;
  p.dashDy = dy;
  p.dashCarry = match.core.holder === p.idx;
  p.energy -= cost;
  p.stats.boostUsed += cost;
  p.dashCd = TUNE.dashCd;
  p.regenDelay = TUNE.regenDelay;
  p.slideT = 0;
  p.wallT = 0;
  p.flyPaid = true;
  match.emit({ t: 'dash', p: p.idx });
  if (kick || cancel) {
    goSonic(match, p);
    trick(match, p, kick ? 'wallkick' : 'cancel');
  }
  return true;
}

// ------------------------------------------------------------------ supersonic
export function goSonic(match: Match, p: PlayerS) {
  if (p.sonic <= 0) match.emit({ t: 'sonic', p: p.idx });
  p.sonic = T(TUNE.sonicGrace);
  p.rush = TUNE.sonicAfter;
}
export function endSonic(p: PlayerS) {
  if (p.sonic > 0) p.fadeT = T(0.3);
  p.sonic = 0;
  p.rush = 0;
}
/** A second of boosting flat out breaks the barrier; braking, a hard turn or a wall ends it. */
export function sonicTick(match: Match, p: PlayerS, speedMod: number) {
  const v = hyp(p.vx, p.vy);
  if (p.fadeT > 0) p.fadeT--;
  if (p.stagger > 0) return endSonic(p);
  if (p.sonic > 0) {
    if (p.boosting && v > TUNE.sonicKeep * speedMod) p.sonic = T(TUNE.sonicGrace);
    else if (p.dashT <= 0 && --p.sonic <= 0) endSonic(p);
    return;
  }
  if (p.boosting && v > TUNE.boostSpeed * speedMod * p.zoneSlow * 0.9 && p.zoneSlow >= 1) {
    p.rush += DT;
    if (p.rush >= TUNE.sonicAfter) goSonic(match, p);
  } else p.rush = Math.max(0, p.rush - DT * 3);
}
/** Two rivals meet and at least one is supersonic. */
export function knock(match: Match, a: PlayerS, b: PlayerS, nx: number, ny: number) {
  if (a.team === b.team || (a.sonic <= 0 && b.sonic <= 0)) return;
  // how fast each of them drives into the other
  const pa = a.vx * nx + a.vy * ny,
    pb = -(b.vx * nx + b.vy * ny),
    hitsA = a.sonic > 0 && pa > TUNE.koPush,
    hitsB = b.sonic > 0 && pb > TUNE.koPush;
  if (hitsA && hitsB) {
    for (const [p, s] of [
      [a, -1],
      [b, 1],
    ] as const) {
      endSonic(p);
      match.stagger(p, 0.35, nx * s * 320, ny * s * 320);
    }
    match.emit({ t: 'crash', p: a.idx, on: b.idx });
    return;
  }
  if (!hitsA && !hitsB) return;
  const by = hitsA ? a : b,
    on = hitsA ? b : a;
  if (on.koImm > 0 || on.dashT > 0 || on.slideT > 0 || on.air === 4) return;
  if (on.magArm > 0 && on.magT > 0) {
    on.magArm = 0;
    on.magCd = 0;
    on.energy = TUNE.energyMax;
    down(match, on, by, -by.vx * 0.35, -by.vy * 0.35);
    trick(match, on, 'ground');
    return;
  }
  const vx = by.vx,
    vy = by.vy;
  coreOf(match, on);
  if (match.core.holder === on.idx) {
    const c = match.core,
      [ux, uy] = unit(vx, vy);
    c.holder = -1;
    c.vx = ux * TUNE.koLoose;
    c.vy = uy * TUNE.koLoose;
    c.z = 1;
    c.vz = 380;
    c.curve = 0;
    noteTouch(match, by, 1, TUNE.koLoose);
  }
  down(match, by, on, vx * 0.5, vy * 0.5);
  by.vx = vx * 0.82;
  by.vy = vy * 0.82;
  gain(by, TUNE.resKo);
  trick(match, by, 'ko');
}
function down(match: Match, by: PlayerS, on: PlayerS, vx: number, vy: number) {
  endSonic(on);
  on.stagger = TUNE.koTime;
  on.ko = T(TUNE.koTime);
  on.koImm = TUNE.koTime + TUNE.koImm;
  on.staggerImm = TUNE.koTime + TUNE.staggerImm;
  on.vx = vx;
  on.vy = vy;
  on.charging = false;
  on.windT = on.contactT = on.abilT = on.dashT = on.slideT = on.magT = 0;
  if (on.air > 0) on.air = 3;
  by.stats.kos++;
  match.emit({ t: 'ko', p: by.idx, on: on.idx });
}

// ------------------------------------------------------------------ slide
/** On the pitch a low slide; in the sky the same key is the dive. */
export function startSlide(match: Match, p: PlayerS): boolean {
  if (p.abilT > 0 || p.dashT > 0 || p.windT > 0 || p.contactT > 0) return false;
  if (p.air > 0) return startDive(match, p);
  if (p.slideCd > 0 || p.slideT > 0 || p.energy < TUNE.slideCost) return false;
  const v = hyp(p.vx, p.vy),
    [dx, dy] = hyp(p.inp.mx, p.inp.my) > 0.1 ? unit(p.inp.mx, p.inp.my) : v > 120 ? [p.vx / v, p.vy / v] : aimOf(p);
  p.slideT = T(TUNE.slideDur);
  p.slideV = clamp(v + 60, TUNE.slideSpeed, TUNE.sonicSpeed * 1.08);
  p.slideDx = dx;
  p.slideDy = dy;
  p.slideWon = match.core.holder === p.idx;
  p.energy -= TUNE.slideCost;
  p.stats.boostUsed += TUNE.slideCost;
  p.regenDelay = Math.max(p.regenDelay, 0.4);
  p.charging = false;
  p.charge = 0;
  p.recover = 0;
  match.emit({ t: 'slide', p: p.idx });
  return true;
}
export function slideTick(p: PlayerS) {
  const { mx, my } = p.inp;
  if (hyp(mx, my) > 0.1) {
    const at = Math.atan2(p.slideDy, p.slideDx),
      want = Math.atan2(my, mx),
      a = at + clamp(Math.atan2(Math.sin(want - at), Math.cos(want - at)), -TUNE.slideTurn, TUNE.slideTurn);
    p.slideDx = Math.cos(a);
    p.slideDy = Math.sin(a);
  }
  p.slideV *= TUNE.slideKeep;
  p.vx = p.slideDx * p.slideV * p.zoneSlow;
  p.vy = p.slideDy * p.slideV * p.zoneSlow;
  p.slideAgo = 0;
  if (--p.slideT > 0) return;
  p.slideCd = p.slideWon ? TUNE.slideCd * 0.5 : TUNE.slideCd;
  if (!p.slideWon) p.recover = TUNE.slideMiss;
}
/** The slide wins the core from whoever carries it, unless they dash, slide or fly out of its way. */
export function slideSteal(match: Match, p: PlayerS) {
  if (p.slideT <= 0) return;
  coreOf(match, p);
  const c = match.core,
    last = match.touches[match.touches.length - 1],
    near = (x: PlayerS) => hyp(c.x - x.x, c.y - x.y),
    // the two of them already contest it: it still counts as the rival's
    q =
      match.players[c.holder] ??
      (last?.kind === 0 && c.z <= 0 && near(match.players[last.p]) < PLAYER_R + CORE_R + TUNE.controlReach
        ? match.players[last.p]
        : undefined);
  if (!q || q.team === p.team || q.dashT > 0 || q.slideT > 0 || !level(p, c)) return;
  if (near(p) > PLAYER_R + CORE_R + TUNE.slideReach && hyp(q.x - p.x, q.y - p.y) > PLAYER_R * 2 + 8) return;
  const late = q.charging || q.windT > 0;
  c.holder = p.idx;
  c.vx = p.vx;
  c.vy = p.vy;
  c.x = p.x + p.slideDx * (PLAYER_R + CORE_R + 4);
  c.y = p.y + p.slideDy * (PLAYER_R + CORE_R + 4);
  c.curve = 0;
  p.slideWon = true;
  p.stats.steals++;
  noteTouch(match, p, 0, hyp(p.vx, p.vy));
  q.staggerImm = 0;
  match.stagger(q, TUNE.tackleStagger, p.slideDx * 180, p.slideDy * 180);
  match.emit({ t: 'tackle', p: p.idx, on: q.idx });
  if (late) {
    p.energy = Math.min(TUNE.energyMax, p.energy + TUNE.snatchBoost);
    trick(match, p, 'snatch');
  }
}

// ------------------------------------------------------------------ flight
const SPENT = 100_000;
/** a pad that has just thrown the core up still takes whoever carried it there */
const launchPad = (match: Match, p: PlayerS) =>
  PADS.find(
    q =>
      q.kind === PAD.launch &&
      (match.pads[q.id].t <= 0 || match.pads[q.id].t > T(TUNE.launchCd - TUNE.launchLate)) &&
      hyp(p.x - q.x, p.y - q.y) < TUNE.launchR + PLAYER_R * 0.4,
  );
/** The key has been held long enough: the dash turns into a take-off. Out of a slide or on a launch pad it is much quicker and gives boost back. */
function takeOff(match: Match, p: PlayerS) {
  const pad = launchPad(match, p),
    slid = p.slideT > 0 || p.slideAgo < T(TUNE.launchWindow),
    cost = p.flyPaid || pad ? 0 : TUNE.flyCost;
  if (p.energy < cost || p.abilT > 0 || p.stagger > 0) return;
  p.energy -= cost;
  p.stats.boostUsed += cost;
  if (pad) {
    p.energy = Math.min(TUNE.energyMax, p.energy + (p.flyPaid ? TUNE.dashCost : 0));
    match.pads[pad.id].t = T(TUNE.launchCd);
    match.emit({ t: 'launchpad', pad: pad.id, p: p.idx });
  }
  // one take-off for each press of the key
  p.holdT = SPENT;
  p.air = 1;
  p.airT = 0;
  p.climb = pad || slid ? TUNE.climbFast : TUNE.climbTime;
  p.dashT = p.slideT = 0;
  p.recover = 0;
  p.flyPaid = true;
  match.emit({ t: 'fly', p: p.idx, fast: !!pad || slid });
  if (slid && !pad) {
    p.energy = Math.min(TUNE.energyMax, p.energy + TUNE.launchBack);
    trick(match, p, 'launch');
  }
}
export function airTick(match: Match, p: PlayerS, drainMod: number) {
  const held = (p.inp.held & HELD.FLY) !== 0;
  p.holdT = held ? p.holdT + 1 : 0;
  if (!held && p.dashT <= 0) p.flyPaid = false;
  p.slideAgo = Math.min(999, p.slideAgo + 1);
  if (p.ko > 0) p.ko--;
  if (p.wallT > 0) p.wallT--;
  if (p.air === 4) return diveTick(match, p);
  if ((p.air === 0 || p.air === 3) && p.holdT >= TUNE.flyHold && p.holdT < SPENT && p.ko <= 0) takeOff(match, p);
  if (p.air === 0) return;
  if (p.air < 3) {
    const use = (TUNE.flyDrain + (p.boosting ? TUNE.flyBoost : 0)) * drainMod * DT;
    p.energy = Math.max(0, p.energy - use);
    p.stats.boostUsed += use;
    p.regenDelay = TUNE.regenDelay;
    p.airT = held ? 0 : p.airT + 1;
    p.alt = Math.min(1, p.alt + DT / p.climb);
    if (p.alt === 1) p.air = 2;
    // letting go for a blink is how you dash up there; longer, or an empty bar, and you come down
    if (p.airT > T(TUNE.flyLoose) || p.energy <= 0) p.air = 3;
    return;
  }
  p.alt = Math.max(0, p.alt - DT / TUNE.fallTime);
  if (p.alt > 0) return;
  p.air = 0;
  if (p.stagger <= 0) p.recover = Math.max(p.recover, TUNE.landTime);
  match.emit({ t: 'land', p: p.idx });
}

// ------------------------------------------------------------------ dive
function startDive(match: Match, p: PlayerS): boolean {
  if (p.air === 4 || p.alt < 0.6 || p.ko > 0) return false;
  const [dx, dy] = aimOf(p);
  p.air = 4;
  p.slideDx = dx;
  p.slideDy = dy;
  p.slideWon = false;
  p.charging = false;
  p.charge = 0;
  match.emit({ t: 'dive', p: p.idx });
  return true;
}
function diveTick(match: Match, p: PlayerS) {
  p.vx = p.slideDx * TUNE.diveSpeed;
  p.vy = p.slideDy * TUNE.diveSpeed;
  coreOf(match, p);
  const c = match.core;
  if (!p.slideWon && isUp(c) && hyp(c.x - p.x, c.y - p.y) < PLAYER_R + CORE_R + TUNE.meteorReach) {
    p.slideWon = true;
    const M = formMods(p.hero, p.formT > 0 ? p.form : 0);
    if (hit(match, p, p.slideDx, p.slideDy, TUNE.meteorPower * M.strike, STRIKE_KIND.meteor)) {
      c.deck = 0;
      c.z = c.vz = 0;
      trick(match, p, 'meteor');
    }
  }
  p.alt = Math.max(0, p.alt - DT / TUNE.diveTime);
  if (p.alt > 0) return;
  p.air = 0;
  let n = 0;
  for (const q of match.players) {
    if (!q.active || q.team === p.team || !isDown(q) || q.staggerImm > 0) continue;
    const d = hyp(q.x - p.x, q.y - p.y);
    if (d > TUNE.slamR + PLAYER_R) continue;
    const [nx, ny] = unit(q.x - p.x, q.y - p.y);
    match.stagger(q, TUNE.slamStun, nx * 420, ny * 420, TUNE.slamStun);
    n++;
  }
  if (isDown(c) && c.holder !== p.idx && c.deck === 0) {
    const d = hyp(c.x - p.x, c.y - p.y),
      other = match.players[c.holder];
    if (d < TUNE.slamR && (!other || other.team !== p.team)) {
      const [nx, ny] = unit(c.x - p.x, c.y - p.y);
      c.holder = -1;
      c.vx = nx * 240;
      c.vy = ny * 240;
      c.z = 1;
      c.vz = 420;
      noteTouch(match, p, 1, 240);
    }
  }
  p.recover = n > 0 || p.slideWon ? 0.08 : TUNE.slamMiss;
  p.dashCd = Math.max(p.dashCd, 0.2);
  match.emit({ t: 'slam', p: p.idx, n });
}
