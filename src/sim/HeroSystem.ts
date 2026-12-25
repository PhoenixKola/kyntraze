import { soraAuto, soraVolleyBolts, startLance, startHorizon, detonateOrbs, updateOrbs, updateAzureVolley, updateLance } from './soraBase';
import { renAuto, inForm, startRush, startBloodstar, ring, updateCrimsonBreak, updateRush, updateBloodstar } from './renBase';
import { updateBolts } from './heroBolts';
import { COMBAT, combatOf } from './heroRegistry';
import { alive, push, emit, aimDir, newCast } from './heroCast';
import { clearMasteryTransient } from './mastery/transient';
import { registeredOdTick } from './HeroOverdrive';
/** B19: the combat kits of Ren (crimson brawler) and Sora (azure controller). Kai's systems are untouched; Simulation / WeaponSystem / AbilitySystem hand over to this file only when `state.hero !== 'kai'`.
 *  Slot mapping: Q = qCooldown, E = beamCooldown (+ beam mods), R = sphereCooldown (+ sphere mods). The automatic attack is separate from Q and keeps running while moving. */
import type { GameState } from './GameState';
import { damageEnemy } from './damage';
import { REN, SORA } from '../content/heroKits';
import { isRenAct, renE, renMoveScale, renQ, renR, renCancelAct, updateRenAct, updateRenCombat } from './RenCombat';
import { isSeraAct, seraCancelAct, seraE, seraMoveScale, seraQ, seraR, updateSeraAct } from './SoraSeraph';
import { isSoraAct, soraCancelAct, soraE, soraMoveScale, soraQ, soraR, updateSoraAct, updateSoraCombat } from './SoraCombat';
import { updateVexAct, updateVexMarks, vexAuto, vexE, vexMoveScale, vexQ, vexR } from './VexSystem';
import { ashAuto, ashCancelAct, ashE, ashMoveScale, ashQ, ashR, isAshAct, updateAshAct } from './RenEclipse';
import {
  isVexFormAct,
  updateVexCombat,
  updateVexFormAct,
  vexFormAuto,
  vexFormCancelAct,
  vexFormE,
  vexFormMoveScale,
  vexFormQ,
  vexFormR,
} from './VexCombat';
export function heroSignature(s: GameState) {
  const c = COMBAT.get(s.hero);
  c?.sig?.(s);
}

/* ------------------------------------------------------------------ automatic attacks */
export function updateHeroAuto(s: GameState, dt: number) {
  const p = s.player;
  if (s.hx.act || s.cinema) return;
  p.attackClock -= dt;
  if (p.attackClock > 0) return;
  const rc = combatOf(s.hero);
  if (rc) {
    rc.auto(s);
    return;
  }
  if (s.hero === 'ren') {
    if (s.player.form === 2) ashAuto(s);
    else renAuto(s);
  } else if (s.hero === 'vex') {
    if (inForm(s)) vexFormAuto(s);
    else vexAuto(s);
  } else soraAuto(s);
}

/* ------------------------------------------------------------------ Q */
export function heroActivateQ(s: GameState): boolean {
  const p = s.player;
  if (p.qCooldown > 0 || s.hx.act || s.cinema || p.dashRemaining > 0 || p.hp <= 0) return false;
  const rc = combatOf(s.hero);
  if (rc) return rc.q(s);
  const form = inForm(s);
  if (s.hero === 'vex') return form ? vexFormQ(s) : vexQ(s); // B28: Mirror Guard / Phantom Legion replace Parry Halo while transformed
  if (s.hero === 'sora' && s.player.form === 2) return seraQ(s); // B34: Constellation Pierce in Eventide Seraph
  if (s.hero === 'sora' && form) return soraQ(s); // B27: Azure Prison replaces Azure Volley in the transformed state
  if (s.hero === 'ren' && p.form === 2) return ashQ(s); // B33: Eclipse Maul replaces Infernal Cyclone in Ashen Eclipse
  if (s.hero === 'ren' && form) return renQ(s); // B26: Infernal Cyclone replaces Crimson Break in the transformed state
  if (s.hero === 'ren') {
    const dir = aimDir(s, 190);
    const beats = form ? REN.q.formBeats : REN.q.beats,
      gap = form ? REN.q.formGap : REN.q.gap;
    p.qCooldown = REN.q.cooldown;
    s.hx.act = newCast(s, 'crimson_break', dir, 0.06 + beats * gap + REN.q.recover);
    emit(s, 'hero_q', p.x, p.y, beats);
  } else {
    const dir = aimDir(s, SORA.base.attackRange);
    p.qCooldown = SORA.q.cooldown;
    s.hx.act = newCast(s, 'azure_volley', dir, SORA.q.windup + SORA.q.burst + SORA.q.recover);
    emit(s, 'hero_q', p.x, p.y, soraVolleyBolts(s));
  }
  return true;
}

