/** B28 Vex, Riftbound (form 1) and Voidheart Exile (form 2) (authoritative sim): Phantom Edge / Invisible Judgment autos, Mirror Guard / Phantom Legion
 * (Q), Rift Execution / Dimensional Severance (E), Oath of Ruin / Domain of the Exile (R), Abyssal Fang / Event Horizon (V), the Abyssal Guardian
 * Overdrive, per-form Skybreaker flight and the Vex-only Form Shift. Used only when `hero === 'vex'` and the form is 1 or 2; the base kit stays in
 * VexSystem. Every damage call goes through damageEnemy once. The committed plan of each move (ground points, ids, tier, damage, form, Overdrive bit)
 * lives in a plain VexField, so a later change of the world, the aim or the form cannot reroute it; renderers only read the vex_* events and the fields.
 * */
import {
  riftAuto,
  voidAuto,
  mirrorGuardQ,
  legionQ,
  riftE,
  severE,
  riftR,
  domainR,
  odBit,
  fm,
  updateRiftExec,
  updateJudg,
  updateEcho,
  updateClone,
  updateSeal,
  updateSever,
  updateDomain,
} from './vexAbilities';
import { alive, byDistId, fixed, emit, addField, areaHit, ringFx, segDist, isVAct, vAim, cancelVexV, once } from './vexShared';
import { flyIntent } from './aim';
import type { Enemy, GameState, HeroCast, InputState, VexField } from './GameState';
import { VEX1_Q, VEX1_R, VEX1_V, VEX2_E, VEX2_R, VEX2_V, VEX_FLY, VEX_OD, VEX_SHIFT } from '../content/vexCombat';
import { blocked, slideMove } from './CollisionSystem';
import { damageEnemy } from './damage';
import { hand, newCast } from './heroCast';
import { faceOf } from './bodyPoints';
export const vexForm = (s: GameState) => s.hero === 'vex' && s.player.form >= 1;

/* ------------------------------------------------------------------ autos */
export function vexFormAuto(s: GameState) {
  if (s.player.form === 1) riftAuto(s);
  else voidAuto(s);
}

/* ------------------------------------------------------------------ Q */
export function vexFormQ(s: GameState): boolean {
  return s.player.form === 1 ? mirrorGuardQ(s) : legionQ(s);
}

/* ------------------------------------------------------------------ E */
export function vexFormE(s: GameState): boolean {
  return s.player.form === 1 ? riftE(s) : severE(s);
}

/* ------------------------------------------------------------------ R */
export function vexFormR(s: GameState): boolean {
  return s.player.form === 1 ? riftR(s) : domainR(s);
}

