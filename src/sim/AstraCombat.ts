/** Astra's combat (B65): Orbital Shards, Gravity Crush, Orbit Blades, Event Horizon and their Dominion / Empress forms, registered through
 * registerHeroCombat. Everything is fixed-tick and bounded: hits are timed (never per-frame overlap), targets are ordered by distance then id, pull is
 * collision-safe and capped per enemy, bosses and parts are never displaced, projectile absorption has an explicit allowlist and a cap. State lives in
 * `hx.ax` (plain numbers, snapshot-safe) and is dropped by `clear` on a reveal / retry / stage change. */
import type { Enemy, GameState, HeroCast } from './GameState';
import { damageEnemy } from './damage';
import { slideMove } from './CollisionSystem';
import { normalize } from '../core/Math';
import { isBoss } from '../content/enemies';
import { ACT, ASTRA, EV } from '../content/astraKit';
import type { HeroCombat } from './heroRegistry';
import { aimDir, driveGain, hand, newCast, nearest, pickGround, push } from './heroCast';
import { byDistId, emit as emitFx, fixed } from './soraShared';

export interface AstraShard {
  id: number;
  x0: number;
  y0: number;
  tid: number;
  tx: number;
  ty: number;
  t: number;
  hitT: number;
  dur: number;
  dmg: number;
  hit: boolean;
  last: boolean;
  n: number;
}
export interface AstraOrbit {
  cx?: number;
  cy?: number;
  fire: number;
  inner: number;
  t: number;
  dur: number;
  n: number;
  r: number;
  f: number;
  ang0: number;
  omega: number;
  hitCd: Record<number, number>;
  released: boolean;
  dirX: number;
  dirY: number;
}
export interface AstraWell {
  carry?: boolean;
  id: number;
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number;
  f: number;
  moved: Record<number, number>;
  absorbed: number;
  collapsed: boolean;
  after: boolean;
  od: boolean;
}
export interface AstraLens {
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number /** Imperial Crush: a pulsing, damaging field */;
  tick?: number;
}
export interface AstraChain {
  t: number;
  k: number;
  x: number;
  y: number;
  r: number;
  snapAt: number | null;
}
export interface AstraFx {
  chain?: AstraChain;
  lens?: AstraLens;
  shards: AstraShard[];
  orbit?: AstraOrbit;
  wells: AstraWell[] /** enemies currently lifted (visual only) with their lift fraction */;
  lift: Record<number, number> /** Crush bookkeeping (per cast) */;
  moved: Record<number, number>;
  hits: Record<number, number>;
  cx: number;
  cy: number;
  cr: number;
}
const ax = (s: GameState): AstraFx => (s.hx.ax ??= { shards: [], wells: [], lift: {}, moved: {}, hits: {}, cx: 0, cy: 0, cr: 0 });
const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
const F = (s: GameState) => Math.min(2, Math.max(0, s.player.form));
const odOn = (s: GameState) => s.player.odT > 0;
const has = (s: GameState, id: string) => (s.b22.branches as string[]).includes(id);
const fm = (s: GameState) => (s.player.form >= 1 ? s.mods.formPower : 1);

/** where the crescents leave her hands */
const muzzle = (s: GameState, dx: number, dy: number) => hand(s, dx, dy, 22, 'orb');

