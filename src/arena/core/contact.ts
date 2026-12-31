/** Strikes, tackles, touches and what counts as a shot, a pass or a save. */
import { aimOf, hyp, T } from './units';
import { clamp } from '../../core/Math';
import { TUNE, formMods } from '../content/kits';
import { attackDir, goalX } from './geometry';
import { helpAim, passShot, passTarget, strikeArc, strikeReach } from './aim';
import { CORE_MAX, CORE_R, DT, HELD, PLAYER_R, STRIKE_KIND, type PlayerS } from './types';
import type { Match } from './sim';
import { trick } from './chain';
import { isUp, level, mouth, sendDown, sendUp } from './levels';
import { clash, finisher } from './tricks';
import { bend, heightLoss, strikeKindOf } from './flair';
import { awake, gain, kindle, noteTouch, onTarget } from './touch';
import { special } from './special';

export function releaseStrike(p: PlayerS, strikeMod: number) {
  const held = p.heldT;
  p.charging = false;
  p.strikeCd = TUNE.strikeCd;
  p.strikeArc = TUNE.arcCos;
  p.sweet = held >= TUNE.sweetFrom && held <= TUNE.sweetTo;
  if (held < TUNE.chargeMin) {
    p.windT = Math.max(1, TUNE.windTicks - Math.round(held / DT));
    p.windKind = 0;
    p.strikePower = TUNE.quickPower * strikeMod;
  } else {
    const f = clamp((p.charge - TUNE.chargeMin) / (TUNE.chargeMax - TUNE.chargeMin), 0, 1);
    p.windT = 3;
    p.windKind = 1;
    p.strikePower = (TUNE.quickPower + (TUNE.chargePower - TUNE.quickPower) * f) * strikeMod * bite(held);
    p.stats.charged++;
  }
  p.charge = 0;
  p.heldT = 0;
}
/** what the moment of letting go does to a charged strike */
const bite = (held: number) =>
  held >= TUNE.sweetFrom && held <= TUNE.sweetTo
    ? TUNE.sweetPower
    : 1 - (1 - TUNE.stalePower) * clamp((held - TUNE.staleFrom) / (TUNE.staleTo - TUNE.staleFrom), 0, 1);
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
    if (p.windKind === STRIKE_KIND.dash || p.windKind === STRIKE_KIND.slide) p.recover = 0;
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
  if (!level(p, match.core)) return null;
  const c = match.core,
    dx = c.x + c.vx * DT * 3 - p.x,
    dy = c.y + c.vy * DT * 3 - p.y,
    d = hyp(dx, dy),
    near = PLAYER_R + CORE_R + 8;
  return d > near && d <= strikeReach(true, 0) + TUNE.lungeReach ? [dx / d, dy / d] : null;
}
/** Close control: the core clings to an athlete's feet and swings round to where they run or aim, until it is struck, lifted or won by a rival. */
export function closeControl(match: Match) {
  const c = match.core,
    last = match.touches[match.touches.length - 1],
    held = c.holder;
  c.holder = -1;
  if (last && last.kind === 1 && match.tick - last.tick < 14) return;
  const near = (p: PlayerS) => PLAYER_R + CORE_R + TUNE.controlReach + (awake(p) ? 20 : 0),
    about = match.players.filter(
      p =>
        p.active &&
        match.spare?.core.holder !== p.idx &&
        level(p, c) &&
        p.air !== 4 &&
        p.stagger <= 0 &&
        hyp(c.x - p.x, c.y - p.y) < near(p),
    ),
    // whoever slides for it has it before anyone else
    low = about.filter(p => p.slideT > 0),
    by = low.length ? low : about;
  if (c.z > 0) {
    if (c.loose) return;
    // in the air it drifts along with whoever lifted it, so it can be lifted again
    const p = by.find(q => q.idx === last?.p);
    if (!p || p.stagger > 0) return;
    c.vx += (p.vx - c.vx) * 0.05;
    c.vy += (p.vy - c.vy) * 0.05;
    return;
  }
  if (!by.length || by.some(p => p.team !== by[0].team)) return;
  const p = by.find(q => q.idx === held) ?? by.reduce((a, b) => (hyp(c.x - b.x, c.y - b.y) < hyp(c.x - a.x, c.y - a.y) ? b : a)),
    mine = held === p.idx || (last?.p === p.idx && match.tick - last.tick < T(1)),
    dashing = p.dashT > 0,
    sliding = p.slideT > 0;
  // boosting into a core that is not yours yet is a knock, not a touch
  if (!mine && !sliding && c.deck === 0 && (dashing || (p.boosting && p.inp.held & HELD.HELP))) return;
  if (p.stagger > 0 || p.abilT > 0 || hyp(c.vx - p.vx, c.vy - p.vy) > TUNE.controlSpeed + (mine || sliding ? 420 : 0)) return;
  if (sliding) p.slideWon = true;
  c.holder = p.idx;
  if (last?.p !== p.idx) noteTouch(match, p, 0, hyp(c.vx - p.vx, c.vy - p.vy));
  if (awake(p)) kindle(match, p, 0.4);
  const going = hyp(p.inp.mx, p.inp.my) > 0.1,
    still = p.windT > 0 || p.contactT > 0,
    [gx, gy] = still ? [0, 0] : going ? [p.inp.mx, p.inp.my] : last?.p === p.idx && hyp(p.inp.ax, p.inp.ay) > 0.01 ? aimOf(p) : [0, 0],
    // up there the core only follows loosely: it takes small touches to keep it
    sky = c.deck === 1 && p.air > 0,
    k = dashing || sliding ? TUNE.controlDash : sky ? TUNE.skyGrip : p.boosting ? TUNE.controlBoost : TUNE.controlGrip,
    pull = sky && !dashing ? TUNE.skyPull : TUNE.controlPull;
  let tx = 0,
    ty = 0;
  if (gx || gy) {
    const at = Math.atan2(c.y - p.y, c.x - p.x),
      want = Math.atan2(gy, gx),
      turn = clamp(Math.atan2(Math.sin(want - at), Math.cos(want - at)), -TUNE.controlTurn, TUNE.controlTurn),
      ahead = PLAYER_R + CORE_R + 6;
    tx = p.x + Math.cos(at + turn) * ahead - c.x;
    ty = p.y + Math.sin(at + turn) * ahead - c.y;
  }
  c.vx += (p.vx + tx * pull - c.vx) * k;
  c.vy += (p.vy + ty * pull - c.vy) * k;
}
/** A loose core met at full pace is knocked on: where the athlete runs, turned to the opening when that is close, never toward their own goal. */
export function ram(match: Match, p: PlayerS, closing: number): boolean {
  const c = match.core,
    help = !!(p.inp.held & HELD.HELP),
    v = hyp(p.vx, p.vy),
    last = match.touches[match.touches.length - 1];
  if (!help || !(p.boosting || p.dashT > 0) || p.abilT > 0 || closing < TUNE.ramSpeed || v < TUNE.baseSpeed) return false;
  if (c.holder === p.idx || c.z > 0 || (last && last.p === p.idx && match.tick - last.tick < T(0.5))) return false;
  let ax = p.vx / v,
    ay = p.vy / v;
  if (ax * attackDir(p.team) < -0.25) return false;
  [ax, ay] = helpAim(p.team, ax, ay, c, isUp(c));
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
      const s = passShot(match.players[to], c, special(match).drag);
      // a pass finds its teammate on the other floor as well
      if (hit(match, p, s.x, s.y, s.speed, p.windKind) && !level(match.players[to], c)) {
        if (c.deck) sendDown(match);
        else sendUp(match, 1);
      }
      return;
    }
  } else if (help) [ax, ay] = helpAim(p.team, ax, ay, c, isUp(c));
  if (p.fin === 2) {
    if (hit(match, p, ax, ay, TUNE.finPower, STRIKE_KIND.finisher)) finisher(match, p, ax, ay);
    return;
  }
  const flip = p.windKind === STRIKE_KIND.dash && p.dashCarry && c.z <= TUNE.volleyHeight,
    kind = flip ? STRIKE_KIND.flip : strikeKindOf(c.z, p.windKind),
    more = kind === STRIKE_KIND.volley ? TUNE.volley : kind === STRIKE_KIND.spike ? TUNE.spike : 1;
  if (!hit(match, p, ax, ay, flip ? TUNE.flipPower : p.strikePower * more, kind)) return;
  if (p.windKind === STRIKE_KIND.charged && p.sweet) trick(match, p, 'perfect');
  if (flip) trick(match, p, 'flip');
  if (kind === STRIKE_KIND.spike) trick(match, p, 'spike');
  if (flip) {
    c.z = Math.max(c.z, 1);
    c.vz = TUNE.flipLift;
    c.juggle = 1;
    c.over = [];
  } else if (kind === STRIKE_KIND.spike) c.z = c.vz = 0;
  if (kind === STRIKE_KIND.charged || kind === STRIKE_KIND.volley) bend(match, p, ax, ay);
}
export function inReach(match: Match, p: PlayerS, ax: number, ay: number, arcCos: number, reach: number): boolean {
  const dx = match.core.x - p.x,
    dy = match.core.y - p.y,
    d = hyp(dx, dy);
  return level(p, match.core) && d <= PLAYER_R + CORE_R + reach - heightLoss(match, p) && (d <= 0.001 || (dx * ax + dy * ay) / d >= arcCos);
}
/** the core leaves exactly along the aim; running into it adds speed, never a slice. False when a rival struck it in the same moment */
export function hit(match: Match, p: PlayerS, ax: number, ay: number, power: number, kind: number): boolean {
  if (clash(match, p)) return false;
  const c = match.core,
    // played off a wall in the sky and met again by the same athlete
    twice = c.deck === 1 && c.wallBy === p.idx && match.touches[match.touches.length - 1]?.p === p.idx && kind !== STRIKE_KIND.pass,
    force = kind === STRIKE_KIND.pass ? power : power * special(match).power * (twice ? TUNE.doubleGain ** Math.min(2, c.doubles + 1) : 1),
    run = kind === STRIKE_KIND.pass || kind === STRIKE_KIND.ram ? 0 : Math.max(0, p.vx * ax + p.vy * ay) * TUNE.carry,
    speed = Math.min(CORE_MAX, force * 1.12 + 120, force + run);
  c.vx = ax * speed;
  c.vy = ay * speed;
  c.curve = 0;
  // a pass out of the air stays a lob; everything else is driven back down
  c.vz = kind === STRIKE_KIND.pass && c.z > 0 ? TUNE.flickLift : Math.min(0, c.vz);
  c.holder = -1;
  kindle(match, p, 0);
  p.stats.strikes++;
  const doubles = twice ? c.doubles + 1 : 0;
  noteTouch(match, p, 1, speed);
  if (twice) {
    c.doubles = doubles;
    trick(match, p, 'double');
  }
  match.emit({ t: 'strike', p: p.idx, power, charged: kind === STRIKE_KIND.charged, kind, speed });
  projectShot(match, p, speed);
  return true;
}

// ------------------------------------------------------------------ stats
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
  const [top, bot] = mouth(isUp(c));
  if (y > top - 200 && y < bot + 200) {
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