/* ------------------------------------------------------------------ E */
export function heroStartE(s: GameState): boolean {
  const p = s.player;
  if (p.beamCooldown > 0 || s.hx.act || s.cinema || p.dashRemaining > 0 || p.hp <= 0 || s.phase !== 'running') return false;
  const rc = combatOf(s.hero);
  if (rc) return rc.e(s);
  return s.hero === 'ren'
    ? p.form === 2
      ? ashE(s)
      : inForm(s)
        ? renE(s)
        : startRush(s)
    : s.hero === 'vex'
      ? inForm(s)
        ? vexFormE(s)
        : vexE(s)
      : p.form === 2
        ? seraE(s)
        : inForm(s)
          ? soraE(s)
          : startLance(s);
}
export function heroStartR(s: GameState): boolean {
  const p = s.player;
  if (s.hero === 'vex' && !inForm(s) && s.b22.marks.some(m => m.src === 'seal') && s.phase === 'running' && !s.cinema && p.hp > 0)
    return vexR(s); // R again: detonate the Seal early (base form only)
  if (p.sphereCooldown > 0 || s.hx.act || s.cinema || p.dashRemaining > 0 || p.hp <= 0 || s.phase !== 'running') return false; // the cooldown / busy guard had been swallowed by the comment above
  {
    const rc = combatOf(s.hero);
    if (rc) return rc.r(s);
  }
  return s.hero === 'ren'
    ? p.form === 2
      ? ashR(s)
      : inForm(s)
        ? renR(s)
        : startBloodstar(s)
    : s.hero === 'vex'
      ? inForm(s)
        ? vexFormR(s)
        : vexR(s)
      : p.form === 2
        ? seraR(s)
        : inForm(s)
          ? soraR(s)
          : startHorizon(s);
}