/* ------------------------------------------------------------------ Orbital Shards (auto) */
function auto(s: GameState) {
  const p = s.player,
    f = F(s),
    A = ASTRA.auto,
    t0 = nearest(s, p.attackRange);
  if (!t0) {
    p.attackClock = 0;
    return;
  }
  const ax_ = ax(s);
  if (ax_.shards.length >= A.shardCap) {
    p.attackClock = 0.05;
    return;
  }
  const d = normalize(t0.x - p.x, t0.y - p.y),
    m = muzzle(s, d.x, d.y);
  let t1: Enemy | null = null;
  if (A.targetCap[f] > 1) {
    let bd = A.secondRange ** 2;
    for (const e of s.enemies) {
      if (!alive(e) || e.id === t0.id) continue;
      const q = (e.x - t0.x) ** 2 + (e.y - t0.y) ** 2;
      if (q < bd || (q === bd && t1 && e.id < t1.id)) {
        bd = q;
        t1 = e;
      }
    }
  }
  const n = Math.min(A.blades[f] + (odOn(s) ? ASTRA.od.extraBlades : 0), A.shardCap - ax_.shards.length),
    dmg = p.attackDamage * A.mul[f] * fm(s);
  for (let i = 0; i < n; i++) {
    const tg = i % 2 === 1 && t1 ? t1 : t0,
      hitT = A.flight + i * A.gap[f];
    ax_.shards.push({
      id: s.nextId++,
      x0: m.x,
      y0: m.y,
      tid: tg.id,
      tx: tg.x,
      ty: tg.y,
      t: 0,
      hitT,
      dur: hitT + A.back,
      dmg,
      hit: false,
      last: i === n - 1,
      n: i,
    });
  }
  p.attackClock = p.attackPeriod;
  s.hx.strike = { x: d.x, y: d.y, t: s.time, step: 0 };
  emitFx(s, EV.volley, p.x, p.y, n, t0.x, t0.y);
}
function updateShards(s: GameState, dt: number) {
  const a = ax(s),
    keep: AstraShard[] = [];
  for (const h of a.shards) {
    h.t += dt;
    const tg = s.enemies.find(e => e.id === h.tid && alive(e));
    if (tg) {
      h.tx = tg.x;
      h.ty = tg.y;
    }
    if (!h.hit && h.t >= h.hitT) {
      h.hit = true;
      const f = F(s),
        e = tg ?? nearest({ ...s, player: { ...s.player, x: h.tx, y: h.ty } } as GameState, 120);
      if (e && damageEnemy(s, e, h.dmg, { proj: true, slot: 'none', src: 'auto' }) !== undefined) emitFx(s, EV.shard_hit, e.x, e.y, h.n);
      if (h.last && f === 2) {
        // Sovereign Orbit: the converging blades end in a precision area impact
        const C = ASTRA.auto.finisher;
        let n = 0;
        for (const o of s.enemies.filter(alive).sort(byDistId(h.tx, h.ty))) {
          if (n >= C.cap) break;
          if (Math.hypot(o.x - h.tx, o.y - h.ty) > C.radius + o.radius) continue;
          damageEnemy(s, o, h.dmg * C.mul * ASTRA.auto.blades[2] * 0.5, { area: true, slot: 'none', src: 'auto' });
          n++;
        }
        emitFx(s, EV.finisher, h.tx, h.ty, n);
      }
    }
    if (h.t < h.dur) keep.push(h);
  }
  a.shards = keep;
}

