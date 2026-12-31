/** Hero abilities, familiars and fields. Presentation never decides outcomes: everything here changes only deterministic sim state. */
import { T, aimOf, hyp, unit } from './units';
import { hit } from './contact';
import type { Match } from './sim';
import { gain, kindle } from './touch';
import { AB, HEROES, TUNE, formMods } from '../content/kits';
import { strikeArc } from './aim';
import { isUp, level } from './levels';
import { coreNear } from './special';
import { AIM_RANGE, CORE_R, DT, FIELD, HELD, PLAYER_R, type FamS, type FieldS, type PlayerS } from './types';

/** Distance the pointer asked for, clamped to the ability's own range; pads and keyboards (no pointer) use the default. */
const aimDist = (p: PlayerS, dflt: number, max: number, min = 50) => {
  const l = hyp(p.inp.ax, p.inp.ay);
  return l > 0.01 && l < 0.999 ? Math.max(min, Math.min(max, l * AIM_RANGE)) : dflt;
};
const mods = (p: PlayerS) => formMods(p.hero, p.formT > 0 ? p.form : 0);
const finalForm = (p: PlayerS) => p.formT > 0 && p.form === HEROES[p.hero].forms.length - 1;

/** Handlers for abilities of heroes authored after B64: deterministic sim changes only; they return the cooldown refund fraction (0 for none). The built-in ids stay in the switch below. */
type Handler = (m: Match, p: PlayerS, ax: number, ay: number) => number | void;
const EXTRA = new Map<string, Handler>();
export function registerArenaAbility(id: string, h: Handler) {
  if (EXTRA.has(id) || BUILTIN.has(id)) throw new Error(`arena ability "${id}" is already registered`);
  EXTRA.set(id, h);
}
const BUILTIN = new Set([
  'solar_drive',
  'ember_pounce',
  'comet_feint',
  'celestial_arc',
  'rift_step',
  'fox_trail',
  'void_anchor',
  'sky_guard',
  'guardian_reversal',
  'dragon_relay',
  'nine_tail',
  'phoenix_lift',
  'gravity_drive',
  'orbital_field',
  'leviathan_relay',
]);
export function abilityReady(p: PlayerS, slot: 0 | 1 | 2): string | null {
  if (!p.active) return 'inactive';
  if (p.stagger > 0) return 'staggered';
  if (p.abilT > 0 || p.dashT > 0 || p.slideT > 0 || p.air === 4) return 'busy';
  const cd = slot === 2 ? p.sigCd : p.abCd[slot],
    def = HEROES[p.hero].abilities[slot];
  if (cd > 0) return 'cooldown';
  if (p.energy < def.cost) return 'energy';
  return null;
}

