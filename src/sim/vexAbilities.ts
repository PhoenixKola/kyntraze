/** Vex's basic attacks, Q, E and R in both forms. */
import type { GameState, VexField, HeroCast, Enemy } from './GameState';
import { VEX_OD, VEX1_AUTO, VEX2_AUTO, VEX1_Q, VEX2_Q, VEX1_E, VEX2_E, VEX1_R, VEX2_R } from '../content/vexCombat';
import { nearest, push, pathClear, aimDir, newCast } from './heroCast';
import { normalize } from '../core/Math';
import { faceOf } from './bodyPoints';
import { strikeHand } from './Strike';
import { ASCEND, VEX } from '../content/heroKits';
import {
  alive,
  byDistId,
  fixed,
  emit,
  addField,
  coolMul,
  fields,
  areaHit,
  threatEvidence,
  legend,
  ringFx,
  type Slot,
  segDist,
  freePoint,
} from './vexShared';
import { damageEnemy } from './damage';
import { bump, b22Emit } from '../b22/state';
import { blocked, slideMove } from './CollisionSystem';
import { threatened, detonateSeal } from './VexSystem';
import { isBoss } from '../content/enemies';

export const odBit = (s: GameState) => (s.player.odT > 0 ? VEX_OD.bit : 0);
export const fm = (s: GameState) => s.mods.formPower;
export const has = (s: GameState, id: string) => (s.b22.branches as string[]).includes(id);
export const marked = (s: GameState, id: number) => s.b22.marks.some(m => m.enemy === id && m.src === 'seal');
export function riftAuto(s: GameState) {
  const p = s.player,
    A = VEX1_AUTO;
  const tgt = nearest(s, A.reach + 20);
  if (!tgt || Math.hypot(tgt.x - p.x, tgt.y - p.y) - tgt.radius > A.reach) {
    p.attackClock = 0;
    return;
  } // short and medium reach only: nobody in range = no swing
  p.attackClock += Math.max(0.16, p.attackPeriod * A.period * (p.odT > 0 ? VEX_OD.periodMul : 1));
  const step = s.hx.autoStep++ % A.beats.length,
    beat = A.beats[step],
    fin = step === A.beats.length - 1;
  const dir = normalize(tgt.x - p.x, tgt.y - p.y),
    face = faceOf(dir.x, dir.y),
    hnd = strikeHand(face, dir.x, dir.y, step),
    cos = Math.cos(((beat.arc / 2) * Math.PI) / 180);
  let dmg = p.attackDamage * ASCEND.vex.autoMul[0] * fm(s) * beat.mul;
  if (fin && s.b22.vex.requiem > 0) {
    dmg *= 1.5;
    s.b22.vex.requiem = 0;
  }
  const cands = s.enemies
    .filter(e => {
      if (!alive(e)) return false;
      const dx = e.x - p.x,
        dy = e.y - p.y,
        d = Math.hypot(dx, dy);
      return d - e.radius <= A.reach && (d < 1 || (dx * dir.x + dy * dir.y) / d >= cos);
    })
    .sort(byDistId(p.x, p.y))
    .slice(0, p.targets + (fin ? A.sweepCap : 1));
  let hits = 0;
  for (const e of cands) {
    const mk = marked(s, e.id),
      d = dmg * (mk ? VEX.auto.markMul : 1); // the mark bonus only where the target really carries a mark
    const m = mk ? s.b22.marks.find(x => x.enemy === e.id && x.src === 'seal') : undefined;
    if (m) m.power += d;
    damageEnemy(s, e, d, { area: true });
    hits++;
    if (fin && !fixed(e)) push(s, e, e.x - p.x, e.y - p.y, A.finisherPush / 4, 0.18);
  }
  s.hx.strike = { x: dir.x, y: dir.y, t: s.time, step, hand: hnd };
  /** n: beat (bits 0-1), form bits 2-3, finisher 32, right hand 64, hits from bit 8, Overdrive bit */
  emit(
    s,
    'vex_auto',
    p.x + dir.x * 40,
    p.y + dir.y * 40,
    step | (1 << 2) | (fin ? 32 : 0) | (hnd === 'right' ? 64 : 0) | (Math.min(hits, 63) << 8) | odBit(s),
    tgt.x,
    tgt.y,
  );
}
export function voidAuto(s: GameState) {
  const p = s.player,
    A = VEX2_AUTO;
  const cands = s.enemies
    .filter(
      e => alive(e) && !e.part && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (A.range + e.radius) ** 2 && pathClear(p.x, p.y, e.x, e.y, 4),
    )
    .sort(byDistId(p.x, p.y)); // no cut through walls
  if (!cands.length) {
    p.attackClock = 0;
    return;
  }
  p.attackClock += Math.max(0.16, p.attackPeriod * A.period * (p.odT > 0 ? VEX_OD.periodMul : 1));
  const step = s.hx.autoStep++ % A.beats.length,
    beat = A.beats[step],
    fin = step === A.beats.length - 1,
    tgt = cands[0],
    dir = normalize(tgt.x - p.x, tgt.y - p.y),
    hnd = strikeHand(faceOf(dir.x, dir.y), dir.x, dir.y, step);
  const pts =
    beat.kind === 'single' || beat.kind === 'angle' ? [tgt] : beat.kind === 'double' ? [tgt, cands[1] ?? tgt] : cands.slice(0, A.cap);
  let dmg = (p.attackDamage * ASCEND.vex.autoMul[1] * fm(s) * beat.mul) / pts.length;
  if (fin && s.b22.vex.requiem > 0) {
    dmg *= 1.5;
    s.b22.vex.requiem = 0;
  }
  addField(s, 'judg', {
    x: p.x,
    y: p.y,
    dmg,
    form: 2,
    od: p.odT > 0 ? 1 : 0,
    tier: step,
    r: A.cutR,
    d: pts.flatMap(e => [e.x, e.y, e.id]),
  }); // committed points and ids: the cut lands there after the delay or fizzles
  s.hx.strike = { x: dir.x, y: dir.y, t: s.time, step, hand: hnd };
  emit(
    s,
    'vex_auto',
    p.x + dir.x * 30,
    p.y + dir.y * 30,
    step | (2 << 2) | (fin ? 32 : 0) | (hnd === 'right' ? 64 : 0) | (Math.min(pts.length, 63) << 8) | odBit(s),
    tgt.x,
    tgt.y,
  );
}
export function updateJudg(s: GameState, f: VexField, dt: number): boolean {
  f.t += dt;
  if (f.t < VEX2_AUTO.delay) return false;
  for (let i = 0; i + 2 < f.d.length; i += 3) {
    const x = f.d[i],
      y = f.d[i + 1],
      e = s.enemies.find(q => q.id === f.d[i + 2] && alive(q)),
      ok = !!e && (e.x - x) ** 2 + (e.y - y) ** 2 <= (f.r + e.radius) ** 2; // a target that left the committed point is missed
    if (ok && e) damageEnemy(s, e, f.dmg * (marked(s, e.id) ? VEX.auto.markMul : 1), { area: true, src: 'auto' });
    emit(s, 'vex_judg_cut', x, y, (ok ? 1 : 0) | (f.tier << 1) | (f.od ? VEX_OD.bit : 0));
  }
  return true;
}
export const perfectScale = (s: GameState) => (has(s, 'reversal_guard') ? 1.6 : has(s, 'mirror_counter') ? 0.7 : 1);
export function mirrorGuardQ(s: GameState): boolean {
  const p = s.player,
    dir = aimDir(s, 220),
    Q = VEX1_Q,
    v = s.b22.vex;
  p.qCooldown = Q.cooldown * coolMul(s);
  s.hx.act = newCast(s, 'mirror_guard', dir, Q.total + Q.recover);
  v.guardDir = { x: dir.x, y: dir.y };
  v.parryT = 0;
  v.parryLeft = Q.total;
  emit(s, 'vex_q_guard', p.x, p.y, 0 | odBit(s));
  return true;
}
/** A hostile hit is about to land on Vex. Returns the damage that reaches him (0 = parried) or null when no form guard applies. Arena hazards (owner 0) are never parryable. */
export function vexFormIntercept(
  s: GameState,
  dmg: number,
  from: { x: number; y: number } | undefined,
  owner: number | undefined,
): { dmg: number; parried: boolean } | null {
  if (s.hero !== 'vex' || s.player.form < 1 || owner === 0) return null;
  const p = s.player,
    v = s.b22.vex,
    c = s.hx.act;
  if (p.form === 1 && c && c.act === 'mirror_guard' && c.t <= VEX1_Q.total) {
    if (from) {
      const dx = from.x - p.x,
        dy = from.y - p.y,
        d = Math.hypot(dx, dy) || 1,
        cos = (dx * v.guardDir.x + dy * v.guardDir.y) / d;
      if (cos < Math.cos((((VEX1_Q.arcDeg * (has(s, 'reversal_guard') ? 1.25 : 1)) / 2) * Math.PI) / 180)) return null;
    }
    const perfect = c.t <= VEX1_Q.perfect * perfectScale(s) && s.time - (v.parryCd ?? 0) > VEX1_Q.gap;
    if (!perfect) {
      emit(s, 'vex_q_guard', p.x, p.y, 2 | odBit(s));
      s.impacts.push({ id: s.nextId++, kind: 'block', x: p.x, y: p.y, ttl: 0.2, life: 0.2 });
      return { dmg: dmg * (1 - VEX1_Q.reduce), parried: false };
    } // a late hit is only softened, never a counter
    v.parryCd = s.time;
    mirrorRiposte(s, from, owner, c);
    return { dmg: 0, parried: true };
  }
  if (p.form === 2) {
    const clones = fields(s).filter(f => f.k === 'clone' && f.d[3] === 0);
    if (!clones.length) return null;
    const age = Math.min(...clones.map(f => f.t));
    if (has(s, 'mirror_counter') && age <= VEX2_Q.counterWindow) {
      // a precisely timed hit shortly after the Legion forms: one precision counter, then nothing
      for (const f of fields(s)) if (f.k === 'clone') f.d[3] = 1;
      const tgt = (owner ? s.enemies.find(e => e.id === owner && alive(e)) : undefined) ?? nearest(s, 260);
      if (tgt) {
        const n = areaHit(s, tgt.x, tgt.y, 70, p.qDamage * VEX2_Q.counterMul * fm(s), 0, 0, 4, 'q');
        if (n) {
          threatEvidence(s, n);
          v.requiem = legend(s, 'shard_requiem') && v.requiem === 0 ? 1 : 0;
        }
        emit(s, 'vex_q_echo', tgt.x, tgt.y, 7 | odBit(s));
      }
      return { dmg: 0, parried: true };
    }
    if (has(s, 'reversal_guard')) {
      const f = clones[0];
      for (const g of fields(s)) if (g.k === 'clone') g.d[3] = 1;
      f.t = VEX2_Q.life;
      emit(s, 'vex_q_guard', f.x, f.y, 4 | odBit(s));
      return { dmg: 0, parried: true };
    } // a copy steps in front of one eligible hit and is spent
  }
  return null;
}
export function mirrorRiposte(s: GameState, from: { x: number; y: number } | undefined, owner: number | undefined, c: HeroCast) {
  const p = s.player,
    v = s.b22.vex,
    hadCharge = v.requiem > 0,
    Q = VEX1_Q;
  const dmg =
    p.qDamage * Q.echoMul * fm(s) * (has(s, 'mirror_counter') ? 1.9 : has(s, 'reversal_guard') ? 0.85 : 1) * (hadCharge ? 1.4 : 1);
  addField(s, 'echo', { x: p.x, y: p.y, dmg, form: 1, od: p.odT > 0 ? 1 : 0, tier: 0, r: Q.echoR, d: [owner ?? 0, 0] });
  bump(s.b22, 'parry.perfect');
  bump(s.b22, 'parry.perfect.form');
  s.b22.m['parry.perfect'] = s.b22.m['parry.perfect'] ?? 0;
  p.qCooldown = Math.max(0, p.qCooldown * (1 - Q.refund));
  if (s.mods.beamDrive > 0 && p.form === 0) p.drive = Math.min(100, p.drive + s.mods.beamDrive * 2);
  v.requiem = hadCharge ? 0 : legend(s, 'shard_requiem') ? 1 : 0; // a perfect guard stores ONE charge; spending it is not refunded
  c.t = Math.max(c.t, c.dur - 0.16);
  p.invulnerable = Math.max(p.invulnerable, 0.2);
  s.impacts.push({
    id: s.nextId++,
    kind: 'block',
    x: p.x + v.guardDir.x * 30,
    y: p.y + v.guardDir.y * 30,
    ttl: 0.25,
    life: 0.25,
    heavy: true,
  });
  emit(s, 'vex_q_guard', p.x + v.guardDir.x * 30, p.y + v.guardDir.y * 30, 1 | odBit(s));
  b22Emit(s.b22, 'parry', p.x, p.y, { x2: from?.x, y2: from?.y });
}
export function updateEcho(s: GameState, f: VexField, dt: number): boolean {
  f.t += dt;
  const Q = VEX1_Q;
  while (f.d[1] < Q.echoes && f.t >= Q.echoAt[f.d[1]]) {
    const i = f.d[1]++,
      tgt =
        (f.d[0] ? s.enemies.find(e => e.id === f.d[0] && alive(e)) : undefined) ??
        s.enemies.filter(e => alive(e) && (e.x - f.x) ** 2 + (e.y - f.y) ** 2 <= (Q.echoReach + e.radius) ** 2).sort(byDistId(f.x, f.y))[0];
    if (!tgt) continue;
    areaHit(s, tgt.x, tgt.y, f.r, f.dmg, 0, 0, 4, 'q');
    if (!fixed(tgt)) tgt.stagger = Math.max(tgt.stagger, Q.stun);
    emit(s, 'vex_q_echo', tgt.x, tgt.y, i | (f.od ? VEX_OD.bit : 0));
  }
  return f.d[1] >= Q.echoes;
}
export function legionQ(s: GameState): boolean {
  const p = s.player,
    Q = VEX2_Q,
    dir = aimDir(s, 200),
    base = Math.atan2(dir.y, dir.x);
  p.qCooldown = Q.cooldown * coolMul(s);
  const c = newCast(s, 'phantom_legion', dir, Q.cast);
  s.hx.act = c;
  for (const g of fields(s).filter(f => f.k === 'clone')) g.t = Q.life; // a recast replaces the old Legion, never stacks a second one
  let n = 0;
  for (let i = 0; i < Q.copies; i++) {
    const a = base + Math.PI / 2 + (i * Math.PI * 2) / Q.copies;
    let r = Q.spawnR,
      x = p.x + Math.cos(a) * r,
      y = p.y + Math.sin(a) * r * 0.8;
    while (r > 20 && blocked(x, y, 12)) {
      r -= 14;
      x = p.x + Math.cos(a) * r;
      y = p.y + Math.sin(a) * r * 0.8;
    }
    if (r <= 20) continue;
    addField(s, 'clone', {
      x,
      y,
      dmg: p.attackDamage * ASCEND.vex.autoMul[1] * fm(s) * Q.mul,
      form: 2,
      od: p.odT > 0 ? 1 : 0,
      tier: i,
      r: 0,
      d: [0, 0.2 + 0.12 * i, i, 0],
    });
    n++; // d: target id, attack cooldown, index, used-flag
  }
  emit(s, 'vex_q_legion', p.x, p.y, n | odBit(s));
  return true;
}
export function updateClone(s: GameState, f: VexField, dt: number): boolean {
  f.t += dt;
  if (f.t >= VEX2_Q.life) {
    emit(s, 'vex_q_legion', f.x, f.y, 0);
    return true;
  }
  const p = s.player,
    Q = VEX2_Q;
  const cands = s.enemies
      .filter(e => alive(e) && !e.part && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (Q.range + e.radius) ** 2)
      .sort(byDistId(p.x, p.y)),
    tgt = cands.length ? cands[f.tier % cands.length] : null; // each copy takes its own stable target
  f.d[0] = tgt ? tgt.id : 0;
  let gx = f.x,
    gy = f.y;
  if (tgt) {
    gx = tgt.x;
    gy = tgt.y;
  } else {
    const a = f.tier * 2.09 + s.time * 0.6;
    gx = p.x + Math.cos(a) * Q.spawnR;
    gy = p.y + Math.sin(a) * Q.spawnR * 0.8;
  }
  if (Math.hypot(f.x - p.x, f.y - p.y) > Q.leash) {
    gx = p.x;
    gy = p.y;
  }
  const d = Math.hypot(gx - f.x, gy - f.y);
  if (d > 6) {
    const m = { x: f.x, y: f.y, radius: 12 } as unknown as Enemy;
    slideMove(m, ((gx - f.x) / d) * Q.speed, ((gy - f.y) / d) * Q.speed, dt);
    f.x = m.x;
    f.y = m.y;
  }
  f.d[1] -= dt;
  if (tgt && f.d[1] <= 0 && Math.hypot(tgt.x - f.x, tgt.y - f.y) <= Q.strikeR + tgt.radius) {
    f.d[1] = Q.atkEvery;
    damageEnemy(s, tgt, f.dmg, { area: true, fx: true, noOd: true, src: 'q' });
    emit(s, 'vex_q_clone_cut', tgt.x, tgt.y, f.tier | (f.od ? VEX_OD.bit : 0), f.x, f.y);
  }
  return false;
}
export function landing(s: GameState, tgt: Enemy): { x: number; y: number } | null {
  const p = s.player,
    d = normalize(tgt.x - p.x, tgt.y - p.y),
    g = tgt.radius + p.radius + VEX1_E.behind;
  for (const a of [0, 0.7, -0.7, 1.4, -1.4]) {
    const c = Math.cos(a),
      sn = Math.sin(a),
      x = tgt.x + (d.x * c - d.y * sn) * g,
      y = tgt.y + (d.x * sn + d.y * c) * g;
    if (
      !blocked(x, y, p.radius) &&
      !s.enemies.some(e => alive(e) && e !== tgt && (e.x - x) ** 2 + (e.y - y) ** 2 < (e.radius + p.radius * 0.7) ** 2)
    )
      return { x, y }; // a free, open spot outside every collision footprint
  }
  return null;
}
export function riftE(s: GameState): boolean {
  const p = s.player,
    E = VEX1_E,
    dir = aimDir(s, E.range),
    eclipse = has(s, 'eclipse_shift'),
    shadow = has(s, 'shadow_riposte'),
    range = E.range * (eclipse ? 1.35 : shadow ? 0.8 : 1);
  const cands = s.enemies
    .filter(e => {
      if (!alive(e) || e.part || e.ai?.invuln) return false;
      const dx = e.x - p.x,
        dy = e.y - p.y,
        d = Math.hypot(dx, dy);
      return d - e.radius <= range && (d < 1 || (dx * dir.x + dy * dir.y) / d >= E.coneCos);
    })
    .sort((a, b) => (shadow ? Number(marked(s, b.id)) - Number(marked(s, a.id)) : 0) || byDistId(p.x, p.y)(a, b));
  let tgt: Enemy | null = null,
    land: { x: number; y: number } | null = null;
  for (const e of cands.slice(0, 4)) {
    const l = landing(s, e);
    if (l) {
      tgt = e;
      land = l;
      break;
    }
  }
  const c = newCast(s, 'rift_execution', tgt ? normalize(tgt.x - p.x, tgt.y - p.y) : dir, E.windup + E.arrive + E.cut + E.recover);
  s.hx.act = c;
  c.sx = p.x;
  c.sy = p.y;
  c.tx = land ? land.x : p.x;
  c.ty = land ? land.y : p.y;
  c.hop = tgt ? tgt.id : 0;
  c.hopT = land ? 1 : 0;
  c.charge = threatened(s) ? 1 : 0;
  c.beats = 0;
  p.beamCooldown = E.cooldown * s.mods.beamCd * coolMul(s);
  p.invulnerable = Math.max(p.invulnerable, E.iframes);
  emit(s, 'vex_e_open', p.x, p.y, (land ? 1 : 0) | (c.charge << 1) | odBit(s), c.tx, c.ty);
  return true;
}
export function updateRiftExec(s: GameState, c: HeroCast) {
  const p = s.player,
    E = VEX1_E;
  if (c.beats === 0 && c.t >= E.windup + E.arrive) {
    c.beats = 1;
    if (c.hopT) {
      p.x = c.tx;
      p.y = c.ty;
    }
    emit(s, 'vex_e_arrive', p.x, p.y, (c.hopT ? 1 : 0) | odBit(s), c.sx, c.sy);
    if (c.hopT && has(s, 'eclipse_shift'))
      s.b22.zones.push({
        id: s.nextId++,
        kind: 'line',
        x: c.sx,
        y: c.sy,
        x2: p.x,
        y2: p.y,
        r: 26,
        t: 0,
        dur: 2.2,
        tick: 0.3,
        next: 0.3,
        dmg: p.qDamage * 0.35,
        push: 0,
        src: 'vex_fracture',
      }); // one bounded residual fracture along the real path
  }
  if (c.beats === 1 && c.t >= E.windup + E.arrive + E.cut) {
    c.beats = 2;
    const tgt = c.hop ? s.enemies.find(e => e.id === c.hop && alive(e)) : undefined,
      cx = c.hopT && tgt ? tgt.x : p.x + c.dirX * E.fallbackReach,
      cy = c.hopT && tgt ? tgt.y : p.y + c.dirY * E.fallbackReach;
    const base =
      p.qDamage *
      E.mul *
      fm(s) *
      s.mods.beamDamage *
      (has(s, 'eclipse_shift') ? 0.8 : has(s, 'shadow_riposte') ? 1.25 : 1) *
      (c.hopT ? 1 : 0.6);
    let hits = 0;
    const list = s.enemies
      .filter(alive)
      .filter(e => (e.x - cx) ** 2 + (e.y - cy) ** 2 <= (E.cutR * (1 + (s.mods.beamWidth - 1) * 0.6) + e.radius) ** 2)
      .sort((a, b) => (a === tgt ? -1 : b === tgt ? 1 : 0) || byDistId(cx, cy)(a, b))
      .slice(0, E.cap + Math.round(s.mods.beamLinger));
    for (const e of list) {
      damageEnemy(s, e, base * (e === tgt ? 1.3 : 1) * (marked(s, e.id) ? 1.2 : 1), { area: true, slot: 'e' });
      hits++;
      if (!fixed(e)) e.stagger = Math.max(e.stagger, 0.35);
    }
    ringFx(s, 'ring', cx, cy, E.cutR, 0.3);
    emit(s, 'vex_e_cut', cx, cy, (Math.min(hits, 63) << 8) | (c.hopT ? 1 : 0) | odBit(s));
    if (c.charge) threatEvidence(s, hits);
  }
}
export function severE(s: GameState): boolean {
  const p = s.player,
    E = VEX2_E,
    dir = aimDir(s, E.length),
    eclipse = has(s, 'eclipse_shift');
  // Shadow Riposte: a short safe step behind a valid marked target before the cut
  if (has(s, 'shadow_riposte')) {
    const t = s.enemies
      .filter(e => alive(e) && !e.part && marked(s, e.id) && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (E.step + e.radius) ** 2)
      .sort(byDistId(p.x, p.y))[0];
    if (t) {
      const l = landing(s, t);
      if (l && pathClear(p.x, p.y, l.x, l.y, p.radius * 0.5)) {
        p.x = l.x;
        p.y = l.y;
      }
    }
  }
  let len = E.length * (eclipse ? 1.35 : 1);
  for (let d = 20; d <= len; d += 10)
    if (blocked(p.x + dir.x * d, p.y + dir.y * d, 0)) {
      len = Math.max(60, d - 10);
      break;
    } // the lane stops at terrain
  const w = E.width * s.mods.beamWidth,
    c = newCast(s, 'dim_severance', dir, E.windup + E.recover);
  s.hx.act = c;
  p.beamCooldown = E.cooldown * s.mods.beamCd * coolMul(s);
  const extra = Math.min(2, Math.max(0, Math.round(s.mods.beamLinger)));
  addField(s, 'sever', {
    x: p.x,
    y: p.y,
    dmg: p.qDamage * E.mul * fm(s) * s.mods.beamDamage,
    form: 2,
    od: p.odT > 0 ? 1 : 0,
    tier: threatened(s) ? 1 : 0,
    r: w,
    d: [p.x + dir.x * len, p.y + dir.y * len, 0, extra],
  }); // d: lane end x, y, pulses done, extra pulses
  emit(s, 'vex_e_warn', p.x, p.y, Math.round(w) | odBit(s), p.x + dir.x * len, p.y + dir.y * len);
  return true;
}
export function laneHit(s: GameState, f: VexField, mul: number, widen: number, cap: number, slot: Slot) {
  let hits = 0;
  const x1 = f.d[0],
    y1 = f.d[1];
  for (const e of s.enemies.filter(alive).sort(byDistId(f.x, f.y))) {
    if (hits >= cap) break;
    const sd = segDist(e.x, e.y, f.x, f.y, x1, y1);
    if (sd.d > (f.r * widen) / 2 + e.radius) continue;
    const times = f.hit.filter(id => id === e.id).length;
    if (times >= 2) continue; // a lane hurts each enemy at most twice (cut and reconnect)
    damageEnemy(s, e, f.dmg * mul, { area: true, slot });
    f.hit.push(e.id);
    hits++;
    if (!fixed(e)) e.stagger = Math.max(e.stagger, 0.3);
  }
  return hits;
}
export function updateSever(s: GameState, f: VexField, dt: number): boolean {
  const E = VEX2_E,
    before = f.t;
  f.t += dt;
  if (before < E.warn && f.t >= E.warn) {
    const n = laneHit(s, f, 1, 1, E.cap, 'e');
    emit(s, 'vex_e_cut', f.x, f.y, (Math.min(n, 63) << 8) | 4 | (f.od ? VEX_OD.bit : 0), f.d[0], f.d[1]);
    if (f.tier) threatEvidence(s, n);
    b22Emit(s.b22, 'sever', f.x, f.y, { x2: f.d[0], y2: f.d[1] });
  }
  const k = f.d[2];
  if (k <= f.d[3] && f.t >= E.warn + E.shockGap * (k + 1)) {
    f.d[2] = k + 1;
    const n = laneHit(s, f, k === 0 ? E.shockMul : E.extraMul * 2, k === 0 ? 1.4 : 1.2, E.cap, 'e');
    emit(s, 'vex_e_shock', f.x, f.y, (Math.min(n, 63) << 8) | (k === 0 ? 1 : 0) | (f.od ? VEX_OD.bit : 0), f.d[0], f.d[1]);
  }
  return f.d[2] > f.d[3] && f.t >= E.warn + E.shockGap * (f.d[3] + 1) + 0.15;
}
export function riftR(s: GameState): boolean {
  const p = s.player,
    R = VEX1_R,
    dir = aimDir(s, R.range),
    severe = has(s, 'severance_judgment'),
    n = severe ? R.sealsSevere : R.seals;
  const tg = s.enemies
    .filter(e => alive(e) && !e.part && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (R.range + e.radius) ** 2)
    .sort((a, b) => (severe ? Number(isBoss(b.kind)) - Number(isBoss(a.kind)) || b.maxHp - a.maxHp : 0) || byDistId(p.x, p.y)(a, b));
  const pts: { x: number; y: number }[] = [];
  for (const e of tg) {
    if (pts.length >= n - 1) break;
    if (pts.every(q => Math.hypot(q.x - e.x, q.y - e.y) >= 60)) pts.push({ x: e.x, y: e.y });
  } // saved ground coordinates: the seals do not follow
  for (let i = 0; pts.length < n - 1; i++) {
    const side = i % 2 ? 1 : -1,
      x = p.x + dir.x * (110 + i * R.spacing) - dir.y * 28 * side,
      y = p.y + dir.y * (110 + i * R.spacing) + dir.x * 28 * side;
    pts.push(freePoint(s, x, y));
  }
  const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length,
    cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
  pts.push(freePoint(s, cx, cy)); // the last, widest seal converges on the chain
  const c = newCast(s, 'oath_ruin', dir, R.windup + R.recover);
  s.hx.act = c;
  p.sphereCooldown = R.cooldown * s.mods.sphereCd * coolMul(s);
  addField(s, 'seal', {
    x: p.x,
    y: p.y,
    dmg: p.qDamage * fm(s) * s.mods.sphereDamage * R.mul,
    form: 1,
    od: p.odT > 0 ? 1 : 0,
    tier: n,
    r: R.r * s.mods.sphereRadius,
    d: [0, ...pts.flatMap(q => [q.x, q.y])],
  });
  emit(s, 'vex_r_cast', p.x, p.y, n | odBit(s));
  pts.forEach((q, i) => emit(s, 'vex_r_mark', q.x, q.y, i | (n << 4) | odBit(s)));
  return true;
}
export function updateSeal(s: GameState, f: VexField, dt: number): boolean {
  f.t += dt;
  const R = VEX1_R,
    n = f.tier,
    sr = s.mods.sphereRadius;
  while (f.d[0] < n && f.t >= R.windup + R.warn + f.d[0] * R.gap) {
    const i = f.d[0]++,
      x = f.d[1 + i * 2],
      y = f.d[2 + i * 2],
      last = i === n - 1,
      rad = (last ? R.finalR : R.r) * sr;
    let hits = 0;
    for (const e of s.enemies.filter(alive).sort(byDistId(x, y))) {
      if (hits >= R.cap) break;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > (rad + e.radius) ** 2) continue;
      if (f.hit.filter(id => id === e.id).length >= R.repeats) continue; // no chain of overlapping seals melts one body
      damageEnemy(s, e, f.dmg * (last ? R.finalMul / R.mul : 1) * (f.hit.includes(e.id) ? 0.4 : 1), { area: true, slot: 'r' });
      f.hit.push(e.id);
      hits++;
      if (!fixed(e) && last) push(s, e, e.x - x || 0.01, e.y - y || 0.01, 30, 0.4);
      if (!isBoss(e.kind) && s.b22.marks.filter(m => m.src === 'seal').length < R.markCap && !marked(s, e.id))
        s.b22.marks.push({ id: s.nextId++, enemy: e.id, t: R.markFuse, power: 0, src: 'seal' }); // a genuine, bounded mark
    }
    ringFx(s, last ? 'slam' : 'ring', x, y, rad, 0.4);
    emit(s, 'vex_r_erupt', x, y, i | (last ? 32 : 0) | (Math.min(hits, 63) << 8) | (f.od ? VEX_OD.bit : 0));
    if (last && has(s, 'marked_detonation') && s.b22.marks.some(m => m.src === 'seal')) detonateSeal(s);
  }
  return f.d[0] >= n && f.t >= R.windup + R.warn + n * R.gap;
}
export function domainR(s: GameState): boolean {
  const p = s.player,
    R = VEX2_R;
  p.sphereCooldown = R.cooldown * s.mods.sphereCd * coolMul(s);
  const c = newCast(s, 'domain_exile', aimDir(s, 200), R.cast);
  s.hx.act = c;
  addField(s, 'domain', {
    x: p.x,
    y: p.y,
    dmg: p.qDamage * fm(s) * s.mods.sphereDamage * R.mul,
    form: 2,
    od: p.odT > 0 ? 1 : 0,
    tier: 0,
    r: R.radius * s.mods.sphereRadius,
    d: [0, 0],
  }); // d: ticks done, strikes spent
  emit(s, 'vex_r_cast', p.x, p.y, Math.round(R.radius * s.mods.sphereRadius) | odBit(s));
  return true;
}
export function updateDomain(s: GameState, f: VexField, dt: number): boolean {
  const p = s.player,
    R = VEX2_R;
  f.t += dt;
  f.x = p.x;
  f.y = p.y; // the field follows Vex's ground position
  while (f.t >= (f.d[0] + 1) * R.every && f.d[0] < Math.floor(R.dur / R.every)) {
    const k = f.d[0]++,
      severe = has(s, 'severance_judgment');
    const inside = s.enemies
      .filter(e => alive(e) && !e.part && (e.x - f.x) ** 2 + (e.y - f.y) ** 2 <= (f.r + e.radius) ** 2)
      .sort((a, b) => a.id - b.id);
    let pick: Enemy[];
    if (severe)
      pick = inside
        .slice()
        .sort((a, b) => Number(isBoss(b.kind)) - Number(isBoss(a.kind)) || b.maxHp - a.maxHp || a.id - b.id)
        .slice(0, 2);
    else
      pick = inside.length <= R.targets ? inside : Array.from({ length: R.targets }, (_, j) => inside[(k * R.targets + j) % inside.length]); // stable rotation, nobody is strobed
    let spread = 0;
    for (const e of pick) {
      if (f.d[1] >= R.budget) break;
      f.d[1]++;
      const was = marked(s, e.id);
      damageEnemy(s, e, f.dmg * (severe ? 1.25 : 1), { area: true, slot: 'r' });
      if (!fixed(e)) e.stagger = Math.max(e.stagger, R.stagger);
      if (severe && e.hp > 0) s.b22.marks.push({ id: s.nextId++, enemy: e.id, t: 3, power: 0, src: 'vuln' });
      if (was && has(s, 'marked_detonation'))
        for (const o of s.enemies.filter(alive).sort(byDistId(e.x, e.y))) {
          if (spread >= 3) break;
          if (o === e || (o.x - e.x) ** 2 + (o.y - e.y) ** 2 > (110 + o.radius) ** 2) continue;
          damageEnemy(s, o, f.dmg * 0.4, { area: true, slot: 'r' });
          spread++;
        }
      emit(s, 'vex_r_tick', e.x, e.y, (k & 15) | (f.od ? VEX_OD.bit : 0));
    }
  }
  if (f.t >= R.dur) {
    emit(s, 'vex_r_end', f.x, f.y, f.od ? VEX_OD.bit : 0);
    return true;
  }
  return false;
}