/* ------------------------------------------------------------------ Gravity Crush (Q) */
function q(s: GameState): boolean {
  const p = s.player,
    f = F(s),
    Q = ASTRA.q,
    pt = pickGround(s, Q.range, Q.defaultRange, Q.cluster, ASTRA.base.radius),
    d = normalize(pt.x - p.x, pt.y - p.y);
  p.qCooldown = Q.cooldown;
  const c = newCast(s, ACT.crush, d.x || d.y ? d : normalize(p.aimX, p.aimY), Q.dur[f]);
  c.tx = pt.x;
  c.ty = pt.y;
  c.len = Q.radius[f] * (p.qRadius / ASTRA.base.qRadius) * (odOn(s) ? ASTRA.od.qRadius : 1) * (has(s, 'crushing_pressure') ? 0.88 : 1);
  s.hx.act = c;
  const a = ax(s);
  a.moved = {};
  a.hits = {};
  a.cx = pt.x;
  a.cy = pt.y;
  a.cr = c.len;
  a.lift = {};
  emitFx(s, EV.crush_cast, pt.x, pt.y, Math.round(c.len));
  return true;
}
function pullTo(e: Enemy, cx: number, cy: number, speed: number, dt: number, moved: Record<number, number>, cap: number) {
  if (fixed(e)) return;
  const dx = cx - e.x,
    dy = cy - e.y,
    d = Math.hypot(dx, dy);
  if (d < 16) return;
  const used = moved[e.id] ?? 0,
    step = Math.min(speed * dt, d - 14, Math.max(0, cap - used));
  if (step <= 0) return;
  const bx = e.x,
    by = e.y;
  slideMove(e, (dx / d) * step, (dy / d) * step, 1);
  moved[e.id] = used + Math.hypot(e.x - bx, e.y - by);
}
function snap(s: GameState, c: HeroCast, mul: number, slam: boolean) {
  const p = s.player,
    Q = ASTRA.q,
    f = c.form,
    a = ax(s);
  let n = 0;
  const dmg = p.qDamage * mul * fm(s) * (has(s, 'crushing_pressure') ? 1.25 : 1);
  if (has(s, 'gravity_lens')) a.lens = { x: a.cx, y: a.cy, r: a.cr, t: 0, dur: 1.5 };
  for (const e of s.enemies.filter(alive).sort(byDistId(a.cx, a.cy))) {
    if (n >= Q.cap) break;
    if (Math.hypot(e.x - a.cx, e.y - a.cy) > a.cr + e.radius) continue;
    if ((a.hits[e.id] ?? 0) >= Q.hitCap) continue;
    a.hits[e.id] = (a.hits[e.id] ?? 0) + 1;
    const boss = isBoss(e.kind) || !!e.part;
    damageEnemy(s, e, boss ? dmg * Q.bossMul : dmg, { area: true, slot: 'q' });
    if (!boss && e.hp > 0) e.stagger = Math.max(e.stagger, Q.stagger * (slam ? 1.4 : 1) * (has(s, 'crushing_pressure') ? 1.6 : 1));
    else if (boss) e.stagger = Math.max(e.stagger, Q.bossStagger * 0.5);
    n++;
  }
  emitFx(s, slam ? EV.crush_slam : EV.crush_snap, a.cx, a.cy, f | (Math.min(n, 63) << 4));
  if (slam && f === 2) a.lens = { x: a.cx, y: a.cy, r: a.cr, t: 0, dur: Q.zone.dur, tick: Q.zone.every };
}
function updateCrush(s: GameState, c: HeroCast, dt: number, before: number) {
  const Q = ASTRA.q,
    f = c.form,
    a = ax(s);
  if (c.t >= Q.pullFrom[f] && c.t < Q.pulses[f][Q.pulses[f].length - 1][0]) {
    // pull (Dominion pulls harder in its second layer, Empress lifts instead of pulling)
    const speed = Q.pullSpeed * (f === 1 && c.t >= 0.7 ? 1.4 : f === 2 ? 0.55 : 1);
    for (const e of s.enemies)
      if (alive(e) && Math.hypot(e.x - a.cx, e.y - a.cy) <= a.cr + e.radius)
        pullTo(e, a.cx, a.cy, speed, dt, a.moved, Q.pullCap * (has(s, 'gravity_lens') ? 1.35 : 1));
    if (before < Q.pullFrom[f]) emitFx(s, EV.crush_pull, a.cx, a.cy, f);
  }
  if (f === 2) {
    // Imperial Crush: clustered enemies are lifted (presentation only; positions stay authoritative) until the slam
    if (c.t >= Q.liftFrom && c.t < Q.liftTo) {
      for (const e of s.enemies)
        if (alive(e) && !fixed(e) && Math.hypot(e.x - a.cx, e.y - a.cy) <= a.cr + e.radius)
          a.lift[e.id] = Math.min(1, (a.lift[e.id] ?? 0) + dt / 0.25);
    } else if (c.t >= Q.liftTo) a.lift = {};
  }
  Q.pulses[f].forEach(([at, mul], i) => {
    if (before < at && c.t >= at) {
      snap(s, c, mul, f === 2 && i === Q.pulses[f].length - 1);
      if (f === 1 && i === Q.pulses[f].length - 1) a.chain = { t: 0, k: 0, x: a.cx, y: a.cy, r: a.cr, snapAt: null };
    }
  });
}
/** Gravitic Collapse: the field leaps to the nearest foe outside it, drags the cluster there a little and snaps again */
function updateChain(s: GameState, dt: number) {
  const a = ax(s),
    h = a.chain;
  if (!h) return;
  const Q = ASTRA.q,
    C = Q.chain;
  h.t += dt;
  if (h.snapAt === null && h.t >= C.every * (h.k + 1)) {
    const from = { x: h.x, y: h.y };
    let best: Enemy | null = null,
      bd = C.range * C.range;
    for (const e of s.enemies) {
      if (!alive(e) || fixed(e)) continue;
      const d = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
      if (Math.hypot(e.x - from.x, e.y - from.y) <= h.r * 0.7 || d > bd || (d === bd && best && e.id > best.id)) continue;
      bd = d;
      best = e;
    }
    if (!best) {
      a.chain = undefined;
      return;
    }
    h.x = best.x;
    h.y = best.y;
    a.cx = h.x;
    a.cy = h.y;
    a.moved = {};
    for (const e of s.enemies)
      if (alive(e) && Math.hypot(e.x - h.x, e.y - h.y) <= h.r + e.radius) pullTo(e, h.x, h.y, 9999, 1, a.moved, C.pullStep);
    emitFx(s, EV.crush_pull, h.x, h.y, 1);
    h.snapAt = h.t + 0.16;
  } else if (h.snapAt !== null && h.t >= h.snapAt) {
    a.cr = h.r;
    snap(s, { form: 1 } as HeroCast, C.mul[h.k] ?? C.mul[C.mul.length - 1], false);
    h.k++;
    h.snapAt = null;
    if (h.k >= C.jumps) a.chain = undefined;
  }
}