/** true when the ability went off */
export function cast(m: Match, p: PlayerS, slot: 0 | 1 | 2): boolean {
  if (m.phase !== 'live' && m.phase !== 'so_live') return false;
  if (abilityReady(p, slot)) return false;
  const def = HEROES[p.hero].abilities[slot],
    [ax, ay] = aimOf(p),
    cdSec = def.cd / mods(p).cdRate;
  p.energy -= def.cost;
  p.stats.boostUsed += def.cost;
  p.regenDelay = TUNE.regenDelay;
  p.stats.abilities++;
  p.charging = false;
  p.windT = 0;
  let refund = 0;
  if (!BUILTIN.has(def.id)) {
    const h = EXTRA.get(def.id);
    if (!h) throw new Error(`Arena: ability "${def.id}" of ${p.hero} has no registered handler`);
    refund = h(m, p, ax, ay) ?? 0;
  } else
    switch (def.id) {
      case 'solar_drive':
        start(p, 'solar_drive', ax, ay, T(AB.solar_drive.dur), AB.solar_drive.power, AB.solar_drive.arc, AB.solar_drive.reach);
        break;
      case 'ember_pounce':
        start(p, 'ember_pounce', ax, ay, T(AB.ember_pounce.dur), AB.ember_pounce.power, AB.ember_pounce.arc, AB.ember_pounce.reach);
        break;
      case 'comet_feint': {
        const side = p.inp.mx * -ay + p.inp.my * ax >= 0 ? 1 : -1;
        start(p, 'comet_feint', ax, ay, T(AB.comet_feint.delay) + T(0.1), AB.comet_feint.power, AB.comet_feint.arc, AB.comet_feint.reach);
        p.feintT = side;
        break;
      }
      case 'celestial_arc': {
        const dx = m.core.x - p.x,
          dy = m.core.y - p.y,
          d = hyp(dx, dy),
          reach = PLAYER_R + CORE_R + AB.celestial_arc.reach,
          side = p.inp.mx * -ay + p.inp.my * ax >= 0 ? 1 : -1;
        if (level(p, m.core) && d <= reach && (dx * ax + dy * ay) / Math.max(d, 1) > -0.2) {
          const pace = AB.celestial_arc.power * mods(p).strike,
            [ox, oy] = swingOut(ax, ay, (side * AB.celestial_arc.curve * AB.celestial_arc.curveT) / 2 / pace);
          hit(m, p, ox, oy, pace, 3);
          m.core.curve = T(AB.celestial_arc.curveT);
          m.core.curveX = -ay * side * AB.celestial_arc.curve;
          m.core.curveY = ax * side * AB.celestial_arc.curve;
          m.core.z = Math.max(m.core.z, 1);
          m.core.vz = AB.celestial_arc.lift;
          m.core.over = [];
          kindle(m, p, AB.celestial_arc.heat);
          p.abilT = 0;
        } else {
          refund = 0.5;
          m.emit({ t: 'whiff', p: p.idx });
        }
        break;
      }
      case 'gravity_drive':
        start(p, 'gravity_drive', ax, ay, T(AB.gravity_drive.dur), AB.gravity_drive.power, AB.gravity_drive.arc, AB.gravity_drive.reach);
        p.feintT = p.inp.mx * -ay + p.inp.my * ax >= 0 ? 1 : -1;
        break;
      case 'orbital_field':
        m.zones.push({
          id: m.nextObj++,
          kind: 'orbit',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          x: p.x + ax * aimDist(p, AB.orbital_field.dist, 280),
          y: p.y + ay * aimDist(p, AB.orbital_field.dist, 280),
          r: AB.orbital_field.r * (finalForm(p) ? 1.15 : 1),
          t: T(AB.orbital_field.t),
        });
        break;
      case 'leviathan_relay': {
        const v = finalForm(p),
          side = p.inp.mx * -ay + p.inp.my * ax >= 0 ? 1 : -1,
          len = v ? AB.leviathan_relay.lenV : AB.leviathan_relay.len;
        m.fams.push({
          id: m.nextObj++,
          kind: 'serpent',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          t: 0,
          wind: T(AB.leviathan_relay.wind),
          dur: T(AB.leviathan_relay.dur),
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          ex: p.x + ax * len,
          ey: p.y + ay * len,
          cx: p.x + ax * len * 0.5 + -ay * AB.leviathan_relay.bend * side,
          cy: p.y + ay * len * 0.5 + ax * AB.leviathan_relay.bend * side,
          dx: ax,
          dy: ay,
          speed: v ? AB.leviathan_relay.speedV : AB.leviathan_relay.speed,
          width: v ? AB.leviathan_relay.widthV : AB.leviathan_relay.width,
          used: false,
          variant: v ? 1 : 0,
        });
        break;
      }
      case 'rift_step': {
        if (!riftStep(m, p, ax, ay)) refund = 0.7;
        else p.recover = AB.rift_step.recover;
        break;
      }
      case 'fox_trail':
        m.zones.push({
          id: m.nextObj++,
          kind: 'slow',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          x: p.x + ax * aimDist(p, AB.fox_trail.dist, 260),
          y: p.y + ay * aimDist(p, AB.fox_trail.dist, 260),
          r: AB.fox_trail.r,
          t: T(AB.fox_trail.t),
        });
        break;
      case 'void_anchor':
        m.zones.push({
          id: m.nextObj++,
          kind: 'anchor',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          x: p.x + ax * aimDist(p, AB.void_anchor.dist, 300),
          y: p.y + ay * aimDist(p, AB.void_anchor.dist, 300),
          r: AB.void_anchor.r,
          t: T(AB.void_anchor.t),
        });
        break;
      case 'sky_guard':
        m.fields.push({
          id: m.nextObj++,
          kind: 'guard',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          x: p.x + ax * aimDist(p, AB.sky_guard.dist, 220),
          y: p.y + ay * aimDist(p, AB.sky_guard.dist, 220),
          nx: ax,
          ny: ay,
          half: AB.sky_guard.half,
          t: T(AB.sky_guard.t),
          wind: 0,
          used: false,
        });
        break;
      case 'guardian_reversal': {
        const v = finalForm(p),
          half = v ? AB.guardian_reversal.halfV : AB.guardian_reversal.half;
        m.fields.push({
          id: m.nextObj++,
          kind: 'barrier',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          x: p.x + ax * aimDist(p, AB.guardian_reversal.dist, 240),
          y: p.y + ay * aimDist(p, AB.guardian_reversal.dist, 240),
          nx: ax,
          ny: ay,
          half,
          t: T(AB.guardian_reversal.t + AB.guardian_reversal.wind),
          wind: T(AB.guardian_reversal.wind),
          used: false,
        });
        p.abilT = 0;
        break;
      }
      case 'dragon_relay': {
        const v = finalForm(p),
          len = v ? AB.dragon_relay.lenV : AB.dragon_relay.len;
        m.fams.push({
          id: m.nextObj++,
          kind: 'wyrm',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          t: 0,
          wind: T(AB.dragon_relay.wind),
          dur: T(AB.dragon_relay.dur),
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          ex: p.x + ax * len,
          ey: p.y + ay * len,
          cx: 0,
          cy: 0,
          dx: ax,
          dy: ay,
          speed: v ? AB.dragon_relay.speedV : AB.dragon_relay.speed,
          width: AB.dragon_relay.width,
          used: false,
          variant: v ? 1 : 0,
        });
        break;
      }
      case 'nine_tail': {
        const v = finalForm(p),
          side = p.inp.mx * -ay + p.inp.my * ax >= 0 ? 1 : -1,
          len = AB.nine_tail.len;
        const mk = (sd: number): FamS => ({
          id: m.nextObj++,
          kind: 'fox',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          t: 0,
          wind: T(AB.nine_tail.wind),
          dur: T(AB.nine_tail.dur),
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          ex: p.x + ax * len,
          ey: p.y + ay * len,
          cx: p.x + ax * len * 0.5 + -ay * AB.nine_tail.bend * sd,
          cy: p.y + ay * len * 0 + ax * AB.nine_tail.bend * sd + ay * len * 0.5,
          dx: ax,
          dy: ay,
          speed: AB.nine_tail.speed,
          width: AB.nine_tail.width,
          used: false,
          variant: v ? 1 : 0,
        });
        m.fams.push(mk(side));
        if (v) m.fams.push(mk(-side));
        break;
      }
      case 'phoenix_lift': {
        const v = finalForm(p),
          half = v ? AB.phoenix_lift.halfV : AB.phoenix_lift.half,
          pulse = v ? AB.phoenix_lift.pulseV : AB.phoenix_lift.pulse;
        m.fams.push({
          id: m.nextObj++,
          kind: 'phoenix',
          owner: p.idx,
          team: p.team,
          alt: isUp(p) ? 1 : 0,
          t: 0,
          wind: T(AB.phoenix_lift.wind),
          dur: T(AB.phoenix_lift.dur),
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          ex: p.x + ax * AB.phoenix_lift.len,
          ey: p.y + ay * AB.phoenix_lift.len,
          cx: 0,
          cy: 0,
          dx: ax,
          dy: ay,
          speed: AB.phoenix_lift.speed,
          width: half,
          used: false,
          variant: v ? 1 : 0,
        });
        for (const q of m.players)
          if (q.active && q.team === p.team && hyp(q.x - p.x, q.y - p.y) <= AB.phoenix_lift.radius)
            q.energy = Math.min(TUNE.energyMax, q.energy + pulse);
        break;
      }
    }
  const cd = cdSec * (1 - refund);
  if (slot === 2) p.sigCd = cd;
  else p.abCd[slot] = cd;
  m.emit({ t: 'ability', p: p.idx, slot, kind: def.id });
  gain(p, 1.5);
  return true;
}