/* ------------------------------------------------------------------ V (Abyssal Fang / Event Horizon) */
const stagesOf = (s: GameState) => (s.player.form === 1 ? VEX1_V : VEX2_V).stages;
const maxHoldOf = (s: GameState) => (s.player.form === 1 ? VEX1_V : VEX2_V).maxHold;
const tierOf = (s: GameState, charge: number) => stagesOf(s).reduce((t, v, i) => (charge >= v ? i + 1 : t), 0);
const vexVReady = (s: GameState) => vexForm(s) && s.player.sigCd <= 0;
export const vexCharge = (s: GameState): { charge: number; tier: number } | null => {
  const c = s.hx.act;
  return c && isVAct(c) && !c.released ? { charge: c.charge, tier: tierOf(s, c.charge) } : null;
};
function startVexV(s: GameState): boolean {
  const p = s.player;
  if (!vexVReady(s) || s.phase !== 'running' || s.cinema || s.hx.act || s.b22.ult.act || p.dashRemaining > 0 || p.hp <= 0 || p.flyT > 0)
    return false;
  const c = newCast(s, p.form === 1 ? 'abyssal_fang' : 'event_horizon', vAim(s), maxHoldOf(s) + 2);
  s.hx.act = c;
  emit(s, 'vex_v_charge', p.x, p.y, p.form | odBit(s));
  return true;
}
function releaseV(s: GameState, c: HeroCast) {
  const p = s.player,
    d = vAim(s),
    tier = tierOf(s, c.charge);
  c.released = true;
  c.tier = tier;
  c.dirX = d.x;
  c.dirY = d.y;
  c.face = faceOf(d.x, d.y);
  c.sx = p.x;
  c.sy = p.y;
  p.sigCd = 45; // a real release spends the cooldown even on a miss
  if (c.act === 'abyssal_fang') {
    const F = VEX1_V;
    let reach = F.reach + F.reachTier * tier;
    while (reach > 0 && blocked(p.x + d.x * reach, p.y + d.y * reach, p.radius * 0.6)) reach -= 8;
    c.tx = p.x + d.x * reach;
    c.ty = p.y + d.y * reach;
    c.len = reach;
    c.hopT = 0;
    c.pulses = 0;
    c.hits = [];
    c.dur = c.t + F.lunge + (tier >= 3 ? F.pulseAt * F.pulses + 0.1 : 0.1) + F.recover;
    p.invulnerable = Math.max(p.invulnerable, F.lunge + 0.08);
    emit(s, 'vex_v_release', p.x, p.y, tier | (1 << 3) | odBit(s), c.tx, c.ty);
  } else {
    const H = VEX2_V,
      o = hand(s, d.x, d.y, 24, 'orb'),
      sp = H.speed + H.speedTier * tier,
      range = H.range + H.rangeTier * tier;
    c.dur = c.t + H.recover;
    addField(s, 'horizon', {
      x: o.x,
      y: o.y,
      dmg: p.qDamage * fm(s) * H.tierMul[tier],
      form: 2,
      od: p.odT > 0 ? 1 : 0,
      tier,
      r: H.radius,
      d: [d.x * sp, d.y * sp, 0, range, 0, 0],
    }); // d: vx, vy, travelled, range, state (0 flying, 1 imploding), time since contact
    emit(s, 'vex_v_release', o.x, o.y, tier | (2 << 3) | odBit(s), o.x + d.x * range, o.y + d.y * range);
  }
}
function updateVAct(s: GameState, c: HeroCast, dt: number) {
  const p = s.player,
    od = odBit(s);
  if (p.hp <= 0 || s.cinema) {
    if (c.released) {
      emit(s, 'vex_v_end', p.x, p.y, od);
      s.hx.act = null;
    } else cancelVexV(s);
    return;
  }
  if (!c.released && (p.form < 1 || c.form !== p.form || s.b22.ult.act)) {
    cancelVexV(s);
    return;
  }
  if (!c.released) {
    const d = vAim(s);
    c.dirX = d.x;
    c.dirY = d.y;
    c.face = faceOf(d.x, d.y);
    c.charge += dt;
    const t = tierOf(s, c.charge);
    if (t > c.tier) {
      c.tier = t;
      emit(s, 'vex_v_tier', p.x, p.y, t | od);
    }
    const min = p.form === 1 ? VEX1_V.minHold : VEX2_V.minHold;
    if ((!s.sigHeld && c.charge >= min) || c.charge >= maxHoldOf(s)) releaseV(s, c);
    return;
  }
  if (c.act === 'abyssal_fang') {
    const F = VEX1_V,
      rt0 = c.hopT,
      rt = rt0 + dt;
    c.hopT = rt;
    if (rt0 < F.lunge) {
      const u = Math.min(1, rt / F.lunge),
        e = 1 - (1 - u) ** 3;
      if (dt > 0) slideMove(p, (c.sx + (c.tx - c.sx) * e - p.x) / dt, (c.sy + (c.ty - c.sy) * e - p.y) / dt, dt);
    }
    if (rt0 < F.lunge * 0.5 && rt >= F.lunge * 0.5) fangStrike(s, c);
    if (c.pulses > 0)
      for (let k = 0; k < F.pulses; k++) {
        const at = F.lunge * 0.5 + F.pulseAt * (k + 1);
        if (rt0 < at && rt >= at) fangPulse(s, c, k);
      }
  }
  if (c.t >= c.dur - 1e-9) {
    emit(s, 'vex_v_end', p.x, p.y, od);
    s.hx.act = null;
  }
}
function fangStrike(s: GameState, c: HeroCast) {
  const p = s.player,
    F = VEX1_V,
    x0 = c.sx,
    y0 = c.sy,
    x1 = c.tx + c.dirX * 40,
    y1 = c.ty + c.dirY * 40,
    base = p.qDamage * fm(s) * F.tierMul[c.tier];
  const line = s.enemies
    .filter(alive)
    .map(e => ({ e, sd: segDist(e.x, e.y, x0, y0, x1, y1) }))
    .filter(o => o.sd.d <= F.width / 2 + o.e.radius)
    .sort((a, b) => a.sd.t - b.sd.t || a.e.id - b.e.id)
    .slice(0, F.pierce);
  let hits = 0,
    first: Enemy | null = null;
  for (const { e } of line) {
    const hp0 = e.hp;
    damageEnemy(s, e, base * (hits === 0 ? F.hit : F.pierceMul), { area: true, slot: 'none', src: 'v' });
    if (e.hp < hp0 || e.hp <= 0) {
      hits++;
      first ??= e;
    } else {
      if (hits === 0) emit(s, 'vex_v_block', e.x, e.y, odBit(s));
      break;
    } // a shield or block ends the line: no pierce through it
  }
  if (!hits || !first) {
    if (!line.length) emit(s, 'vex_v_miss', c.tx, c.ty, odBit(s));
    s.player.sigCd = Math.min(s.player.sigCd, 8);
    return;
  } // a miss only dissipates, never an explosion
  emit(s, 'vex_v_hit', first.x, first.y, c.tier | (Math.min(hits, 15) << 4) | odBit(s), x0, y0);
  if (c.tier >= 3) c.pulses = 1;
}
function fangPulse(s: GameState, c: HeroCast, k: number) {
  const p = s.player,
    F = VEX1_V,
    n = s.enemies
      .filter(alive)
      .filter(e => segDist(e.x, e.y, c.sx, c.sy, c.tx + c.dirX * 40, c.ty + c.dirY * 40).d <= F.width / 2 + e.radius + 8)
      .slice(0, F.pierce);
  for (const e of n) damageEnemy(s, e, p.qDamage * fm(s) * F.tierMul[c.tier] * F.pulseMul, { area: true, slot: 'none', src: 'v' });
  emit(s, 'vex_v_pulse', (c.sx + c.tx) / 2, (c.sy + c.ty) / 2, k | (c.tier << 5) | (Math.min(n.length, 63) << 8) | odBit(s));
}
function updateHorizon(s: GameState, f: VexField, dt: number): boolean {
  const H = VEX2_V,
    tier = f.tier,
    od = f.od ? VEX_OD.bit : 0;
  if (f.d[4] === 0) {
    const sp = Math.hypot(f.d[0], f.d[1]),
      steps = Math.max(1, Math.ceil((sp * dt) / 8)),
      sx = (f.d[0] * dt) / steps,
      sy = (f.d[1] * dt) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = f.x + sx,
        ny = f.y + sy;
      if (blocked(nx, ny, 0)) {
        emit(s, 'vex_v_fizzle', f.x, f.y, 1 | (tier << 4) | od);
        s.player.sigCd = Math.min(s.player.sigCd, 8);
        return true;
      } // an obstacle ends it: no blast
      f.x = nx;
      f.y = ny;
      f.d[2] += Math.hypot(sx, sy);
      const prim = s.enemies
        .filter(e => alive(e) && !e.ai?.invuln && (e.x - f.x) ** 2 + (e.y - f.y) ** 2 <= (f.r + e.radius) ** 2)
        .sort(byDistId(f.x, f.y))[0];
      if (prim) {
        const hp0 = prim.hp;
        damageEnemy(s, prim, H.hit * f.dmg, { slot: 'none', src: 'v' });
        if (prim.hp < hp0 || prim.hp <= 0) {
          f.d[4] = 1;
          f.d[5] = 0;
          emit(s, 'vex_v_hit', f.x, f.y, tier | (2 << 3) | od);
          break;
        }
        emit(s, 'vex_v_block', f.x, f.y, od);
        return true;
      }
      if (f.d[2] >= f.d[3]) {
        emit(s, 'vex_v_fizzle', f.x, f.y, 0 | (tier << 4) | od);
        s.player.sigCd = Math.min(s.player.sigCd, 8);
        return true;
      } // range end with nothing met: it fizzles, no fake hit
    }
    return false;
  }
  f.d[5] += dt;
  const ti = f.d[5],
    pullR = H.pullR + H.pullTier * tier;
  if (ti < H.pull)
    for (const e of s.enemies) {
      if (!alive(e) || fixed(e)) continue;
      const dx = f.x - e.x,
        dy = f.y - e.y,
        d = Math.hypot(dx, dy);
      if (d > pullR + e.radius || d < 16) continue;
      slideMove(e, (dx / d) * H.pullSpeed, (dy / d) * H.pullSpeed, dt);
    } // collision-safe pull, ordinary enemies only
  const pulse = (i: number, r: number, mul: number, pushPx: number) => {
    const n = areaHit(s, f.x, f.y, r, f.dmg * mul, pushPx, 0.3, H.cap, 'none');
    ringFx(s, 'ring', f.x, f.y, r, 0.4);
    emit(s, 'vex_v_pulse', f.x, f.y, i | (tier << 5) | (Math.min(n, 63) << 8) | (2 << 20) | od);
  };
  if (ti >= H.pull && once(f, 0)) pulse(0, H.eruptR + H.eruptTier * tier, H.eruptMul, H.push);
  if (tier >= 3 && ti >= H.pull + H.shockAt && once(f, 1)) pulse(1, H.shockR, H.shockMul, 0);
  return ti >= H.pull + (tier >= 3 ? H.shockAt + 0.1 : 0.1);
}