/* ------------------------------------------------------------------ Orbit Blades (E) */
function e(s: GameState): boolean {
  const p = s.player,
    f = F(s),
    E = ASTRA.e,
    d = aimDir(s, p.attackRange);
  p.beamCooldown = E.cooldown * s.mods.beamCd;
  const c = newCast(s, ACT.orbit, d, E.gesture);
  s.hx.act = c;
  const n = E.blades[f] + (odOn(s) ? ASTRA.od.extraOrbit : 0),
    a = ax(s),
    inner = has(s, 'binary_orbit') ? 2 : 0,
    crown = f === 1 ? pickGround(s, E.crown.range, E.crown.defaultRange, E.crown.cluster, ASTRA.base.radius) : null;
  a.orbit = {
    cx: crown?.x,
    cy: crown?.y,
    fire: 0,
    inner,
    t: 0,
    dur: E.duration[f] * (has(s, 'binary_orbit') ? 0.85 : 1) + 0.6 * Math.max(0, s.mods.beamLinger),
    n,
    r: E.radius[f] * s.mods.beamWidth,
    f,
    ang0: (s.time * 1.7) % (Math.PI * 2),
    omega: E.omega[f],
    hitCd: {},
    released: false,
    dirX: d.x,
    dirY: d.y,
  };
  emitFx(s, EV.orbit_start, crown?.x ?? p.x, crown?.y ?? p.y, n);
  return true;
}
export const bladePos = (o: AstraOrbit, px: number, py: number, i: number) => {
  if (i >= o.n) {
    const k = i - o.n,
      ang = o.ang0 - o.omega * 1.3 * o.t + (k / Math.max(1, o.inner)) * Math.PI * 2,
      rr = o.r * 0.7;
    return { x: px + Math.cos(ang) * rr, y: py + Math.sin(ang) * rr * 0.78 - 14 };
  }
  const ang = o.ang0 + o.omega * o.t + (i / o.n) * Math.PI * 2 + (o.f === 2 ? 0.45 * Math.sin(i * 2.1) : 0),
    rr = o.r * (o.f === 2 ? 1 + 0.12 * Math.sin(i * 1.7 + o.t * 2) : 1);
  return { x: px + Math.cos(ang) * rr, y: py + Math.sin(ang) * rr * 0.78 - 14 };
};
function updateOrbit(s: GameState, dt: number) {
  const a = ax(s),
    o = a.orbit;
  if (!o) return;
  const p = s.player,
    E = ASTRA.e;
  o.t += dt;
  for (const k of Object.keys(o.hitCd)) {
    o.hitCd[+k] -= dt;
    if (o.hitCd[+k] <= 0) delete o.hitCd[+k];
  }
  const dmg = p.attackDamage * E.mul[o.f] * s.mods.beamDamage * fm(s),
    ox = o.cx ?? p.x,
    oy = o.cy ?? p.y;
  let hits = 0;
  if (o.f === 2) {
    // Celestial Arsenal: blades are loosed one at a time instead of cutting by contact
    o.fire += dt;
    while (o.fire >= E.arsenal.every && o.t < o.dur - 0.35) {
      o.fire -= E.arsenal.every;
      let tg: Enemy | null = null,
        bd = E.arsenal.range ** 2;
      for (const en of s.enemies) {
        if (!alive(en)) continue;
        const d = (en.x - p.x) ** 2 + (en.y - p.y) ** 2;
        if (d < bd || (d === bd && tg && en.id < tg.id)) {
          bd = d;
          tg = en;
        }
      }
      if (!tg) break;
      const bp = bladePos(o, p.x, p.y, Math.floor(o.t / E.arsenal.every) % o.n);
      damageEnemy(s, tg, dmg * E.arsenal.mul, { proj: true, slot: 'e' });
      emitFx(s, EV.orbit_release, bp.x, bp.y, 1, tg.x, tg.y);
      emitFx(s, EV.orbit_hit, tg.x, tg.y, 0);
    }
  } else
    for (let i = 0; i < o.n + o.inner && hits < E.perTick; i++) {
      const b = bladePos(o, ox, oy, i);
      for (const en of s.enemies) {
        if (hits >= E.perTick) break;
        if (!alive(en) || o.hitCd[en.id]) continue;
        if (Math.hypot(en.x - b.x, en.y - b.y) > E.bladeR + en.radius) continue;
        o.hitCd[en.id] = E.contactCd;
        damageEnemy(s, en, dmg, { area: true, slot: 'e' });
        hits++;
        emitFx(s, EV.orbit_hit, en.x, en.y, i);
        if (s.mods.beamDrive > 0) driveGain(s, s.mods.beamDrive);
        if (has(s, 'tidal_flare')) {
          let k = 0;
          for (const o2 of s.enemies.filter(alive).sort(byDistId(en.x, en.y))) {
            if (k >= 2) break;
            if (o2 === en || Math.hypot(o2.x - en.x, o2.y - en.y) > 70) continue;
            damageEnemy(s, o2, dmg * 0.4, { area: true, slot: 'e' });
            k++;
          }
        }
      }
    }
  if (o.f === 2 && !o.released && o.t >= o.dur - 0.35) {
    // Celestial Arsenal: the orbit converges and is released along the aimed line
    o.released = true;
    const R = E.release,
      d = normalize(o.dirX, o.dirY);
    let n = 0;
    for (const en of s.enemies.filter(alive).sort(byDistId(p.x, p.y))) {
      if (n >= R.cap) break;
      const rx = en.x - p.x,
        ry = en.y - p.y,
        along = rx * d.x + ry * d.y,
        across = Math.abs(rx * -d.y + ry * d.x);
      if (along < 0 || along > R.len || across > R.width / 2 + en.radius) continue;
      damageEnemy(s, en, dmg * R.mul, { area: true, slot: 'e' });
      n++;
    }
    emitFx(s, EV.orbit_release, p.x, p.y, n, p.x + d.x * R.len, p.y + d.y * R.len);
  }
  if (o.t >= o.dur) {
    if (o.f === 1) {
      const X = E.expiry;
      let n = 0;
      for (const en of s.enemies.filter(alive).sort(byDistId(ox, oy))) {
        if (n >= X.cap) break;
        if (Math.hypot(en.x - ox, en.y - oy) > X.radius + en.radius) continue;
        damageEnemy(s, en, dmg * X.mul, { area: true, slot: 'e' });
        if (!fixed(en)) push(s, en, en.x - ox || 0.01, en.y - oy || 0.01, 14, 0.3);
        n++;
      }
      emitFx(s, EV.orbit_release, p.x, p.y, n);
    }
    emitFx(s, EV.orbit_end, ox, oy, o.f);
    a.orbit = undefined;
  }
}