/* ------------------------------------------------------------------ per-tick update */
export function updateHero(s: GameState, dt: number) {
  const h = s.hx;
  h.t += dt;
  registeredOdTick(s, dt);
  combatOf(s.hero)?.tick?.(
    s,
    dt,
  ); /* the shared Overdrive countdown of every registered hero (a no-op without a spec), before the hero's own tick */
  updateRenCombat(s, dt);
  updateSoraCombat(s, dt);
  updateVexCombat(s, dt);
  if (s.hero === 'vex') updateVexMarks(s, dt);
  for (const r of h.rings) r.t += dt;
  h.rings = h.rings.filter(r => r.t < r.dur);
  for (const a of h.arcs) a.t += dt;
  h.arcs = h.arcs.filter(a => a.t < a.dur);
  const due = h.pending.filter(q => q.at <= h.t);
  h.pending = h.pending.filter(q => q.at > h.t);
  for (const q of due) {
    if (q.radius < 0 && h.echoOrbs) {
      // Afterimage / Twin Horizon: the same orb detonations again
      const keep = h.orbs;
      h.orbs = h.echoOrbs;
      detonateOrbs(s, q.damage);
      h.orbs = keep;
      continue;
    }
    let hits = 0;
    for (const e of s.enemies) {
      if (!alive(e)) continue;
      const dx = e.x - q.x,
        dy = e.y - q.y,
        d = Math.hypot(dx, dy);
      if (d > q.radius + e.radius) continue;
      if (q.kind === 'ring' && d < q.radius / REN.r.ring - 4 && q.push === 0) continue; // the outer ring only hits the band outside the slam
      if (!damageEnemy(s, e, q.damage, { area: true }) && q.push > 0) push(s, e, dx || 0.01, dy || 0.01, q.push / 4, 0.4);
      hits++;
    }
    ring(s, q.kind === 'rebound' ? 'rebound' : q.kind === 'horizon' ? 'horizon' : 'ring', q.x, q.y, q.radius, 0.45);
    emit(s, q.kind === 'rebound' ? 'bloodstar_rebound' : q.kind === 'horizon' ? 'horizon_burst' : 'bloodstar_ring', q.x, q.y, hits);
  }
  updateBolts(s, dt);
  updateOrbs(s, dt);
  const c = h.act;
  if (!c) return;
  const before = c.t;
  if (c.act !== 'celestial_lance' || c.released) c.t += dt;
  switch (c.act) {
    case 'crimson_break':
      updateCrimsonBreak(s, c, before);
      break;
    case 'meteor_rush':
      updateRush(s, c, dt);
      break;
    case 'bloodstar':
      updateBloodstar(s, c, dt, before);
      break;
    case 'azure_volley':
      updateAzureVolley(s, c);
      break;
    case 'celestial_lance':
      updateLance(s, c, dt);
      if (c.released && before < SORA.e.maxCharge + SORA.e.fire && c.t >= SORA.e.maxCharge + SORA.e.fire)
        emit(s, 'lance_end', s.player.x, s.player.y);
      break;
    case 'zero_horizon':
      break;
    case 'parry_halo':
    case 'rift_reversal':
    case 'oathbreaker_seal':
      updateVexAct(s, c, before);
      break;
    case 'infernal_cyclone':
    case 'scarlet_rampage':
    case 'crimson_catastrophe':
    case 'nova_fist':
      updateRenAct(s, c, dt, before);
      break;
    case 'eclipse_maul':
    case 'ninefold_rupture':
    case 'ashen_cataclysm':
    case 'eclipse_fang':
      updateAshAct(s, c, dt, before);
      break;
    case 'azure_prison':
    case 'heavens_spear':
    case 'azure_collapse':
    case 'astral_devastation':
      updateSoraAct(s, c, dt);
      break;
    case 'constellation_pierce':
    case 'seraphs_descent':
    case 'eventide_judgment':
    case 'astral_rebirth':
      updateSeraAct(s, c, dt);
      break;
    case 'mirror_guard':
    case 'rift_execution':
    case 'oath_ruin':
    case 'abyssal_fang':
    case 'phantom_legion':
    case 'dim_severance':
    case 'domain_exile':
    case 'event_horizon':
      updateVexFormAct(s, c, dt);
      break;
    case 'ultimate':
      break;
  }
  if (
    h.act === c &&
    (c.act === 'celestial_lance'
      ? c.released && c.t >= c.dur - 1e-9
      : c.act === 'meteor_rush'
        ? c.hop >= c.hops.length && c.t >= c.len - 1e-9
        : c.t >= c.dur - 1e-9)
  )
    h.act = null;
}

