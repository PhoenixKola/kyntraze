/** Strikes, tackles, touches and what counts as a shot, a pass or a save. */
import { aimOf, hyp, T } from './units';
import { clamp } from '../../core/Math';
import { TUNE, formMods } from '../content/kits';
import { attackDir, goalX } from './geometry';
import { helpAim, passShot, passTarget, strikeArc, strikeReach } from './aim';
import { CORE_MAX, CORE_R, DT, GOAL_BOT, GOAL_TOP, HELD, PLAYER_R, STRIKE_KIND, type PlayerS, type Team } from './types';
import type { Match } from './sim';

export function releaseStrike(p: PlayerS, strikeMod: number) {
  const held = p.heldT;
  p.charging = false;
  p.strikeCd = TUNE.strikeCd;
  p.strikeArc = TUNE.arcCos;
  if (held < TUNE.chargeMin) {
    p.windT = Math.max(1, TUNE.windTicks - Math.round(held / DT));
    p.windKind = 0;
    p.strikePower = TUNE.quickPower * strikeMod;
  } else {
    const f = clamp((p.charge - TUNE.chargeMin) / (TUNE.chargeMax - TUNE.chargeMin), 0, 1);
    p.windT = 3;
    p.windKind = 1;
    p.strikePower = (TUNE.quickPower + (TUNE.chargePower - TUNE.quickPower) * f) * strikeMod;
    p.stats.charged++;
  }
  p.charge = 0;
  p.heldT = 0;
}
/** the core is rolling at this athlete and will be in reach within the next moment: an early swing keeps waiting for it */
function coming(match: Match, p: PlayerS): boolean {
  const c = match.core,
    dx = p.x - c.x,
    dy = p.y - c.y,
    v = hyp(c.vx, c.vy);
  if (v < 120) return false;
  const along = (dx * c.vx + dy * c.vy) / v,
    off = Math.abs(dx * c.vy - dy * c.vx) / v;
  return along > 0 && (along - strikeReach(true, 0)) / v < 0.7 && off < strikeReach(true, 0);
}
export function contactWindow(match: Match, p: PlayerS) {
  if (p.contactT <= 0) return;
  const help = !!(p.inp.held & HELD.HELP);
  if (!help || p.contactHit || !coming(match, p)) p.contactT--;
  if (help && !p.contactHit) [p.strikeAx, p.strikeAy] = aimOf(p);
  if (
    !p.contactHit &&
    inReach(
      match,
      p,
      p.strikeAx,
      p.strikeAy,
      strikeArc(help, p.strikeArc),
      strikeReach(help, formMods(p.hero, p.formT > 0 ? p.form : 0).reach) - PLAYER_R - CORE_R,
    )
  ) {
    p.contactHit = true;
    if (p.windKind === STRIKE_KIND.dash) p.recover = 0;
    send(match, p, help);
    p.contactT = Math.min(p.contactT, 3);
  }
  if (p.contactT === 0 && !p.contactHit) {
    p.strikeCd = 0;
    match.emit({ t: 'whiff', p: p.idx });
  }
}
/** With aim help, a strike or pass that starts a step too far away carries the athlete to the core. */
export function lungeAt(match: Match, p: PlayerS): [number, number] | null {
  const swinging = p.windT > 0 || (p.contactT > 0 && !p.contactHit);
  if (!swinging || p.windKind > STRIKE_KIND.pass || !(p.inp.held & HELD.HELP)) return null;
  const c = match.core,
    dx = c.x + c.vx * DT * 3 - p.x,
    dy = c.y + c.vy * DT * 3 - p.y,
    d = hyp(dx, dy),
    near = PLAYER_R + CORE_R + 8;
  return d > near && d <= strikeReach(true, 0) + TUNE.lungeReach ? [dx / d, dy / d] : null;
}
/** Close control: a core that rolls loose at an athlete's feet stays with them until it is struck, boosted away from or contested. */
export function closeControl(match: Match) {
  const c = match.core,
    last = match.touches[match.touches.length - 1];
  if (last && last.kind === 1 && match.tick - last.tick < 14) return;
  const near = PLAYER_R + CORE_R + TUNE.controlReach,
    by = match.players.filter(p => p.active && hyp(c.x - p.x, c.y - p.y) < near);
  if (!by.length || by.some(p => p.team !== by[0].team)) return;
  const p = by.reduce((a, b) => (hyp(c.x - b.x, c.y - b.y) < hyp(c.x - a.x, c.y - a.y) ? b : a));
  const mine = last?.p === p.idx && match.tick - last.tick < T(1);
  // boosting into a core that is not yours yet is a knock, not a touch
  if (p.boosting && p.inp.held & HELD.HELP && !mine) return;
  if (p.stagger > 0 || p.dashT > 0 || p.abilT > 0 || hyp(c.vx - p.vx, c.vy - p.vy) > TUNE.controlSpeed) return;
  const m = hyp(p.inp.mx, p.inp.my),
    going = m > 0.1,
    ahead = PLAYER_R + CORE_R + 6,
    tx = going ? p.x + (p.inp.mx / m) * ahead - c.x : 0,
    ty = going ? p.y + (p.inp.my / m) * ahead - c.y : 0,
    k = p.boosting ? TUNE.controlBoost : TUNE.controlGrip;
  c.vx += (p.vx + tx * 6 - c.vx) * k;
  c.vy += (p.vy + ty * 6 - c.vy) * k;
}
/** A loose core met at full pace is knocked on: where the athlete runs, turned to the opening when that is close, never toward their own goal. */
export function ram(match: Match, p: PlayerS, closing: number): boolean {
  const c = match.core,
    help = !!(p.inp.held & HELD.HELP),
    v = hyp(p.vx, p.vy),
    last = match.touches[match.touches.length - 1];
  if (!help || !(p.boosting || p.dashT > 0) || p.abilT > 0 || closing < TUNE.ramSpeed || v < TUNE.baseSpeed) return false;
  if (last && last.p === p.idx && match.tick - last.tick < T(0.5)) return false;
  let ax = p.vx / v,
    ay = p.vy / v;
  if (ax * attackDir(p.team) < -0.25) return false;
  [ax, ay] = helpAim(p.team, ax, ay, c);
  hit(match, p, ax, ay, Math.max(TUNE.ramPower, v * TUNE.ramCarry), STRIKE_KIND.ram);
  return true;
}
/** the strike or pass has met the core: a pass finds its teammate, a strike goes where it was aimed */
export function send(match: Match, p: PlayerS, help: boolean) {
  const c = match.core;
  let ax = p.strikeAx,
    ay = p.strikeAy;
  if (p.windKind === STRIKE_KIND.pass) {
    const to = passTarget(match.players, p, ax, ay, c);
    if (to >= 0) {
      const s = passShot(match.players[to], c);
      hit(match, p, s.x, s.y, s.speed, p.windKind);
      return;
    }
  } else if (help) [ax, ay] = helpAim(p.team, ax, ay, c);
  hit(match, p, ax, ay, p.strikePower, p.windKind);
}
export function inReach(match: Match, p: PlayerS, ax: number, ay: number, arcCos: number, reach: number): boolean {
  const dx = match.core.x - p.x,
    dy = match.core.y - p.y,
    d = hyp(dx, dy);
  return d <= PLAYER_R + CORE_R + reach && (d <= 0.001 || (dx * ax + dy * ay) / d >= arcCos);
}
/** the core leaves exactly along the aim; running into it adds speed, never a slice */
export function hit(match: Match, p: PlayerS, ax: number, ay: number, power: number, kind: number) {
  const c = match.core,
    run = kind === STRIKE_KIND.pass || kind === STRIKE_KIND.ram ? 0 : Math.max(0, p.vx * ax + p.vy * ay) * TUNE.carry,
    speed = Math.min(CORE_MAX, power * 1.12 + 120, power + run);
  c.vx = ax * speed;
  c.vy = ay * speed;
  c.curve = 0;
  p.stats.strikes++;
  noteTouch(match, p, 1, speed);
  match.emit({ t: 'strike', p: p.idx, power, charged: kind === STRIKE_KIND.charged, kind, speed });
  projectShot(match, p, speed);
}

