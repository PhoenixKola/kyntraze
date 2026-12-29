/** Sora's base form: Azure Volley, the lance and the Horizon orbs. */
import type { GameState, HeroCast, Enemy, Orb } from './GameState';
import { seraAuto } from './SoraSeraph';
import { inForm, formMul, feedConductor, arc, ring } from './renBase';
import { soraBladeAuto } from './SoraCombat';
import { alive, hand, faceOf, emit, aimFromMuzzle, aimDir, newCast, densestOrbTarget } from './heroCast';
import { ASCEND, SORA } from '../content/heroKits';
import { normalize, clamp, easeOut, easeIn } from '../core/Math';
import { spawnBolt } from './heroBolts';
import { strikeHand } from './Strike';
import { blocked } from './CollisionSystem';
import { freeAim } from './aim';
import { damageEnemy } from './damage';

export function soraAuto(s: GameState) {
  if (s.player.form === 2) {
    seraAuto(s);
    return;
  } // B34: Eventide Seraph has its own Prism Feathers
  if (inForm(s)) {
    soraBladeAuto(s);
    return;
  } // B27: Azure Sovereign has its own four-beat Astral Blades
  const p = s.player,
    form = inForm(s),
    period = Math.max(0.16, p.attackPeriod * (form ? 0.8 : 1));
  const cands = s.enemies
    .filter(e => alive(e) && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (p.attackRange + e.radius) ** 2)
    .sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2));
  if (!cands.length) {
    p.attackClock = 0;
    return;
  }
  p.attackClock += period;
  const n = Math.min(cands.length, p.targets + (form ? 1 : 0)),
    dmg = p.attackDamage * formMul(s, form ? ASCEND.sora.autoMul : 1);
  for (let i = 0; i < n; i++) {
    const t = cands[i],
      dir = normalize(t.x - p.x, t.y - p.y),
      o = hand(s, dir.x, dir.y, SORA.auto.muzzle);
    spawnBolt(s, {
      x: o.x,
      y: o.y,
      dirX: dir.x,
      dirY: dir.y,
      speed: SORA.auto.speed,
      ttl: (p.attackRange + 60) / SORA.auto.speed + 0.12,
      damage: dmg,
      radius: SORA.auto.radius,
      kind: 'needle',
      pierce: form ? SORA.auto.formPierce : 0,
      homing: SORA.auto.homing,
      lock: t.id,
    });
    if (i === 0) {
      const st = s.hx.autoStep++ % 2;
      s.hx.strike = { x: dir.x, y: dir.y, t: s.time, step: st, hand: strikeHand(faceOf(dir.x, dir.y), dir.x, dir.y, st) };
    }
  }
  emit(s, 'needle_fire', p.x, p.y, n);
}
export const soraVolleyBolts = (s: GameState) =>
  (inForm(s) ? SORA.q.formBolts : SORA.q.bolts) + Math.max(0, Math.round((s.player.qRadius - SORA.base.qRadius) / 25));
export function updateAzureVolley(s: GameState, c: HeroCast) {
  const p = s.player,
    form = c.form === 1,
    n = soraVolleyBolts(s),
    spread = ((form ? SORA.q.formSpreadDeg : SORA.q.spreadDeg) * Math.PI) / 180;
  const due = c.t < SORA.q.windup ? 0 : Math.min(n, Math.floor(((c.t - SORA.q.windup) / SORA.q.burst) * n + 1e-9) + 1);
  const m0 = hand(s, c.dirX, c.dirY, 24),
    aim = aimFromMuzzle(s, m0.x, m0.y, SORA.base.attackRange + 40, { x: c.dirX, y: c.dirY }),
    base = Math.atan2(aim.y, aim.x),
    dmg = p.qDamage * SORA.q.boltMul * formMul(s, form ? 1.1 : 1);
  while (c.beats < due) {
    const k = c.beats++,
      u = n === 1 ? 0 : k / (n - 1) - 0.5,
      a = base + u * spread,
      row = form && k % 2 ? 0.94 : 1,
      o = hand(s, Math.cos(a), Math.sin(a), 24);
    spawnBolt(s, {
      x: o.x,
      y: o.y,
      dirX: Math.cos(a),
      dirY: Math.sin(a),
      speed: SORA.q.speed * row,
      ttl: SORA.q.ttl,
      damage: dmg,
      radius: SORA.q.radius,
      kind: 'volley',
      pierce: SORA.q.pierce,
      homing: form ? SORA.q.formHoming : SORA.q.homing,
    });
    if (k === 0) emit(s, 'volley_fire', o.x, o.y, n);
  }
}
/* ---- Sora's Celestial Lance */
export function startLance(s: GameState): boolean {
  const p = s.player,
    dir = aimDir(s, SORA.e.length[0] + 200);
  const c = newCast(s, 'celestial_lance', dir, SORA.e.maxCharge + SORA.e.fire + SORA.e.recover);
  s.hx.act = c;
  emit(s, 'lance_charge', p.x, p.y);
  return true;
}
export const lanceTier = (charge: number, form: boolean) => {
  let t = 0;
  for (let i = 0; i < SORA.e.tiers.length; i++) if (charge >= SORA.e.tiers[i] - 1e-9) t = i;
  return Math.min(2, t + (form ? SORA.e.formTierBoost : 0));
};
export const lanceHalfWidth = (s: GameState, tier: number, form: boolean) =>
  SORA.e.halfWidth[tier] * s.mods.beamWidth * (form ? SORA.e.formWidth : 1);