/* ------------------------------------------------------------------ cross-system hooks */
/** castMoveScale for the heroes (0 = rooted by a committed move). */
export function heroMoveScale(s: GameState): number {
  const c = s.hx.act;
  if (!c) return 1;
  {
    const rc = combatOf(s.hero);
    if (rc) return rc.moveScale?.(s, c) ?? 1;
  }
  switch (c.act) {
    case 'crimson_break':
      return c.moving ? REN.q.moveScale : 0.28;
    case 'meteor_rush':
      return 0;
    case 'bloodstar':
      return c.t < REN.r.windup + REN.r.flight ? 0 : 0.5;
    case 'azure_volley':
      return SORA.q.moveScale;
    case 'celestial_lance':
      return !c.released ? SORA.e.moveCharge : c.t < SORA.e.maxCharge + SORA.e.fire ? SORA.e.moveFire : 0.6;
    case 'zero_horizon':
      return c.t < SORA.r.summon ? SORA.r.moveScale : 0.7;
    case 'parry_halo':
    case 'rift_reversal':
    case 'oathbreaker_seal':
      return vexMoveScale(c);
    case 'infernal_cyclone':
    case 'scarlet_rampage':
    case 'crimson_catastrophe':
    case 'nova_fist':
      return renMoveScale(c);
    case 'eclipse_maul':
    case 'ninefold_rupture':
    case 'ashen_cataclysm':
    case 'eclipse_fang':
      return ashMoveScale(c);
    case 'azure_prison':
    case 'heavens_spear':
    case 'azure_collapse':
    case 'astral_devastation':
      return soraMoveScale(c);
    case 'constellation_pierce':
    case 'seraphs_descent':
    case 'eventide_judgment':
    case 'astral_rebirth':
      return seraMoveScale(c);
    case 'mirror_guard':
    case 'rift_execution':
    case 'oath_ruin':
    case 'abyssal_fang':
    case 'phantom_legion':
    case 'dim_severance':
    case 'domain_exile':
    case 'event_horizon':
      return vexFormMoveScale(c);
    case 'ultimate':
      return 0.2;
    default:
      return 1; // a registered act of a hero whose combat registered no scale (handled above): never reaches here for shipped heroes
  }
}
/** Dash (or the form reveal) ends the move now. A cancelled Lance charge is never free; a dash does not cancel the orbs already summoned. */
export function cancelHero(s: GameState) {
  const c = s.hx.act;
  if (!c) return;
  {
    const rc = combatOf(s.hero);
    if (rc) {
      if (rc.cancel) rc.cancel(s, c);
      else {
        emit(s, 'cast_cancel', s.player.x, s.player.y);
        s.hx.act = null;
      }
      return;
    }
  }
  if (isAshAct(c)) {
    ashCancelAct(s, c);
    return;
  }
  if (isRenAct(c)) {
    renCancelAct(s, c);
    return;
  }
  if (isSeraAct(c)) {
    seraCancelAct(s, c);
    return;
  }
  if (isSoraAct(c)) {
    soraCancelAct(s, c);
    return;
  }
  if (isVexFormAct(c)) {
    vexFormCancelAct(s, c);
    return;
  }
  if (c.act === 'celestial_lance' && !c.released)
    s.player.beamCooldown = Math.max(s.player.beamCooldown, SORA.e.cooldown * SORA.e.cancelCooldown * s.mods.beamCd);
  if (c.act === 'zero_horizon' && s.hx.orbPhase !== 'converge') {
    s.hx.orbs = [];
    s.hx.orbPhase = 'none';
  }
  emit(s, 'cast_cancel', s.player.x, s.player.y);
  s.hx.act = null;
}
/** A hit interrupts only an unreleased Lance charge; every other move is committed. */
export function interruptHero(s: GameState) {
  const c = s.hx.act;
  {
    const rc = combatOf(s.hero);
    if (rc) {
      if (c && rc.interrupt?.(s, c)) cancelHero(s);
      return;
    }
  }
  if (
    c &&
    ((c.act === 'celestial_lance' && !c.released) ||
      (c.act === 'nova_fist' && !c.released) ||
      (c.act === 'eclipse_fang' && !c.released) ||
      (c.act === 'astral_devastation' && !c.released) ||
      (c.act === 'astral_rebirth' && !c.released) ||
      ((c.act === 'abyssal_fang' || c.act === 'event_horizon') && !c.released))
  )
    cancelHero(s);
}
/** Hard reset used by the transformation reveal: nothing of the old move may leak into the cinematic. */
export function clearHero(s: GameState) {
  clearMasteryTransient(s);
  combatOf(s.hero)?.clear?.(s);
  s.hx.act = null;
  s.hx.brands = [];
  s.hx.traces = [];
  s.hx.sf = [];
  s.hx.vf = [];
  s.hx.bolts = [];
  s.hx.orbs = [];
  s.hx.orbPhase = 'none';
  s.hx.pending = [];
  s.hx.arcs = [];
  s.hx.rings = [];
}