const helped = (p: PlayerS) => (p.inp.held & HELD.HELP) !== 0;
/** With aim help a drive runs at a core close by and sends it along the aim; otherwise it runs straight along the aim. */
function driveTo(m: Match, p: PlayerS): [number, number] {
  const dx = m.core.x - p.x,
    dy = m.core.y - p.y,
    d = hyp(dx, dy);
  return helped(p) && !p.abilHit && level(p, m.core) && d > 1 && d < 230 ? [dx / d, dy / d] : [p.abilDx, p.abilDy];
}
function start(p: PlayerS, kind: string, dx: number, dy: number, ticks: number, power: number, arc: number, reach: number) {
  p.abilKind = kind;
  p.abilT = ticks;
  p.abilDx = dx;
  p.abilDy = dy;
  p.abilPow = power;
  p.abilArc = arc;
  p.abilReach = reach;
  p.abilHit = false;
  p.feintT = 0;
}

/** A curved shot starts off to the other side, so the curve brings it to where it was aimed. */
function swingOut(ax: number, ay: number, turn: number): [number, number] {
  const cs = Math.cos(turn),
    sn = Math.sin(-turn);
  return [ax * cs - ay * sn, ax * sn + ay * cs];
}

function riftStep(m: Match, p: PlayerS, ax: number, ay: number): boolean {
  const carry = m.core.holder === p.idx;
  for (
    let d = Math.min(AB.rift_step.dist, aimDist(p, AB.rift_step.dist, AB.rift_step.dist, AB.rift_step.minDist));
    d >= AB.rift_step.minDist;
    d -= 20
  ) {
    const x = p.x + ax * d,
      y = p.y + ay * d;
    if (x < PLAYER_R + 6 || x > FIELD.w - PLAYER_R - 6 || y < PLAYER_R + 6 || y > FIELD.h - PLAYER_R - 6) continue;
    if (!carry && hyp(x - m.core.x, y - m.core.y) < PLAYER_R + CORE_R + 6) continue;
    if (m.players.some(q => q !== p && q.active && level(p, q) && hyp(q.x - x, y - q.y) < PLAYER_R * 2 + 6)) continue;
    m.emit({ t: 'ability', p: p.idx, slot: 0, kind: 'rift_from' });
    p.x = x;
    p.y = y;
    if (carry) {
      const r = CORE_R + 4;
      m.core.x = Math.max(r, Math.min(FIELD.w - r, x + ax * (PLAYER_R + CORE_R + 6)));
      m.core.y = Math.max(r, Math.min(FIELD.h - r, y + ay * (PLAYER_R + CORE_R + 6)));
      m.core.vx = m.core.vy = m.core.vz = m.core.z = 0;
      m.core.curve = 0;
      kindle(m, p, AB.rift_step.heat);
    }
    return true;
  }
  return false;
}