export function lanceRay(x: number, y: number, dx: number, dy: number, max: number): number {
  for (let d = 0; d <= max; d += 8) if (blocked(x + dx * d, y + dy * d, 0)) return Math.max(0, d - 8);
  return max;
}
export function lanceFire(s: GameState, c: HeroCast) {
  const p = s.player,
    form = c.form === 1,
    tier = lanceTier(c.charge, form),
    pre = hand(s, c.dirX, c.dirY, 26, 'lance'),
    dir = freeAim(s) ?? aimFromMuzzle(s, pre.x, pre.y, SORA.e.length[tier], aimDir(s, SORA.e.length[tier]));
  c.dirX = dir.x;
  c.dirY = dir.y;
  c.face = faceOf(dir.x, dir.y);
  c.tier = tier;
  c.released = true;
  c.t = SORA.e.maxCharge;
  c.dur = c.t + SORA.e.fire + SORA.e.recover;
  const o = hand(s, dir.x, dir.y, 26, 'lance');
  c.sx = o.x;
  c.sy = o.y;
  c.len = lanceRay(o.x, o.y, dir.x, dir.y, SORA.e.length[tier]);
  p.beamCooldown = SORA.e.cooldown * s.mods.beamCd;
  emit(s, 'lance_fire', o.x, o.y, tier);
  lancePulse(s, c, 1);
}
export function lancePulse(s: GameState, c: HeroCast, scale: number) {
  const form = c.form === 1,
    hw = lanceHalfWidth(s, c.tier, form),
    dmg = SORA.e.damage[c.tier] * s.mods.beamDamage * formMul(s, form ? 1.12 : 1) * scale;
  let hits = 0;
  const lane: Enemy[] = [];
  for (const e of s.enemies) {
    if (!alive(e)) continue;
    const ex = e.x - c.sx,
      ey = e.y - c.sy,
      along = ex * c.dirX + ey * c.dirY;
    if (along < -e.radius || along > c.len + e.radius) continue;
    if (Math.abs(ex * -c.dirY + ey * c.dirX) > hw + e.radius) continue;
    lane.push(e);
  }
  for (const e of lane) {
    damageEnemy(s, e, dmg);
    hits++;
    feedConductor(s);
  }
  if (form && c.pulses === 0) {
    // Sovereign: blue-white arcs leap to enemies beside the beam, and a flare detonates at its tip
    let n = 0;
    for (const e of s.enemies) {
      if (!alive(e) || lane.includes(e) || n >= SORA.e.formArcs) continue;
      const ex = e.x - c.sx,
        ey = e.y - c.sy,
        along = clamp(ex * c.dirX + ey * c.dirY, 0, c.len),
        px = c.sx + c.dirX * along,
        py = c.sy + c.dirY * along;
      if (Math.hypot(e.x - px, e.y - py) <= SORA.e.formArcRange + e.radius) {
        damageEnemy(s, e, dmg * 0.6, { area: true });
        arc(s, px, py, e.x, e.y);
        n++;
        hits++;
      }
    }
    const tx = c.sx + c.dirX * c.len,
      ty = c.sy + c.dirY * c.len;
    for (const e of s.enemies)
      if (alive(e) && Math.hypot(e.x - tx, e.y - ty) <= SORA.e.formFlare + e.radius) {
        damageEnemy(s, e, dmg * 0.5, { area: true });
        hits++;
      }
    ring(s, 'horizon', tx, ty, SORA.e.formFlare, 0.35);
  }
  c.pulses++;
  emit(s, 'lance_pulse', c.sx + c.dirX * c.len, c.sy + c.dirY * c.len, hits);
}
export function updateLance(s: GameState, c: HeroCast, dt: number) {
  if (!c.released) {
    const before = c.charge;
    c.charge = Math.min(SORA.e.maxCharge, c.charge + dt);
    const d = freeAim(s);
    if (d) {
      c.dirX = d.x;
      c.dirY = d.y;
      c.face = faceOf(d.x, d.y);
    } else {
      const a = aimDir(s, 560);
      c.dirX = a.x;
      c.dirY = a.y;
      c.face = faceOf(a.x, a.y);
    }
    for (let i = 1; i < SORA.e.tiers.length; i++)
      if (before < SORA.e.tiers[i] && c.charge >= SORA.e.tiers[i]) emit(s, 'lance_tier', s.player.x, s.player.y, i);
    c.t = c.charge; // charging is not on the cast clock: it holds until release or the cap
    if ((!s.eHeld && c.charge >= SORA.e.minCharge) || c.charge >= SORA.e.maxCharge - 1e-9) lanceFire(s, c);
    return;
  }
  const tf = c.t - SORA.e.maxCharge,
    extra = 1 + s.mods.beamLinger,
    every = SORA.e.fire / extra;
  while (c.pulses < 1 + extra && tf >= c.pulses * every - 1e-9) lancePulse(s, c, 0.5);
}
/* ---- Sora's Zero Horizon */
export function startHorizon(s: GameState): boolean {
  const p = s.player,
    form = inForm(s),
    n = form ? SORA.r.formOrbs : SORA.r.orbs,
    dir = aimDir(s, SORA.r.range);
  const c = newCast(s, 'zero_horizon', dir, SORA.r.summon + (form ? SORA.r.formOrbit : SORA.r.orbit) + SORA.r.recover);
  p.sphereCooldown = SORA.r.cooldown * s.mods.sphereCd;
  s.hx.act = c;
  s.hx.orbs = Array.from(
    { length: n },
    (_, i): Orb => ({ id: s.nextId++, a: (i / n) * Math.PI * 2, x: p.x, y: p.y, tx: p.x, ty: p.y, fx: p.x, fy: p.y }),
  );
  s.hx.orbPhase = 'summon';
  s.hx.orbT = 0;
  s.hx.orbForm = p.form;
  s.hx.orbRadius = SORA.r.radius * s.mods.sphereRadius;
  s.hx.orbDamage = SORA.r.damage * s.mods.sphereDamage * formMul(s, form ? SORA.r.formDamage : 1);
  emit(s, 'horizon_summon', p.x, p.y, n);
  return true;
}
export function assignOrbTargets(s: GameState) {
  const p = s.player,
    orbs = s.hx.orbs,
    R = s.hx.orbRadius;
  const cands = s.enemies.filter(e => alive(e) && Math.hypot(e.x - p.x, e.y - p.y) <= SORA.r.range);
  const pts: { x: number; y: number; w: number }[] = [];
  const scored = cands
    .map(e => ({ e, n: cands.filter(o => Math.hypot(o.x - e.x, o.y - e.y) <= R).length }))
    .sort((a, b) => b.n - a.n || Math.hypot(a.e.x - p.x, a.e.y - p.y) - Math.hypot(b.e.x - p.x, b.e.y - p.y));
  for (const { e } of scored) {
    if (pts.length >= orbs.length) break;
    if (pts.every(q => Math.hypot(q.x - e.x, q.y - e.y) >= R * 0.8)) pts.push({ x: e.x, y: e.y, w: 1 });
  }
  const dir = s.hx.act ? { x: s.hx.act.dirX, y: s.hx.act.dirY } : normalize(p.aimX, p.aimY);
  if (!pts.length) {
    const cx = p.x + dir.x * 190,
      cy = p.y + dir.y * 190;
    pts.push({ x: cx, y: cy, w: 1 });
  }
  orbs.forEach((o, i) => {
    const t = pts[i % pts.length],
      extra = Math.floor(i / pts.length),
      ang = extra * 2.399 + i; // surplus orbs ring the same target so they never stack exactly
    o.fx = o.x;
    o.fy = o.y;
    const off = extra ? R * 0.55 : 0;
    o.tx = t.x + Math.cos(ang) * off;
    o.ty = t.y + Math.sin(ang) * off;
  });
}
export function detonateOrbs(s: GameState, scale: number) {
  const h = s.hx,
    R = h.orbRadius;
  let hits = 0;
  const cx = h.orbs.reduce((a, o) => a + o.tx, 0) / Math.max(1, h.orbs.length),
    cy = h.orbs.reduce((a, o) => a + o.ty, 0) / Math.max(1, h.orbs.length);
  if (s.b22.legendary.includes('zero_convergence') && h.orbs.length) {
    // B22 Zero Convergence: one precision blast at the densest convergence point instead of scattered bursts
    const { cx: bx, cy: by } = densestOrbTarget(s);
    for (const e of s.enemies) {
      if (!alive(e)) continue;
      const d = Math.hypot(e.x - bx, e.y - by);
      if (d > R * 1.3 + e.radius) continue;
      damageEnemy(s, e, h.orbDamage * Math.min(4, h.orbs.length * 0.6) * scale * (1 - 0.3 * clamp(d / (R * 1.3), 0, 1)), {
        area: true,
        src: 'r',
      });
      hits++;
    }
    ring(s, 'horizon', bx, by, R * 1.3, 0.5);
    emit(s, 'horizon_burst', bx, by, hits);
    return { cx: bx, cy: by };
  }
  for (const o of h.orbs) {
    for (const e of s.enemies) {
      if (!alive(e)) continue;
      const dx = e.x - o.tx,
        dy = e.y - o.ty,
        d = Math.hypot(dx, dy);
      if (d > R + e.radius) continue;
      const fall = 1 - 0.4 * clamp(d / R, 0, 1);
      damageEnemy(s, e, h.orbDamage * fall * scale, { area: true, src: 'r' });
      hits++;
    }
    ring(s, 'horizon', o.tx, o.ty, R, 0.4);
  }
  emit(s, 'horizon_burst', cx, cy, hits);
  return { cx, cy };
}
export function updateOrbs(s: GameState, dt: number) {
  const h = s.hx;
  if (h.orbPhase === 'none') return;
  const p = s.player,
    form = h.orbForm === 1,
    orbit = form ? SORA.r.formOrbit : SORA.r.orbit;
  h.orbT += dt;
  if (h.orbPhase === 'summon' || h.orbPhase === 'orbit') {
    const spin = h.orbT * (form ? 7 : 5.5),
      k = h.orbPhase === 'summon' ? easeOut(h.orbT / SORA.r.summon) : 1,
      R = SORA.r.orbitRadius * (0.35 + 0.65 * k);
    h.orbs.forEach(o => {
      const a = o.a + spin;
      o.x = p.x + Math.cos(a) * R;
      o.y = p.y + Math.sin(a) * R * 0.72 - 10;
    });
    if (h.orbPhase === 'summon' && h.orbT >= SORA.r.summon) h.orbPhase = 'orbit';
    if (h.orbPhase === 'orbit' && h.orbT >= SORA.r.summon + orbit) {
      assignOrbTargets(s);
      h.orbPhase = 'converge';
      h.orbT = 0;
      emit(s, 'horizon_converge', p.x, p.y, h.orbs.length);
    }
  } else if (h.orbPhase === 'converge') {
    const u = easeIn(h.orbT / SORA.r.travel);
    for (const o of h.orbs) {
      o.x = o.fx + (o.tx - o.fx) * u;
      o.y = o.fy + (o.ty - o.fy) * u;
    }
    if (h.orbT >= SORA.r.travel - 1e-9) {
      const { cx, cy } = detonateOrbs(s, 1);
      if (form)
        h.pending.push({
          at: h.t + 0.18,
          x: cx,
          y: cy,
          radius: SORA.r.formRing,
          damage: h.orbDamage * SORA.r.formRingDamage,
          push: 0,
          kind: 'horizon',
        });
      if (s.mods.sphereEcho > 0) {
        const echo = s.mods.sphereEcho === 2 ? 1 : 0.5;
        h.pending.push({ at: h.t + 0.6, x: cx, y: cy, radius: -1, damage: echo, push: 0, kind: 'horizon' });
      } // radius -1 = repeat the orb detonations at `damage` x strength
      h.orbPhase = 'none';
      emit(s, 'horizon_end', cx, cy);
      h.echoOrbs = h.orbs.map(o => ({ ...o }));
      h.orbs = [];
    }
  }
}