/* ------------------------------------------------------------------ Event Horizon (R) */
function r(s: GameState): boolean {
  const p = s.player,
    f = F(s),
    R = ASTRA.r,
    pt = f === 1 ? { x: p.x, y: p.y } : pickGround(s, R.range, R.defaultRange, R.cluster, ASTRA.base.radius),
    d = f === 1 ? normalize(p.aimX, p.aimY) : normalize(pt.x - p.x, pt.y - p.y);
  p.sphereCooldown = R.cooldown * s.mods.sphereCd;
  const c = newCast(s, ACT.horizon, d.x || d.y ? d : normalize(p.aimX, p.aimY), R.gesture);
  c.tx = pt.x;
  c.ty = pt.y;
  s.hx.act = c;
  const a = ax(s);
  if (a.wells.length >= R.wellCap) a.wells.shift();
  const od = odOn(s);
  a.wells.push({
    carry: f === 1,
    id: s.nextId++,
    x: pt.x,
    y: pt.y,
    r: R.radius[f] * s.mods.sphereRadius * (has(s, 'deep_well') ? 0.9 : 1),
    t: 0,
    dur: R.duration[f] + (od ? ASTRA.od.wellTime : 0) + (has(s, 'deep_well') ? 1 : 0),
    f,
    moved: {},
    absorbed: 0,
    collapsed: false,
    after: false,
    od,
  });
  emitFx(s, EV.horizon_cast, pt.x, pt.y, Math.round(R.radius[f] * s.mods.sphereRadius));
  return true;
}
/** ordinary enemy projectiles only: never boss attacks, arena hazards (owner 0) or anything of the other fighter */
const absorbable = (s: GameState, h: GameState['enemyShots'][number]) =>
  (h.kind === 'bolt' || h.kind === 'orb' || h.kind === 'shard') &&
  (h.owner ?? 0) > 0 &&
  (() => {
    const o = s.enemies.find(e => e.id === h.owner);
    return !!o && !isBoss(o.kind) && !o.part;
  })();