/** Active burst-type actions (drive, pounce, feint) run each tick before the core moves. */
export function tickAction(m: Match, p: PlayerS) {
  if (p.abilT <= 0) return;
  p.abilT--;
  const k = p.abilKind;
  if (k === 'solar_drive' || k === 'ember_pounce') {
    const sp = k === 'solar_drive' ? AB.solar_drive.speed : AB.ember_pounce.speed;
    const [gx, gy] = driveTo(m, p);
    p.vx = gx * sp * mods(p).speed;
    p.vy = gy * sp * mods(p).speed;
    p.fx = p.abilDx;
    p.fy = p.abilDy;
    if (!p.abilHit && m.hitIfInReach(p, p.abilDx, p.abilDy, p.abilPow * mods(p).strike, strikeArc(helped(p), p.abilArc), p.abilReach, 4)) {
      p.abilHit = true;
      kindle(m, p, k === 'solar_drive' ? AB.solar_drive.heat : AB.ember_pounce.heat);
    }
    for (const q of m.players)
      if (q.active && q.team !== p.team && level(p, q) && hyp(q.x - p.x, q.y - p.y) < PLAYER_R * 2 + 4) {
        const [nx, ny] = unit(q.x - p.x, q.y - p.y);
        if (k === 'ember_pounce') m.stagger(q, AB.ember_pounce.stagger, nx * 320, ny * 320);
        else m.stagger(q, 0.25, nx * AB.solar_drive.shove, ny * AB.solar_drive.shove);
      }
  } else if (k === 'gravity_drive') {
    const [gx, gy] = driveTo(m, p);
    p.vx = gx * AB.gravity_drive.speed * mods(p).speed;
    p.vy = gy * AB.gravity_drive.speed * mods(p).speed;
    p.fx = p.abilDx;
    p.fy = p.abilDy;
    if (!p.abilHit && m.hitIfInReach(p, p.abilDx, p.abilDy, p.abilPow * mods(p).strike, strikeArc(helped(p), p.abilArc), p.abilReach, 4)) {
      p.abilHit = true;
      kindle(m, p, AB.gravity_drive.heat);
      const pace = hyp(m.core.vx, m.core.vy),
        [ox, oy] = swingOut(m.core.vx / pace, m.core.vy / pace, (p.feintT * AB.gravity_drive.bend * AB.gravity_drive.bendT) / 2 / pace);
      m.core.vx = ox * pace;
      m.core.vy = oy * pace;
      m.core.curve = T(AB.gravity_drive.bendT);
      m.core.curveX = -p.abilDy * p.feintT * AB.gravity_drive.bend;
      m.core.curveY = p.abilDx * p.feintT * AB.gravity_drive.bend;
    }
  } else if (k === 'comet_feint') {
    const total = T(AB.comet_feint.delay) + T(0.1),
      el = total - p.abilT,
      stepT = T(AB.comet_feint.stepDur);
    if (el <= stepT) {
      const sx = -p.abilDy * p.feintT,
        sy = p.abilDx * p.feintT;
      p.vx = sx * (AB.comet_feint.step / AB.comet_feint.stepDur);
      p.vy = sy * (AB.comet_feint.step / AB.comet_feint.stepDur);
      // the feint takes the core along instead of leaving it to the opponent
      if (level(p, m.core) && hyp(m.core.x - p.x, m.core.y - p.y) < PLAYER_R + CORE_R + AB.comet_feint.carry) {
        m.core.vx = p.vx;
        m.core.vy = p.vy;
      }
      if (el === stepT)
        for (const q of m.players)
          if (q.active && q.team !== p.team && level(p, q) && hyp(q.x - p.x, q.y - p.y) < AB.comet_feint.r)
            m.stagger(q, AB.comet_feint.stagger, 0, 0);
    } else if (el >= T(AB.comet_feint.delay) && !p.abilHit) {
      if (m.hitIfInReach(p, p.abilDx, p.abilDy, p.abilPow * mods(p).strike, strikeArc(helped(p), p.abilArc), p.abilReach, 4)) {
        p.abilHit = true;
        kindle(m, p, AB.comet_feint.heat);
      }
    }
    if (el < T(AB.comet_feint.delay)) {
      p.fx = p.abilDx;
      p.fy = p.abilDy;
    }
  }
}