/* ------------------------------------------------------------------ dispatch from HeroSystem */
export function updateVexFormAct(s: GameState, c: HeroCast, dt: number) {
  switch (c.act) {
    case 'rift_execution':
      updateRiftExec(s, c);
      break;
    case 'abyssal_fang':
    case 'event_horizon':
      updateVAct(s, c, dt);
      break;
    default:
      break;
  }
}
export function vexFormMoveScale(c: HeroCast): number {
  switch (c.act) {
    case 'mirror_guard':
      return VEX1_Q.moveScale;
    case 'rift_execution':
      return 0;
    case 'oath_ruin':
      return VEX1_R.moveScale;
    case 'phantom_legion':
      return 0.8;
    case 'dim_severance':
      return c.t < VEX2_E.windup ? 0.35 : 0.6;
    case 'domain_exile':
      return VEX2_R.moveScale;
    case 'abyssal_fang':
      return c.released ? 0 : VEX1_V.moveCharge;
    case 'event_horizon':
      return c.released ? 0.3 : VEX2_V.moveCharge;
    default:
      return 1;
  }
}
export const isVexFormAct = (c: HeroCast | null) =>
  !!c &&
  [
    'mirror_guard',
    'rift_execution',
    'oath_ruin',
    'abyssal_fang',
    'phantom_legion',
    'dim_severance',
    'domain_exile',
    'event_horizon',
  ].includes(c.act);
