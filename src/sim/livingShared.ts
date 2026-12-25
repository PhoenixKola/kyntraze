/** Helpers shared by the living events of a run: finding a place, warning, spawning, paying out. */
import { type LfEvent, type LfState, LF_RULES as F, LF_TERMINAL, type LfKind, type LfFx, BLESSINGS } from '../b31/fractures';
import type { GameState, Enemy, Hazard } from './GameState';
import { slotPlayer, standing, inSlot } from './CoopSystem';
import { PLAYER_FOOT_DY, type MobKind, ENEMIES } from '../content/enemies';
import { blocked } from './CollisionSystem';
import { RULES } from '../core/Rules';
import { ARENAS } from '../content/arenas';
import { b22Emit } from '../b22/state';
import { lfMul } from './lfHooks';
import { addEnemy, pushEnemyEvent, addPickup } from './EntityRegistry';
import { xpTimeScale } from './CombatSystem';
import { relicPool, grantRelic } from './B22Encounters';
import { slotHero } from './CoopCombos';

export const TAU = Math.PI * 2,
  OWNER = (ev: LfEvent) => -(1000 + ev.id);
export const pl = (s: GameState, i: number) => (s.party ? slotPlayer(s, i) : s.player);
export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;
/* ------------------------------------------------------------------ fighters and geometry */
export interface Fx {
  slot: number;
  x: number;
  y: number;
}
/** Standing fighters with their ground (foot) point. */
export function fighters(s: GameState): Fx[] {
  if (!s.party) return s.player.hp > 0 ? [{ slot: 0, x: s.player.x, y: s.player.y + PLAYER_FOOT_DY }] : [];
  const out: Fx[] = [];
  for (let i = 0; i < s.party.slots.length; i++)
    if (standing(s, i)) {
      const q = pl(s, i);
      out.push({ slot: i, x: q.x, y: q.y + PLAYER_FOOT_DY });
    }
  return out;
}
export const near = (fs: Fx[], x: number, y: number, r: number) => fs.filter(f => dist2(f.x, f.y, x, y) <= r * r);
export const nearest = (fs: Fx[], x: number, y: number): Fx | null => {
  let b: Fx | null = null,
    bd = Infinity;
  for (const f of fs) {
    const d = dist2(f.x, f.y, x, y);
    if (d < bd) {
      bd = d;
      b = f;
    }
  }
  return b;
};
export const compass = (dx: number, dy: number) =>
  ['EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST', 'NORTH', 'NORTH-EAST'][
    ((Math.round(Math.atan2(dy, dx) / (TAU / 8)) % 8) + 8) % 8
  ];
export const clearFree = (x: number, y: number, r: number, pad = 18) => {
  if (blocked(x, y, pad)) return false;
  for (let k = 0; k < 8; k++) if (blocked(x + Math.cos((k / 8) * TAU) * r, y + Math.sin((k / 8) * TAU) * r, pad)) return false;
  return true;
};
/** Coarse flood fill of ground the fighters can actually walk to, from the nearest fighter. */
export const CELL = 48,
  GW = Math.ceil(RULES.worldWidth / CELL),
  GH = Math.ceil(RULES.worldHeight / CELL);