function updateWells(s: GameState, dt: number) {
  const a = ax(s),
    R = ASTRA.r,
    keep: AstraWell[] = [];
  const p = s.player;
  for (const w of a.wells) {
    w.t += dt;
    if (w.carry && !w.collapsed) {
      w.x = p.x;
      w.y = p.y;
    }
    const f = w.f,
      pullK = (w.od ? ASTRA.od.wellPull : 1) * (has(s, 'deep_well') ? 1.25 : 1),
      cAt = f === 2 ? w.dur - 0.6 : w.dur;
    if (w.t < cAt && !w.collapsed) {
      const rad = w.r * (f === 1 && w.t >= R.swirlUntil ? 0.85 : 1);
      for (const en of s.enemies) {
        if (!alive(en) || fixed(en)) continue;
        const dx = w.x - en.x,
          dy = w.y - en.y,
          d = Math.hypot(dx, dy);
        if (d > rad + en.radius) continue;
        if (w.carry && d < rad * R.carryKeep) continue;
        if (f === 2 && w.t < R.liftTo) {
          a.lift[en.id] = Math.min(1, (a.lift[en.id] ?? 0) + dt / 0.4);
          continue;
        } // Singularity Throne: staged lift, held tension
        if (f === 2 && w.t < R.holdTo) {
          a.lift[en.id] = 1;
          continue;
        }
        const swirl = f === 1 && w.t < R.swirlUntil,
          sp = R.pullSpeed[f] * pullK * (swirl ? 0.6 : w.t >= R.swirlUntil && f === 1 ? 1.5 : 1);
        if (swirl && d > 20) {
          const tx = -dy / d,
            ty = dx / d,
            bx = en.x,
            by = en.y;
          slideMove(en, tx * 70 * dt + (dx / d) * sp * dt, ty * 70 * dt + (dy / d) * sp * dt, 1);
          w.moved[en.id] = (w.moved[en.id] ?? 0) + Math.hypot(en.x - bx, en.y - by);
        } else pullTo(en, w.x, w.y, sp, dt, w.moved, R.pullCap);
      }
      const cap = R.absorbCap[f];
      for (const h of s.enemyShots) {
        if (w.absorbed >= cap) break;
        if (h.ttl <= 0 || Math.hypot(h.x - w.x, h.y - w.y) > w.r || !absorbable(s, h)) continue;
        h.ttl = 0;
        w.absorbed++;
        emitFx(s, EV.horizon_absorb, h.x, h.y, w.absorbed);
      }
    }
    if (!w.collapsed && w.t >= cAt) {
      w.collapsed = true;
      a.lift = {};
      let n = 0;
      const dmg = p.qDamage * R.mul[f] * s.mods.sphereDamage * fm(s) * (has(s, 'shattering_collapse') ? 1.35 : 1);
      for (const en of s.enemies.filter(alive).sort(byDistId(w.x, w.y))) {
        if (n >= R.cap) break;
        if (Math.hypot(en.x - w.x, en.y - w.y) > w.r + en.radius) continue;
        const boss = isBoss(en.kind) || !!en.part;
        damageEnemy(s, en, boss ? dmg * R.bossMul : dmg, { area: true, slot: 'r' });
        if (en.hp > 0) en.stagger = Math.max(en.stagger, boss ? R.bossStagger : R.stagger);
        n++;
      }
      emitFx(s, EV.horizon_collapse, w.x, w.y, f | (Math.min(n, 63) << 4));
    }
    // aftershocks (bounded: one per well): Empress always, Shattering Collapse always, Afterpull / Twin Collapse echo (half / full strength)
    const echo = s.mods.sphereEcho,
      shock = f === 2 || has(s, 'shattering_collapse') || echo > 0,
      shockMul = (f === 2 ? R.aftershock.mul : 0) + (has(s, 'shattering_collapse') ? 0.5 : 0) + (echo === 2 ? 1 : echo === 1 ? 0.5 : 0);
    if (shock && w.collapsed && !w.after && w.t >= cAt + (f === 2 ? 0.6 : 0.5)) {
      w.after = true;
      let n = 0;
      const dmg = p.qDamage * R.mul[f] * Math.min(1.2, shockMul) * s.mods.sphereDamage * fm(s);
      for (const en of s.enemies.filter(alive).sort(byDistId(w.x, w.y))) {
        if (n >= R.cap) break;
        if (Math.hypot(en.x - w.x, en.y - w.y) > w.r * 1.15 + en.radius) continue;
        damageEnemy(s, en, dmg, { area: true, slot: 'r' });
        n++;
      }
      emitFx(s, EV.horizon_collapse, w.x, w.y, 8 | (Math.min(n, 63) << 4));
    }
    if (w.t < cAt + 0.9) keep.push(w);
  }
  a.wells = keep;
}