/** Dash / reveal ends the act now: committed fields keep resolving by their own plan, an unreleased V charge is free. */
export function vexFormCancelAct(s: GameState, c: HeroCast) {
  if (isVAct(c)) {
    if (!c.released) cancelVexV(s);
    else {
      emit(s, 'vex_v_end', s.player.x, s.player.y, odBit(s));
      s.hx.act = null;
    }
    return;
  }
  s.hx.act = null;
}

/* ------------------------------------------------------------------ Primal Overdrive (Abyssal Guardian) */
export const vexOdReady = (s: GameState) => {
  const p = s.player;
  return vexForm(s) && p.odT <= 0 && p.odMeter >= 100;
};
function startVexOverdrive(s: GameState): boolean {
  const p = s.player;
  if (!vexOdReady(s) || s.phase !== 'running' || s.cinema || p.hp <= 0) return false;
  p.odMeter = 0;
  p.odT = VEX_OD.duration;
  emit(s, 'vex_od_start', p.x, p.y, p.form);
  return true;
}
/** Per real hit / kill meter gain, rate limited; nothing fills it during Overdrive, and spectral copies never feed it (noOd). */
export function vexOdGain(s: GameState, kill = false) {
  const p = s.player;
  if (!vexForm(s) || p.odT > 0) return;
  const w = (s.hx.odWin ??= { t: -9, n: 0 });
  if (s.time - w.t >= VEX_OD.window) {
    w.t = s.time;
    w.n = 0;
  }
  const cost = kill ? 2 : 1;
  if (w.n + cost > VEX_OD.windowHits) return;
  w.n += cost;
  p.odMeter = Math.min(100, p.odMeter + (kill ? VEX_OD.perKill : VEX_OD.perHit));
}