export function reachable(from: { x: number; y: number }): Set<number> {
  const seen = new Set<number>(),
    q: number[] = [],
    cx = Math.floor(from.x / CELL),
    cy = Math.floor(from.y / CELL);
  const ok = (gx: number, gy: number) =>
    gx >= 0 && gy >= 0 && gx < GW && gy < GH && !blocked(gx * CELL + CELL / 2, gy * CELL + CELL / 2, 14);
  let start = cx + cy * GW;
  if (!ok(cx, cy)) {
    let found = false;
    for (let d = 1; d < 6 && !found; d++)
      for (let dy = -d; dy <= d && !found; dy++)
        for (let dx = -d; dx <= d; dx++)
          if (ok(cx + dx, cy + dy)) {
            start = cx + dx + (cy + dy) * GW;
            found = true;
            break;
          }
  }
  seen.add(start);
  q.push(start);
  for (let i = 0; i < q.length; i++) {
    const c = q[i],
      gx = c % GW,
      gy = (c - gx) / GW;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = gx + dx,
        ny = gy + dy,
        k = nx + ny * GW;
      if (!seen.has(k) && ok(nx, ny)) {
        seen.add(k);
        q.push(k);
      }
    }
  }
  return seen;
}
export const cellOf = (x: number, y: number) => Math.floor(x / CELL) + Math.floor(y / CELL) * GW;
/** Static arena hazard footprints (lane surge lanes, ashen pylon rings): events never sit inside them. */
export function inHazardArea(s: GameState, x: number, y: number, pad: number): boolean {
  const h = ARENAS[s.arenaId].hazard;
  if (h.id === 'lane-surge') return h.lanes!.some(l => Math.abs(x - l.x) < l.w / 2 + pad && Math.abs(y - l.y) < l.h / 2 + pad);
  if (h.id === 'pylon-pulse')
    return ARENAS[s.arenaId].solids.some(o => o.prop === 'pylon' && dist2(x, y, o.x + 30, o.y + 22) < (h.radius! + pad) ** 2);
  return false;
}
/** A safe, reachable place for an event: clear of props and walls, away from other events, inside the party tether, not on top of a fighter and not inside a live hazard. */
let forced: { x: number; y: number } | null = null;
/** QA and tests: while `act` runs, every event is placed here */
export function placedAt<T>(at: { x: number; y: number } | null, act: () => T): T {
  forced = at;
  try {
    return act();
  } finally {
    forced = null;
  }
}
export const isPlaced = () => forced !== null;
export function findSite(s: GameState, lf: LfState, clear: number, reach?: Set<number>): { x: number; y: number } | null {
  if (forced) return forced;
  const fs = fighters(s);
  if (!fs.length) return null;
  const rng = lf.rng!,
    a = ARENAS[s.arenaId],
    m = a.inset + clear + 30,
    rs = reach ?? reachable(nearest(fs, RULES.worldWidth / 2, RULES.worldHeight / 2)!);
  for (let i = 0; i < 56; i++) {
    const x = rng.range(m, RULES.worldWidth - m),
      y = rng.range(m, RULES.worldHeight - m);
    if (!rs.has(cellOf(x, y)) || !clearFree(x, y, clear)) continue;
    const dn = Math.sqrt(Math.min(...fs.map(f => dist2(f.x, f.y, x, y)))),
      df = Math.sqrt(Math.max(...fs.map(f => dist2(f.x, f.y, x, y))));
    if (dn < F.minDist || dn > F.maxDist || df > F.farDist) continue;
    if (lf.events.some(e => !LF_TERMINAL.includes(e.st) && dist2(e.x, e.y, x, y) < F.spacing ** 2)) continue;
    if (
      inHazardArea(s, x, y, clear) ||
      s.hazards.some(z => z.owner === 0 && !z.fired && dist2(z.x, z.y, x, y) < (z.r + clear + (z.w ?? 0)) ** 2)
    )
      continue;
    return { x, y };
  }
  return null;
}
/** Valid points on a ring (props and walls skipped), so a spawn never lands inside geometry. */
export function ringPoints(_s: GameState, lf: LfState, cx: number, cy: number, r: number, n: number, rad = 20): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [],
    a0 = lf.rng!.range(0, TAU);
  for (let i = 0; i < n; i++)
    for (const k of [1, 0.85, 1.15, 0.7]) {
      const th = a0 + (i / n) * TAU,
        x = cx + Math.cos(th) * r * k,
        y = cy + Math.sin(th) * r * k;
      if (!blocked(x, y, rad)) {
        out.push({ x, y });
        break;
      }
    }
  return out;
}
/* ------------------------------------------------------------------ small authoritative helpers */
export function say(s: GameState, kind: LfKind | 'info', title: string, sub: string) {
  const lf = s.lf!;
  if (/OPENS|ACTIVE|ESCORT|DEFEND|SEEN YOU|APEX/.test(title) || title.startsWith('ECHO OF')) b22Emit(s.b22, 'lf_open', 0, 0);
  else if (/AMBUSH/.test(title)) b22Emit(s.b22, 'lf_ambush', 0, 0);
  else if (/STRUCK/.test(title)) b22Emit(s.b22, 'lf_bargain', 0, 0);
  else if (/HUMS|STALKS|SHRINE$|RIFT$|RELAY$|ECHO$/.test(title) && kind !== 'info') b22Emit(s.b22, 'lf_found', 0, 0);
  lf.log.push({ id: lf.seq++, t: s.time, kind, title, sub });
  if (lf.log.length > 8) lf.log.splice(0, lf.log.length - 8);
}
export function mob(s: GameState, kind: MobKind, x: number, y: number, hpMul = 1, extra: Record<string, number> = {}): Enemy {
  const def = ENEMIES[kind],
    hp = (def.hp + Math.floor(s.time / 60) * def.hpPerMinute) * hpMul * s.run.enemyHpMult * lfMul(s, 'foeHp');
  return addEnemy(s, {
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    radius: def.radius,
    speed: def.moveSpeed + Math.min(32, s.time / 18) * Math.min(1, def.moveSpeed / 74),
    damage: def.damage,
    touchCooldown: 0,
    attackCd: def.attack.cooldown * 0.6,
    aimX: 0,
    aimY: 1,
    stepId: 'lf',
    ex: { lf: 1, ...extra },
  });
}
export function dissolve(s: GameState, ids: number[]) {
  for (const e of s.enemies)
    if (ids.includes(e.id) && e.hp > 0) {
      e.hp = 0;
      pushEnemyEvent(s, 'enemy_death', e, e.aimX, e.aimY);
    }
}
export function haz(
  s: GameState,
  ev: LfEvent,
  h: {
    shape: Hazard['shape'];
    x: number;
    y: number;
    r: number;
    delay: number;
    damage: number;
    tag: string;
    w?: number;
    h?: number;
    ang?: number;
    active?: number;
  },
) {
  if (s.hazards.length > 70) return;
  s.hazards.push({
    id: s.nextId++,
    shape: h.shape,
    x: h.x,
    y: h.y,
    r: h.r,
    w: h.w,
    h: h.h,
    ang: h.ang ?? 0,
    arc: 0,
    delay: h.delay,
    total: h.delay,
    active: h.active ?? 0.45,
    damage: h.damage,
    owner: OWNER(ev),
    tag: h.tag,
    fired: false,
    ttl: 0,
  });
  s.enemyEvents.push({ id: s.nextId++, kind: 'hazard_warn', enemy: 'warden', enemyId: 0, x: h.x, y: h.y, dirX: 1, dirY: 0, tag: h.tag });
  if (s.enemyEvents.length > 64) s.enemyEvents.splice(0, s.enemyEvents.length - 64);
}
export const clearHazards = (s: GameState, ev: LfEvent) => {
  s.hazards = s.hazards.filter(h => h.owner !== OWNER(ev) || h.fired);
};
/** Next run time at which the director must stay out (scripted steps, boss arrivals, the finale, Endless cycle boss / extract, the time cap). */
export function protectedFrom(s: GameState): number {
  let t = Infinity;
  const plan = s.plan;
  for (const st of plan.steps) {
    if (s.encounter.spawned[st.id] || st.trigger !== 'time') continue;
    t = Math.min(t, (st.warnAt ?? st.at) - (st.kind === 'boss' ? 14 : 10));
  }
  if (plan.finaleQuietFrom != null) t = Math.min(t, plan.finaleQuietFrom - 10);
  if (plan.duration > 0) t = Math.min(t, plan.duration - 25);
  const e = s.b22.endless;
  if (e) {
    const cyc = Math.floor((s.time - e.fromT) / 300),
      bossAt = e.fromT + cyc * 300 + 120;
    if (s.time < bossAt) t = Math.min(t, bossAt - 14);
    t = Math.min(t, e.fromT + (cyc + 1) * 300 - F.endlessCycleGuard);
  }
  return t;
}
export function addFx(
  s: GameState,
  slot: number,
  src: number,
  kind: LfFx['kind'],
  label: string,
  icon: string,
  dur: number,
  v: Partial<LfFx>,
) {
  const lf = s.lf!;
  lf.fx = lf.fx.filter(f => !(f.slot === slot && f.label === label));
  lf.fx.push({ id: lf.seq++, slot, src, kind, label, icon, until: s.time + dur, dur, ...v });
  const mine = lf.fx.filter(f => f.slot === slot && f.kind === 'boon');
  if (mine.length > F.caps.boonStack) lf.fx = lf.fx.filter(f => f !== mine[0]);
  if (kind === 'boon') lf.stats.boons++;
  else lf.stats.curses++;
}
export const alive = (s: GameState, slot: number) => (s.party ? standing(s, slot) : s.player.hp > 0);
export function heal(s: GameState, slot: number, frac: number) {
  if (!alive(s, slot)) return;
  const q = pl(s, slot);
  q.hp = Math.min(q.maxHp, q.hp + q.maxHp * frac);
}
export function energy(s: GameState, slot: number, drive: number, od: number) {
  if (!alive(s, slot)) return;
  const q = pl(s, slot);
  q.drive = Math.min(100, q.drive + drive);
  q.odMeter = Math.min(100, q.odMeter + od);
}
export function crystals(s: GameState, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++)
    if (s.pickups.length < RULES.maxPickups) {
      const th = (i / Math.max(1, n)) * TAU + 0.6;
      addPickup(s, {
        x: x + Math.cos(th) * 34,
        y: y + Math.sin(th) * 24,
        xp: Math.round((5 + s.time / 70) * xpTimeScale(s.time) * 10) / 10,
        age: 0,
        tier: 2,
      });
    }
}
export function settle(s: GameState, ev: LfEvent, outcome: 'won' | 'failed' | 'expired' | 'declined' | 'ended', note: string) {
  const lf = s.lf!;
  if (LF_TERMINAL.includes(ev.st)) return;
  ev.st = outcome === 'won' ? 'won' : outcome === 'failed' ? 'failed' : 'expired';
  ev.ta = s.time;
  if (outcome === 'won') lf.stats.won++;
  else if (outcome === 'failed') lf.stats.failed++;
  else lf.stats.expired++;
  b22Emit(s.b22, outcome === 'won' ? 'lf_win' : outcome === 'failed' ? 'lf_fail' : 'lf_found', ev.x, ev.y);
  lf.hist.push({ kind: ev.kind, variant: ev.variant, outcome, t: Math.round(s.time), note });
  if (lf.hist.length > 14) lf.hist.splice(0, lf.hist.length - 14);
  clearHazards(s, ev);
}
export function mk(s: GameState, kind: LfKind, x: number, y: number, r: number, life: number, extra: Partial<LfEvent> = {}): LfEvent {
  const lf = s.lf!,
    pf = protectedFrom(s);
  return {
    id: lf.seq++,
    kind,
    variant: s.arenaId,
    x,
    y,
    r,
    st: 'idle',
    t0: s.time,
    ta: s.time,
    ex: Math.min(s.time + life, pf - 2),
    seen: false,
    p: 0,
    hp: 0,
    hpMax: 0,
    parts: [],
    who: -1,
    tag: '',
    ids: [],
    aux: new Array(14).fill(0),
    ...extra,
  };
}
/* ------------------------------------------------------------------ rewards */
export function payRift(s: GameState, ev: LfEvent) {
  const lf = s.lf!,
    slots = [0, 1].filter(i => (s.party ? i < s.party.slots.length : i === 0) && ev.aux[3 + i] >= F.rift.minIn),
    who = slots.length ? slots : ev.who >= 0 ? [ev.who] : [];
  const notes: string[] = [];
  for (const i of who) {
    heal(s, i, F.rift.heal);
    addFx(s, i, ev.id, 'boon', 'Rift Surge', 'rift', F.rift.boon.dur, { dmg: F.rift.boon.dmg });
    if (lf.stats.relics < F.caps.relics) {
      const id = inSlot(s, i, () => {
        const pool = relicPool(s).filter(r => !s.b22.relics.includes(r));
        if (!pool.length) return null;
        const pick = pool[lf.rng!.int(pool.length)];
        return grantRelic(s, pick) ? pick : null;
      });
      if (id) {
        lf.stats.relics++;
        notes.push(`relic ${id.replace(/_/g, ' ')}`);
      }
    }
  }
  crystals(s, ev.x, ev.y, 2);
  return notes.length ? notes.join(', ') : 'Rift Surge: +16% damage';
}
export function payCache(s: GameState, ev: LfEvent) {
  const guarded = ev.aux[0] > 0,
    fs = near(fighters(s), ev.x, ev.y, 520),
    who = fs.length ? fs.map(f => f.slot) : ev.who >= 0 ? [ev.who] : [];
  for (const i of who) {
    heal(s, i, guarded ? F.cache.heal * 1.5 : F.cache.heal);
    energy(s, i, F.cache.drive, guarded ? 15 : 0);
    if (guarded) addFx(s, i, ev.id, 'boon', 'Charged Core', 'cache', 40, { dmg: 1.1 });
  }
  crystals(s, ev.x, ev.y, guarded ? F.cache.crystals[1] : F.cache.crystals[0]);
  return guarded ? 'ambush cleared: 3 crystals, charge' : '1 crystal, Drive';
}
export function payEcho(s: GameState, ev: LfEvent) {
  const hero = ev.hero!,
    B = BLESSINGS[hero],
    notes: string[] = [];
  for (const i of [0, 1]) {
    if (!(s.party ? i < s.party.slots.length : i === 0) || ev.aux[10 + i] < 3) continue;
    const h = s.party ? slotHero(s, i) : s.hero;
    if (h === hero) {
      addFx(s, i, ev.id, 'boon', B.name, 'echo', B.dur, B.fx);
      energy(s, i, B.drive, B.od);
      notes.push(B.name);
    } else {
      energy(s, i, F.echo.spark.drive, 0);
      heal(s, i, F.echo.spark.heal);
      notes.push('Echo Spark');
    }
  }
  return notes.join(', ') || 'The echo fades';
}