/** Zones, fields and familiars: advance, then act on the core and rivals. */
export function tickObjects(m: Match) {
  for (const z of m.zones) {
    z.t--;
    if (z.kind === 'slow')
      for (const q of m.players)
        if (q.active && q.team === z.team && level(q, z) && q.zoneSlow >= 1 && hyp(q.x - z.x, q.y - z.y) < z.r + PLAYER_R * 0.5)
          q.zoneSlow = AB.fox_trail.haste;
    for (const q of m.players)
      if (q.active && q.team !== z.team && level(q, z) && hyp(q.x - z.x, q.y - z.y) < z.r + PLAYER_R * 0.5)
        q.zoneSlow = Math.min(
          q.zoneSlow,
          z.kind === 'slow' ? AB.fox_trail.slow : z.kind === 'orbit' ? AB.orbital_field.slow : AB.void_anchor.slow,
        );
  }
  m.zones = m.zones.filter(z => z.t > 0);
  for (const f of m.fields) {
    f.t--;
    if (f.wind > 0) f.wind--;
    if (f.kind === 'barrier' && f.wind === 0 && !f.used && f.t === T(AB.guardian_reversal.t) - 1) pulse(m, f);
  }
  m.fields = m.fields.filter(f => f.t > 0);
  for (const f of m.fams) {
    if (f.wind > 0) {
      f.wind--;
      continue;
    }
    f.t++;
    const u = Math.min(1, f.t / f.dur);
    let px = f.x,
      py = f.y,
      tx = f.dx,
      ty = f.dy;
    if (f.kind === 'fox' || f.kind === 'serpent') {
      const a = 1 - u;
      px = a * a * f.px + 2 * a * u * f.cx + u * u * f.ex;
      py = a * a * f.py + 2 * a * u * f.cy + u * u * f.ey;
      [tx, ty] = unit(2 * a * (f.cx - f.px) + 2 * u * (f.ex - f.cx), 2 * a * (f.cy - f.py) + 2 * u * (f.ey - f.cy), f.dx, f.dy);
    } else {
      px = f.px + (f.ex - f.px) * u;
      py = f.py + (f.ey - f.py) * u;
    }
    f.x = px;
    f.y = py;
    if (!f.used) {
      coreNear(m, px, py);
      const c = m.core;
      let inReach = false;
      if (!level(c, f)) inReach = false;
      else if (f.kind === 'phoenix') {
        const rx = c.x - f.px,
          ry = c.y - f.py,
          along = rx * f.dx + ry * f.dy,
          across = Math.abs(-rx * f.dy + ry * f.dx),
          cur = (f.t / f.dur) * hyp(f.ex - f.px, f.ey - f.py);
        inReach = along > -CORE_R && along < cur + 30 && across < f.width + CORE_R;
      } else inReach = hyp(c.x - px, c.y - py) < f.width + CORE_R;
      if (inReach) {
        f.used = true;
        m.redirect(m.players[f.owner], tx, ty, f.speed, f.kind);
      }
    }
  }
  m.fams = m.fams.filter(f => f.t < f.dur + (f.kind === 'phoenix' ? 6 : 8));
  for (const f of m.fams)
    if (f.kind === 'fox' || f.kind === 'wyrm' || f.kind === 'phoenix') {
      /* kept briefly for the fade-out */
    }
}