// ------------------------------------------------------------------ stats
export function onTarget(match: Match, team: Team): boolean {
  const c = match.core,
    gx = goalX(team === 0 ? 1 : 0),
    dir = attackDir(team);
  if (c.vx * dir < 120) return false;
  const t = (gx - c.x) / c.vx;
  if (t < 0 || t > 3) return false;
  const y = c.y + c.vy * t;
  return y > GOAL_TOP + 2 && y < GOAL_BOT - 2;
}
export function projectShot(match: Match, p: PlayerS, speed: number, viaObject = false) {
  const c = match.core,
    dir = attackDir(p.team),
    heading = c.vx * dir > 250 && speed > 450;
  if (match.pending && match.pending.team !== p.team) match.pending = null;
  if (!heading) return;
  const gx = goalX(p.team === 0 ? 1 : 0),
    t = (gx - c.x) / c.vx;
  if (t < 0 || t > 3.2) return;
  const y = c.y + c.vy * t;
  if (y > GOAL_TOP - 160 && y < GOAL_BOT + 160) {
    const on = onTarget(match, p.team);
    if (on) match.pending = { team: p.team, player: p.idx, tick: match.tick };
    if (!viaObject) {
      p.stats.shots++;
      if (on) p.stats.shotsOn++;
      match.emit({ t: 'shot', p: p.idx, on });
      gain(p, TUNE.resShot);
    }
  }
}
export function checkSave(match: Match, p: PlayerS) {
  const pd = match.pending;
  if (!pd || pd.team === p.team) return;
  if (!onTarget(match, pd.team)) {
    p.stats.saves++;
    match.emit({ t: 'save', p: p.idx });
    gain(p, TUNE.resSave);
    match.pending = null;
  }
}
/** Register a core touch by a player: pass detection, resonance, last-touch log, saves. */
export function noteTouch(match: Match, p: PlayerS, kind: number, speed: number) {
  const prev = match.touches[match.touches.length - 1];
  p.stats.touches++;
  if (prev && prev.team === p.team && prev.p !== p.idx && prev.kind === 1 && match.tick - prev.tick <= T(TUNE.passWindow)) {
    const from = match.players[prev.p];
    from.stats.passes++;
    match.emit({ t: 'pass', from: prev.p, to: p.idx });
    gain(from, TUNE.resPass);
    gain(p, TUNE.resPass * 0.5);
  }
  const selfGap = prev && prev.p === p.idx && match.tick - prev.tick < T(TUNE.resSelfGap);
  if (p.touchCd <= 0 && !selfGap) {
    gain(p, TUNE.resTouch);
    p.touchCd = TUNE.resTouchCd;
  }
  match.touches.push({ p: p.idx, team: p.team, tick: match.tick, kind });
  if (match.touches.length > 8) match.touches.shift();
  match.emit({ t: 'touch', p: p.idx, speed });
  checkSave(match, p);
}
export function gain(p: PlayerS, amount: number) {
  const a = Math.min(amount, p.resBudget);
  if (a <= 0) return;
  p.resBudget -= a;
  p.resonance = Math.min(100, p.resonance + a);
}