/* ------------------------------------------------------------------ Skybreaker */
function updateFlight(s: GameState, dt: number) {
  const p = s.player,
    held = s.flyHeld,
    f = (p.form === 2 ? 2 : 1) as 1 | 2,
    spec = VEX_FLY.form[f];
  p.flyCd = Math.max(0, p.flyCd - dt);
  p.flyHold = held ? p.flyHold + dt : 0;
  if (p.flyT === 0) p.air = Math.max(0, p.air - dt * 8);
  const busy = !!s.hx.act || !!s.cinema || p.hp <= 0 || p.form < 1 || !!s.b22.ult.act;
  if (p.flyT === 0) {
    if (!busy && held && p.flyHold >= VEX_FLY.holdToLift && p.flyCd <= 0 && p.drive >= VEX_FLY.minDrive && p.dashRemaining <= 0) {
      p.flyT = 0.001;
      emit(s, 'vex_fly_start', p.x, p.y, f | odBit(s));
    }
    return;
  }
  p.flyT += dt;
  p.air += (1 - p.air) * Math.min(1, dt * VEX_FLY.rise);
  p.drive = Math.max(0, p.drive - spec.drain * dt);
  if (!held || p.flyT > VEX_FLY.maxT || p.drive < 8 || busy) {
    const dive = !busy && p.flyT >= VEX_FLY.slamMinT; // one bounded impact at the real ground contact, only after an eligible flight
    p.flyT = 0;
    p.flyCd = VEX_FLY.cooldown;
    p.flyHold = 0;
    p.flyOn = false;
    let n = 0;
    if (dive) {
      n = areaHit(s, p.x, p.y, spec.slamR, p.qDamage * fm(s) * spec.slamMul, spec.slamPush, 0.4, 14, 'slam');
      ringFx(s, 'ring', p.x, p.y, spec.slamR, 0.45);
      p.invulnerable = Math.max(p.invulnerable, 0.15);
    }
    emit(s, 'vex_fly_land', p.x, p.y, (dive ? 1 : 0) | (f << 1) | (Math.min(n, 63) << 8) | odBit(s));
  }
}