function pulse(m: Match, f: FieldS) {
  const own = m.players[f.owner],
    v = own && finalForm(own),
    r = v ? AB.guardian_reversal.pushRV : AB.guardian_reversal.pushR;
  for (const q of m.players)
    if (q.active && q.team !== f.team && level(q, f)) {
      const d = hyp(q.x - f.x, q.y - f.y);
      if (d < r) {
        const [nx, ny] = unit(q.x - f.x, q.y - f.y, f.nx, f.ny);
        m.stagger(q, AB.guardian_reversal.stagger, nx * AB.guardian_reversal.push, ny * AB.guardian_reversal.push);
      }
    }
}

/** Core against deflection fields (Sky Guard) and the Guardian barrier. Returns true if the core bounced. */
export function fieldCollide(m: Match, f: FieldS): boolean {
  if (f.wind > 0 || (f.kind === 'barrier' && f.used) || !level(m.core, f)) return false;
  const c = m.core;
  const tx = -f.ny,
    ty = f.nx,
    rx = c.x - f.x,
    ry = c.y - f.y,
    along = rx * tx + ry * ty,
    side = rx * f.nx + ry * f.ny;
  if (Math.abs(along) > f.half + CORE_R * 0.5 || Math.abs(side) > CORE_R + 6) return false;
  const vn = c.vx * f.nx + c.vy * f.ny;
  if ((side >= 0 && vn >= 0) || (side < 0 && vn <= 0)) return false;
  const s = side >= 0 ? 1 : -1,
    nx = f.nx * s,
    ny = f.ny * s,
    e = f.kind === 'guard' ? AB.sky_guard.e : 1.1;
  c.x += nx * (CORE_R + 6 - Math.abs(side) + 0.5);
  c.y += ny * (CORE_R + 6 - Math.abs(side) + 0.5);
  const dn = c.vx * nx + c.vy * ny;
  c.vx -= (1 + e) * dn * nx;
  c.vy -= (1 + e) * dn * ny;
  if (f.kind === 'guard') {
    c.vx *= AB.sky_guard.slow;
    c.vy *= AB.sky_guard.slow;
  } else f.used = true;
  m.touchByObject(m.players[f.owner], f.kind);
  return true;
}

/** Void Anchor / Fox Trail effect on the core per tick. */
export function zoneCore(m: Match) {
  const c = m.core;
  for (const z of m.zones) {
    const dx = z.x - c.x,
      dy = z.y - c.y,
      d = hyp(dx, dy);
    if (d >= z.r + CORE_R || !level(c, z)) continue;
    if (z.kind === 'orbit') {
      const sp = hyp(c.vx, c.vy);
      if (sp > 60) {
        const sg = z.team === 0 ? 1 : -1,
          turn = Math.min(AB.orbital_field.maxTurn, (520 * DT) / sp) * sg * Math.min(1, 1.2 - d / (z.r + CORE_R)),
          cs = Math.cos(turn),
          sn = Math.sin(turn);
        const nvx = c.vx * cs - c.vy * sn,
          nvy = c.vx * sn + c.vy * cs;
        c.vx = nvx;
        c.vy = nvy;
      }
    } // a pure rotation: it bends the path and never adds speed
    else if (z.kind === 'anchor') {
      const [nx, ny] = unit(dx, dy);
      const s = AB.void_anchor.pull * DT * Math.min(1, d / z.r + 0.2);
      c.vx = c.vx * AB.void_anchor.drag + nx * s;
      c.vy = c.vy * AB.void_anchor.drag + ny * s;
    } else {
      c.vx *= 0.975;
      c.vy *= 0.975;
    }
  }
}
