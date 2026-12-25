/** Ren's base form: Crimson Break, Blood Rush and Bloodstar. */
import type { GameState, HeroCast, Enemy } from './GameState';
import { driveGain, nearest, alive, push, faceOf, emit, pathClear, aimDir, newCast, pickGround } from './heroCast';
import { renFuryAuto } from './RenCombat';
import { normalize, clamp, easeOut } from '../core/Math';
import { REN, ASCEND } from '../content/heroKits';
import { damageEnemy } from './damage';
import { strikeHand } from './Strike';
import { freeAim } from './aim';
import { slideMove } from './CollisionSystem';

export const inForm = (s: GameState) => s.player.form >= 1;
/** Damage multiplier of the transformed state (Ascendant / Sovereign). */
export const formMul = (s: GameState, base: number) => (inForm(s) ? base * s.mods.formPower : 1);
export const feedConductor = (s: GameState) => {
  if (s.mods.beamDrive > 0) driveGain(s, s.mods.beamDrive);
};
export const ring = (
  s: GameState,
  kind: 'slam' | 'ring' | 'rebound' | 'horizon' | 'rush',
  x: number,
  y: number,
  r: number,
  dur: number,
) => {
  s.hx.rings.push({ id: s.nextId++, x, y, r, t: 0, dur, kind });
  if (s.hx.rings.length > 24) s.hx.rings.shift();
};
export const arc = (s: GameState, x0: number, y0: number, x1: number, y1: number, dur = 0.22) => {
  s.hx.arcs.push({ id: s.nextId++, x0, y0, x1, y1, t: 0, dur });
  if (s.hx.arcs.length > 24) s.hx.arcs.shift();
};
export function renAuto(s: GameState) {
  if (inForm(s)) {
    renFuryAuto(s);
    return;
  } // B26: Crimson Ascendant has its own four-beat Crimson Fury
  const p = s.player,
    form = inForm(s),
    period = Math.max(0.16, p.attackPeriod * (form ? 0.78 : 1));
  const tgt = nearest(s, p.attackRange);
  if (!tgt) {
    p.attackClock = 0;
    return;
  } // melee waits for someone in reach instead of wasting the swing
  p.attackClock += period;
  const dir = normalize(tgt.x - p.x, tgt.y - p.y),
    step = s.hx.autoStep++ % REN.auto.step,
    fin = step === REN.auto.step - 1;
  const cos = Math.cos(((form ? REN.auto.arcDeg + 12 : REN.auto.arcDeg) * Math.PI) / 180);
  const cands = s.enemies
    .filter(e => {
      if (!alive(e)) return false;
      const dx = e.x - p.x,
        dy = e.y - p.y,
        d = Math.hypot(dx, dy);
      return d <= p.attackRange + e.radius && (d < 1 || (dx * dir.x + dy * dir.y) / d >= cos);
    })
    .sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2))
    .slice(0, p.targets + (form ? 1 : 0));
  const dmg = p.attackDamage * formMul(s, form ? ASCEND.ren.autoMul : 1) * (fin ? REN.auto.finisherMul : 1);
  let hits = 0;
  for (const e of cands) {
    damageEnemy(s, e, dmg);
    hits++;
    if (fin) push(s, e, e.x - p.x, e.y - p.y, REN.auto.finisherPush / 4, 0.2);
    driveGain(s, fin ? 2.4 : 1.4);
  }
  s.hx.strike = { x: dir.x, y: dir.y, t: s.time, step, hand: strikeHand(faceOf(dir.x, dir.y), dir.x, dir.y, step) };
  emit(
    s,
    fin ? 'auto_finisher' : 'auto_hit',
    hits > 0 ? tgt.x - dir.x * tgt.radius * 0.4 : p.x + dir.x * 34,
    hits > 0 ? tgt.y - dir.y * tgt.radius * 0.4 : p.y + dir.y * 34,
    hits,
  ); // the strike mark sits on the foe that was hit, not on the fighter
}
export function updateCrimsonBreak(s: GameState, c: HeroCast, before: number) {
  const p = s.player,
    form = c.form === 1,
    beats = form ? REN.q.formBeats : REN.q.beats,
    gap = form ? REN.q.formGap : REN.q.gap;
  const due = Math.min(beats, Math.floor((c.t - 0.06) / gap + 1e-9) + 1);
  while (c.beats < due && c.t >= 0.06 - 1e-9) {
    const i = c.beats++,
      last = i === beats - 1;
    // the beats re-aim at the nearest enemy in front so a moving Ren still connects; the committed facing is the cast's
    const dir = s.hx.moving && !freeAim(s) ? normalize(p.aimX, p.aimY) : { x: c.dirX, y: c.dirY };
    const reach = p.qRadius * (form ? REN.q.formReach : 1),
      cos = Math.cos((REN.q.arcDeg * Math.PI) / 180),
      dmg = p.qDamage * REN.q.beatMul * (last ? REN.q.finisherMul : 1) * formMul(s, form ? 1.15 : 1);
    let hits = 0;
    for (const e of s.enemies) {
      if (!alive(e)) continue;
      const dx = e.x - p.x,
        dy = e.y - p.y,
        d = Math.hypot(dx, dy);
      if (d > reach + e.radius) continue;
      if (d > 1 && (dx * dir.x + dy * dir.y) / d < cos) continue;
      if (!damageEnemy(s, e, dmg)) {
        push(s, e, dx || dir.x, dy || dir.y, last ? 26 : 8, last ? 0.45 : 0.1);
      }
      hits++;
      driveGain(s, 0.9);
    }
    if (last && form) {
      // Ascendant: the closing beat throws a crimson line down the lane
      for (const e of s.enemies) {
        if (!alive(e)) continue;
        const dx = e.x - p.x,
          dy = e.y - p.y,
          along = dx * dir.x + dy * dir.y;
        if (along < reach || along > reach + 170 || Math.abs(dx * -dir.y + dy * dir.x) > 44 + e.radius) continue;
        damageEnemy(s, e, dmg * 0.8);
        hits++;
      }
    }
    if (!s.hx.moving) slideMove(p, dir.x * REN.q.step * 10, dir.y * REN.q.step * 10, 0.1); // a planted combination still steps into the crowd
    c.dirX = dir.x;
    c.dirY = dir.y;
    c.face = faceOf(dir.x, dir.y);
    emit(s, 'hero_q_beat', p.x + dir.x * 56, p.y + dir.y * 40, (i << 8) | (last ? 128 : 0) | Math.min(hits, 127));
  }
  if (before < c.dur && c.t >= c.dur - 1e-9) emit(s, 'hero_q_end', p.x, p.y);
}
/** Meteor Rush plan: chain of nearest unvisited enemies, each reachable by a wall-free straight line. Fixed at the press, so the route is predictable. */
export function planRush(s: GameState, count: number): { x: number; y: number; id: number }[] {
  const p = s.player,
    hops: { x: number; y: number; id: number }[] = [],
    seen = new Set<number>();
  let cx = p.x,
    cy = p.y,
    reach: number = REN.e.seek;
  for (let i = 0; i < count; i++) {
    let best: Enemy | null = null,
      bd = reach * reach;
    for (const e of s.enemies) {
      if (!alive(e) || seen.has(e.id)) continue;
      const d = (e.x - cx) ** 2 + (e.y - cy) ** 2;
      if (d < bd && pathClear(cx, cy, e.x, e.y, p.radius * 0.6)) {
        bd = d;
        best = e;
      }
    }
    if (!best) break;
    seen.add(best.id);
    hops.push({ x: best.x, y: best.y, id: best.id });
    cx = best.x;
    cy = best.y;
    reach = REN.e.chain;
  }
  return hops;
}
export function startRush(s: GameState): boolean {
  const p = s.player,
    form = inForm(s),
    hops = planRush(s, (form ? REN.e.formHops : REN.e.hops) + s.mods.beamLinger);
  const dir = hops.length ? normalize(hops[0].x - p.x, hops[0].y - p.y) : aimDir(s, 0);
  const c = newCast(s, 'meteor_rush', dir, 0);
  p.beamCooldown = REN.e.cooldown * s.mods.beamCd;
  if (hops.length) c.hops = hops;
  else {
    let r: number = REN.e.fallback;
    while (r > 0 && !pathClear(p.x, p.y, p.x + dir.x * r, p.y + dir.y * r, p.radius * 0.6)) r -= 14;
    c.hops = [{ x: p.x + dir.x * Math.max(r, 40), y: p.y + dir.y * Math.max(r, 40), id: 0 }];
  }
  c.dur = c.hops.length * (REN.e.hopTime + REN.e.strikeTime) + REN.e.recover;
  c.sx = p.x;
  c.sy = p.y;
  s.hx.act = c;
  p.invulnerable = Math.max(p.invulnerable, 0.3);
  emit(s, 'rush_start', p.x, p.y, c.hops.length);
  beginHop(s, c);
  return true;
}
export function beginHop(s: GameState, c: HeroCast) {
  const p = s.player,
    h = c.hops[c.hop];
  c.sx = p.x;
  c.sy = p.y;
  c.hopT = 0;
  if (h.id) {
    const e = s.enemies.find(en => en.id === h.id && alive(en));
    if (e) {
      h.x = e.x;
      h.y = e.y;
    }
  }
  const d = normalize(h.x - p.x, h.y - p.y);
  if (d.x || d.y) {
    c.dirX = d.x;
    c.dirY = d.y;
    c.face = faceOf(d.x, d.y);
  }
  if (h.id) {
    const stop = (s.enemies.find(en => en.id === h.id)?.radius ?? 16) + p.radius + REN.e.arrival;
    c.tx = h.x - d.x * stop;
    c.ty = h.y - d.y * stop;
  } else {
    c.tx = h.x;
    c.ty = h.y;
  }
  emit(s, 'rush_hop', p.x, p.y, c.hop);
}
export function rushStrike(s: GameState, c: HeroCast) {
  const p = s.player,
    form = c.form === 1,
    h = c.hops[c.hop],
    r = (h.id ? REN.e.blast : REN.e.fallbackBlast) * s.mods.beamWidth * (form ? REN.e.formBlast : 1),
    dmg = (h.id ? REN.e.damage : REN.e.fallbackDamage) * s.mods.beamDamage * formMul(s, form ? 1.15 : 1);
  const bx = h.id ? h.x : p.x + c.dirX * 30,
    by = h.id ? h.y : p.y + c.dirY * 30;
  let hits = 0;
  for (const e of s.enemies) {
    if (!alive(e)) continue;
    const dx = e.x - bx,
      dy = e.y - by,
      d = Math.hypot(dx, dy);
    if (d > r + e.radius) continue;
    const fall = 1 - 0.4 * clamp(d / r, 0, 1);
    if (!damageEnemy(s, e, dmg * fall, { area: true })) push(s, e, dx, dy, 18 * fall, 0.35);
    hits++;
    feedConductor(s);
  }
  if (form && c.hop > 0) {
    // Ascendant: the route itself burns (enemies on the line between two strikes)
    const a = c.hops[c.hop - 1],
      x0 = a.x,
      y0 = a.y,
      x1 = h.x,
      y1 = h.y,
      L = Math.hypot(x1 - x0, y1 - y0) || 1;
    for (const e of s.enemies) {
      if (!alive(e) || e.id === h.id) continue;
      const u = clamp(((e.x - x0) * (x1 - x0) + (e.y - y0) * (y1 - y0)) / (L * L), 0, 1),
        px = x0 + (x1 - x0) * u,
        py = y0 + (y1 - y0) * u;
      if (Math.hypot(e.x - px, e.y - py) <= 34 + e.radius) {
        damageEnemy(s, e, dmg * 0.4, { area: true });
        hits++;
      }
    }
    arc(s, x0, y0, x1, y1, 0.3);
  }
  ring(s, 'rush', bx, by, r, 0.32);
  emit(s, 'rush_strike', bx, by, hits);
}
export function updateRush(s: GameState, c: HeroCast, dt: number) {
  const p = s.player,
    per = REN.e.hopTime + REN.e.strikeTime;
  if (c.hop >= c.hops.length) return;
  c.hopT += dt;
  p.invulnerable = Math.max(p.invulnerable, 0.12);
  if (c.hopT <= REN.e.hopTime + 1e-9) {
    const u = easeOut(c.hopT / REN.e.hopTime),
      wx = c.sx + (c.tx - c.sx) * u,
      wy = c.sy + (c.ty - c.sy) * u;
    if (dt > 0) slideMove(p, (wx - p.x) / dt, (wy - p.y) / dt, dt);
  } else if (c.pulses < c.hop + 1) {
    c.pulses = c.hop + 1;
    rushStrike(s, c);
  }
  if (c.hopT >= per - 1e-9) {
    c.hop++;
    if (c.hop < c.hops.length) beginHop(s, c);
    else {
      c.len = c.t + REN.e.recover;
      emit(s, 'rush_end', p.x, p.y);
    }
  }
}
export function startBloodstar(s: GameState): boolean {
  const p = s.player,
    tg = pickGround(s, REN.r.range, REN.r.defaultRange, 130, REN.base.radius),
    dir = normalize(tg.x - p.x, tg.y - p.y);
  const c = newCast(s, 'bloodstar', dir.x || dir.y ? dir : normalize(p.aimX, p.aimY), REN.r.windup + REN.r.flight + REN.r.recover);
  p.sphereCooldown = REN.r.cooldown * s.mods.sphereCd;
  c.tx = tg.x;
  c.ty = tg.y;
  c.sx = p.x;
  c.sy = p.y;
  s.hx.act = c;
  emit(s, 'bloodstar_crouch', p.x, p.y);
  return true;
}
export function slam(s: GameState, c: HeroCast) {
  const p = s.player,
    form = c.form === 1,
    R = REN.r.radius * s.mods.sphereRadius,
    dmg = REN.r.damage * s.mods.sphereDamage * formMul(s, form ? REN.r.formDamage : 1);
  let hits = 0;
  for (const e of s.enemies) {
    if (!alive(e)) continue;
    const dx = e.x - p.x,
      dy = e.y - p.y,
      d = Math.hypot(dx, dy);
    if (d > R + e.radius) continue;
    const fall = 1 - (1 - REN.r.edgeFalloff) * clamp(d / R, 0, 1);
    if (!damageEnemy(s, e, dmg * fall, { area: true })) push(s, e, dx || 0.01, dy || 0.01, (REN.r.push * fall) / 4, REN.r.stagger * fall);
    hits++;
  }
  ring(s, 'slam', p.x, p.y, R, 0.5);
  emit(s, 'bloodstar_slam', p.x, p.y, hits);
  s.hx.pending.push({
    at: s.hx.t + REN.r.ringAt,
    x: p.x,
    y: p.y,
    radius: R * REN.r.ring,
    damage: dmg * REN.r.ringDamage,
    push: 0,
    kind: 'ring',
  });
  if (form)
    s.hx.pending.push({
      at: s.hx.t + REN.r.reboundAt,
      x: p.x,
      y: p.y,
      radius: R * REN.r.formRebound,
      damage: dmg * REN.r.reboundDamage,
      push: 140,
      kind: 'rebound',
    });
  if (s.mods.sphereEcho > 0)
    s.hx.pending.push({
      at: s.hx.t + 0.9,
      x: p.x,
      y: p.y,
      radius: R * (s.mods.sphereEcho === 2 ? 1 : 0.85),
      damage: dmg * (s.mods.sphereEcho === 2 ? 1 : 0.5),
      push: 90,
      kind: 'ring',
    });
}
export function updateBloodstar(s: GameState, c: HeroCast, dt: number, before: number) {
  const p = s.player,
    fl0 = REN.r.windup,
    fl1 = REN.r.windup + REN.r.flight;
  if (c.t >= fl0 && before < fl0) emit(s, 'bloodstar_leap', p.x, p.y);
  if (c.t >= fl0 && c.t < fl1 + 1e-9) {
    p.invulnerable = Math.max(p.invulnerable, 0.12);
    const u = easeOut((c.t - fl0) / REN.r.flight),
      wx = c.sx + (c.tx - c.sx) * u,
      wy = c.sy + (c.ty - c.sy) * u;
    if (dt > 0) slideMove(p, (wx - p.x) / dt, (wy - p.y) / dt, dt);
  }
  if (!c.released && c.t >= fl1 - 1e-9) {
    c.released = true;
    slam(s, c);
  }
  if (before < c.dur && c.t >= c.dur - 1e-9) emit(s, 'bloodstar_end', p.x, p.y);
}