/* ------------------------------------------------------------------ Form Shift (Vex only: Riftbound <-> Voidheart Exile) */
/** Switch to the other UNLOCKED form. Costs Drive and starts the shared form cooldown. An unreleased V charge and any ordinary act end (Q / E / R cooldowns, V cooldown, flight cooldown and Overdrive are untouched; Overdrive keeps its remaining timer and only swaps style). A flight lands safely without a slam. Committed fields keep their own form attribution; copies and the domain end. */
export function vexShift(s: GameState, to: number): boolean {
  const p = s.player;
  if (
    s.hero !== 'vex' ||
    p.form < 1 ||
    (to !== 1 && to !== 2) ||
    to === p.form ||
    !s.b22.vex.forms[to - 1] ||
    s.phase !== 'running' ||
    s.cinema ||
    s.selector.open ||
    p.hp <= 0 ||
    p.formCooldown > 0 ||
    p.drive < VEX_SHIFT.minDrive
  )
    return false;
  const c = s.hx.act;
  if (c) {
    if (isVAct(c) && c.released) {
      /* a released V keeps its committed form */
    } else if (isVAct(c)) cancelVexV(s);
    else s.hx.act = null;
  }
  p.form = to as 1 | 2;
  p.drive = Math.max(1, p.drive - VEX_SHIFT.cost);
  p.formCooldown = VEX_SHIFT.cooldown * s.mods.formCd;
  p.invulnerable = Math.max(p.invulnerable, 0.2);
  p.flyT = 0;
  p.air = 0;
  p.flyHold = 0;
  emit(s, 'vex_shift', p.x, p.y, to | odBit(s));
  return true;
}
export function vexShiftInput(s: GameState, input: InputState, fDown: boolean, wasF: boolean) {
  const p = s.player;
  if (s.hero !== 'vex' || p.form < 1) return;
  if (input.selPick && input.selPick >= 1 && input.selPick <= 3) {
    vexShift(s, input.selPick);
    return;
  }
  if (fDown && !wasF && !s.selector.open) vexShift(s, p.form === 1 ? 2 : 1);
}

/* ------------------------------------------------------------------ per tick + input */
export function updateVexCombat(s: GameState, dt: number) {
  const p = s.player;
  if (s.hero !== 'vex') return;
  p.sigCd = Math.max(0, p.sigCd - dt); // ticks in base and every form, never reset by form changes
  if (p.hp <= 0 || s.cinema) {
    s.hx.vf = [];
    if (p.odT > 0) {
      p.odT = 0;
      emit(s, 'vex_od_end', p.x, p.y, p.form);
    }
    if (p.flyT > 0) {
      p.flyT = 0;
      p.air = 0;
    }
    return;
  }
  if (p.odT > 0) {
    p.odT -= dt;
    if (p.odT <= 0 || p.form < 1) {
      p.odT = 0;
      emit(s, 'vex_od_end', p.x, p.y, p.form);
    }
  }
  const a = s.hx.vf;
  if (a?.length) {
    const keep: VexField[] = [];
    for (const f of a) {
      if ((f.k === 'clone' || f.k === 'domain') && p.form !== 2) {
        if (f.k === 'domain') emit(s, 'vex_r_end', f.x, f.y, 0);
        continue;
      } // copies and the domain end cleanly with the form (or a shift out of it)
      const done =
        f.k === 'judg'
          ? updateJudg(s, f, dt)
          : f.k === 'echo'
            ? updateEcho(s, f, dt)
            : f.k === 'clone'
              ? updateClone(s, f, dt)
              : f.k === 'seal'
                ? updateSeal(s, f, dt)
                : f.k === 'sever'
                  ? updateSever(s, f, dt)
                  : f.k === 'domain'
                    ? updateDomain(s, f, dt)
                    : f.k === 'horizon'
                      ? updateHorizon(s, f, dt)
                      : true;
      if (!done) keep.push(f);
    }
    s.hx.vf = keep;
  }
  updateFlight(s, dt);
}
/** Per tick, per fighter, with their own raw input and the previous tick's held state. */
export function vexCombatInput(s: GameState, input: InputState, prev: { sig: boolean; od: boolean }): { sig: boolean; od: boolean } {
  const sigDown = !!(input.sig || input.sigHeld),
    odDown = !!input.od;
  s.sigHeld = !!input.sigHeld;
  s.flyHeld = flyIntent(s, input);
  if (input.sigAbort) cancelVexV(s);
  else if (sigDown && !prev.sig) startVexV(s);
  if (odDown && !prev.od) startVexOverdrive(s);
  return { sig: sigDown, od: odDown };
}