/* ------------------------------------------------------------------ per tick, lifecycle hooks */
/* ------------------------------------------------------------------ V: the signature (Orbital / Dominion Verdict, Empress's Decree) */
/** Transformed only, one shared cooldown. Windup, then every ordinary enemy near her is drawn inward (bounded per enemy), held and lifted for presentation, and crushed together once. Bosses and parts are never moved and take a capped hit. */
function sig(s: GameState) {
  const p = s.player,
    V = ASTRA.v,
    f = F(s);
  if (p.form < 1 || p.sigCd > 0 || s.hx.act || s.cinema || s.phase !== 'running' || p.hp <= 0 || p.flyT > 0 || s.b22.ult.act) return;
  p.sigCd = V.cooldown * s.mods.beamCd;
  const d = aimDir(s, p.attackRange),
    c = newCast(s, ACT.verdict, d, V.dur[f]);
  c.tx = p.x;
  c.ty = p.y;
  c.len = V.radius[f];
  s.hx.act = c;
  const a = ax(s);
  a.moved = {};
  a.hits = {};
  a.lift = {};
  emitFx(s, EV.verdict_cast, p.x, p.y, f);
}
function updateVerdict(s: GameState, c: HeroCast, dt: number, before: number) {
  const V = ASTRA.v,
    f = c.form,
    p = s.player,
    a = ax(s),
    R = c.len,
    near = (e: Enemy) => alive(e) && !fixed(e) && Math.hypot(e.x - p.x, e.y - p.y) <= R + e.radius;
  if (c.t >= V.windup[f] && c.t < V.snapAt[f]) {
    for (const e of s.enemies.filter(near)) {
      pullTo(e, p.x, p.y, V.pullSpeed, dt, a.moved, V.pull);
      a.lift[e.id] = Math.min(1, (a.lift[e.id] ?? 0) + dt / 0.3);
    }
    if (before < V.windup[f]) emitFx(s, EV.verdict_pull, p.x, p.y, f);
  }
  if (before < V.snapAt[f] && c.t >= V.snapAt[f]) {
    a.lift = {};
    let n = 0;
    const dmg = p.qDamage * V.mul[f] * fm(s);
    for (const e of s.enemies.filter(alive).sort(byDistId(p.x, p.y))) {
      if (n >= V.cap) break;
      if (Math.hypot(e.x - p.x, e.y - p.y) > R + e.radius) continue;
      const boss = isBoss(e.kind) || !!e.part;
      damageEnemy(s, e, boss ? Math.min(dmg * V.bossMul, e.maxHp * V.bossCap) : dmg, { area: true, fx: true, src: 'v' });
      if (!boss && e.hp > 0) e.stagger = Math.max(e.stagger, V.stagger);
      n++;
    }
    emitFx(s, EV.verdict_snap, p.x, p.y, f | (Math.min(n, 63) << 4));
  }
}
/* ------------------------------------------------------------------ flight (transformed only) */
function updateFlight(s: GameState, dt: number) {
  const p = s.player,
    held = s.flyHeld,
    F_ = ASTRA.fly,
    f = F(s);
  p.flyCd = Math.max(0, p.flyCd - dt);
  p.flyHold = held ? p.flyHold + dt : 0;
  if (p.flyT === 0) p.air = Math.max(0, p.air - dt * 8);
  const busy = !!s.hx.act || !!s.cinema || p.hp <= 0 || p.form < 1 || !!s.b22.ult.act;
  if (p.flyT === 0) {
    if (!busy && held && p.flyHold >= F_.holdToLift && p.flyCd <= 0 && p.drive >= F_.minDrive && p.dashRemaining <= 0) {
      p.flyT = 0.001;
      emitFx(s, EV.fly_start, p.x, p.y, f);
    }
    return;
  }
  p.flyT += dt;
  p.air += (1 - p.air) * Math.min(1, dt * F_.rise);
  p.drive = Math.max(0, p.drive - F_.drain[f] * dt);
  if (!held || p.flyT > F_.maxT || p.drive < 8 || busy) {
    const dive = !busy && p.flyT >= F_.slamMinT;
    p.flyT = 0;
    p.flyCd = F_.cooldown;
    p.flyHold = 0;
    p.flyOn = false;
    let n = 0;
    if (dive) {
      const R = F_.slamR[f],
        dmg = p.qDamage * F_.slamMul[f] * fm(s);
      for (const e of s.enemies.filter(alive).sort(byDistId(p.x, p.y))) {
        if (n >= 14) break;
        if (Math.hypot(e.x - p.x, e.y - p.y) > R + e.radius) continue;
        const boss = isBoss(e.kind) || !!e.part;
        damageEnemy(s, e, boss ? dmg * 0.5 : dmg, { area: true, fx: true });
        if (!boss && e.hp > 0) {
          const d = normalize(e.x - p.x, e.y - p.y);
          slideMove(e, d.x * F_.slamPush * 0.3, d.y * F_.slamPush * 0.3, 1);
        }
        n++;
      }
      p.invulnerable = Math.max(p.invulnerable, 0.15);
    }
    emitFx(s, EV.fly_land, p.x, p.y, (dive ? 1 : 0) | (f << 1) | (Math.min(n, 63) << 4)); // P03: bit 0 = slam only (the form used to be OR-ed into bit 0, so every Dominion landing drew as a slam)
  }
}
function tick(s: GameState, dt: number) {
  const p = s.player;
  p.sigCd = Math.max(0, p.sigCd - dt);
  if (p.hp <= 0 || s.cinema) {
    if (s.hx.ax) s.hx.ax = undefined;
    if (p.flyT > 0) {
      p.flyT = 0;
      p.air = 0;
    }
    return;
  }
  updateFlight(s, dt);
  const a = s.hx.ax;
  const c = s.hx.act;
  if (!a && !c) return;
  ax(s);
  updateShards(s, dt);
  updateOrbit(s, dt);
  updateChain(s, dt);
  updateWells(s, dt);
  updateLens(s, dt);
  if (c && c.act === ACT.crush) updateCrush(s, c, dt, c.t - dt);
  if (c && c.act === ACT.verdict) updateVerdict(s, c, dt, c.t - dt);
  const x = s.hx.ax;
  if (x && !x.shards.length && !x.orbit && !x.chain && !x.lens && !x.wells.length && !Object.keys(x.lift).length && !s.hx.act)
    s.hx.ax = undefined;
}
/** Gravity Lens: for 1.5 s foes inside the snapped field stay staggered (the engine's slow); bosses and parts never */
function updateLens(s: GameState, dt: number) {
  const l = s.hx.ax?.lens;
  if (!l) return;
  const before = l.t;
  l.t += dt;
  if (l.tick && Math.floor(l.t / l.tick) > Math.floor(before / l.tick)) {
    let n = 0;
    const dmg = s.player.qDamage * ASTRA.q.zone.mul * fm(s);
    for (const e of s.enemies.filter(alive).sort(byDistId(l.x, l.y))) {
      if (n >= ASTRA.q.cap) break;
      if (Math.hypot(e.x - l.x, e.y - l.y) > l.r + e.radius) continue;
      const boss = isBoss(e.kind) || !!e.part;
      damageEnemy(s, e, boss ? dmg * ASTRA.q.bossMul : dmg, { area: true, slot: 'q' });
      n++;
    }
    if (n) emitFx(s, EV.orbit_hit, l.x, l.y, 0);
  }
  if (l.t >= l.dur) {
    s.hx.ax!.lens = undefined;
    return;
  }
  for (const e of s.enemies)
    if (alive(e) && !fixed(e) && Math.hypot(e.x - l.x, e.y - l.y) <= l.r + e.radius) e.stagger = Math.max(e.stagger, 0.12);
}
function clear(s: GameState) {
  s.hx.ax = undefined;
}
function moveScale(_s: GameState, c: HeroCast): number {
  const f = c.form;
  return c.act === ACT.crush
    ? ASTRA.q.moveScale[f]
    : c.act === ACT.orbit
      ? ASTRA.e.moveScale
      : c.act === ACT.horizon
        ? ASTRA.r.moveScale
        : c.act === ACT.worldbreaker
          ? 0.2
          : c.act === ACT.verdict
            ? ASTRA.v.moveScale
            : 1;
}
function cancel(s: GameState, c: HeroCast) {
  // a dash ends the cast: a Crush that has not snapped yet is wasted (its cooldown stays spent); orbit blades and wells already placed keep running
  if (c.act === ACT.crush || c.act === ACT.verdict) {
    const a = ax(s);
    a.lift = {};
  }
  emitFx(s, 'cast_cancel', s.player.x, s.player.y);
  s.hx.act = null;
}
/* ------------------------------------------------------------------ Worldbreaker (earned ultimate) */
export const astraUltimate = {
  dur: (s: GameState) => ASTRA.ult.dur[F(s)],
  start(s: GameState, a: { dirX: number; dirY: number }) {
    const c = newCast(s, ACT.worldbreaker, { x: a.dirX, y: a.dirY }, ASTRA.ult.dur[F(s)]);
    s.hx.act = c;
    ax(s).lift = {};
    emitFx(s, EV.ult_cast, s.player.x, s.player.y, F(s));
  },
  update(s: GameState, a: { t: number; hits: number[] }, dt: number, before: number) {
    const U = ASTRA.ult,
      f = F(s),
      p = s.player,
      R = U.radius[f],
      at = (x: number) => before < x && a.t >= x,
      x = ax(s);
    if (at(U.liftAt)) {
      a.hits = [];
      for (const e of s.enemies.filter(alive).sort(byDistId(p.x, p.y))) {
        if (a.hits.length >= U.cap) break;
        if (Math.hypot(e.x - p.x, e.y - p.y) > R + e.radius || fixed(e)) continue;
        a.hits.push(e.id);
      }
      emitFx(s, EV.ult_lift, p.x, p.y, a.hits.length);
    }
    if (a.t >= U.liftAt && a.t < U.slamAt[f])
      for (const id of a.hits) {
        const e = s.enemies.find(o => o.id === id && alive(o));
        if (e) {
          e.stagger = Math.max(e.stagger, 0.2);
          x.lift[id] = Math.min(1, (x.lift[id] ?? 0) + dt / 0.35);
        }
      } // anchored: held in place and lifted for presentation only, for at most the lift-to-slam window
    if (at(U.slamAt[f])) {
      x.lift = {};
      let n = 0;
      const dmg = p.qDamage * U.mul[f] * fm(s);
      for (const e of s.enemies.filter(alive).sort(byDistId(p.x, p.y))) {
        if (n >= U.cap) break;
        if (Math.hypot(e.x - p.x, e.y - p.y) > R + e.radius) continue;
        const boss = isBoss(e.kind) || !!e.part;
        damageEnemy(s, e, boss ? Math.min(dmg * U.bossMul, e.maxHp * 0.08) : dmg, { area: true, fx: true, src: 'ult' });
        if (e.hp > 0) e.stagger = Math.max(e.stagger, boss ? U.bossStagger : U.stagger);
        n++;
      }
      emitFx(s, EV.ult_slam, p.x, p.y, f | (Math.min(n, 63) << 4));
    }
  },
  end(s: GameState) {
    if (s.hx.ax) s.hx.ax.lift = {};
  },
};
export const astraCombat: HeroCombat = { auto, q, e, r, tick, clear, moveScale, cancel, sig };
