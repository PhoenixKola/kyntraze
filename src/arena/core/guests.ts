/** The Rift host on the pitch, for the special rule "Rift guests". One creature at a time comes through, does what it does a few times and leaves.
 *  Everything it is about to do is marked first, so it can be avoided or turned to use, and whoever sends it home is paid. */
import { TUNE } from '../content/kits';
import { Rng } from '../../core/random';
import { isDown, sendUp } from './levels';
import type { Match } from './sim';
import { CORE_R, DT, FIELD, PLAYER_R, type PlayerS } from './types';
import { T, hyp, unit } from './units';
import { clamp } from '../../core/Math';

export const GUESTS = ['shard_brood', 'cinder_mortar', 'rift_burrower', 'pulse_mender', 'chain_warden', 'null_herald'] as const;
export type GuestKind = (typeof GUESTS)[number];
export const GUEST_TEXT: Record<GuestKind, { name: string; does: string }> = {
  shard_brood: { name: 'Shard Brood', does: 'Its cubs steal boost. Slide or dash through them.' },
  cinder_mortar: { name: 'Cinder Mortar', does: 'Leave the marked ground, or let the blast carry the core.' },
  rift_burrower: { name: 'Rift Burrower', does: 'It comes up where the ground glows and throws the core into the sky.' },
  pulse_mender: { name: 'Pulse Mender', does: 'Stand in its circle when it pulses: 35 boost.' },
  chain_warden: { name: 'Chain Warden', does: 'Its hook drags the core and whoever stands on the line.' },
  null_herald: { name: 'Null Herald', does: 'Leave the ring before the bell, or lose boost and magnet.' },
};
export type GuestPhase = 'come' | 'roam' | 'warn' | 'act' | 'rest' | 'fall' | 'go';
export interface GuestS {
  kind: GuestKind;
  x: number;
  y: number;
  face: 1 | -1;
  st: GuestPhase;
  /** ticks left in this phase, and how many it had */ t: number;
  of: number;
  acts: number;
  hp: number;
  /** ticks until it can be hurt again */ imm: number;
  /** where it aims */ tx: number;
  ty: number;
  under: boolean;
  moving: boolean;
}
export interface CubS {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}
export interface Guests {
  order: number[];
  next: number;
  wait: number;
  one: GuestS | null;
  cubs: CubS[];
}
export const GUEST = {
  first: 3.5,
  between: 5,
  acts: 4,
  body: 46,
  blast: 140,
  burst: 105,
  ring: 200,
  hush: 290,
  hook: 780,
  hookWide: 46,
  /** a core at least this fast hurts it */ hurtSpeed: 600,
  resonance: 16,
} as const;
const WARN: Record<GuestKind, number> = {
    shard_brood: 0.7,
    cinder_mortar: 1.15,
    rift_burrower: 0.6,
    pulse_mender: 0.9,
    chain_warden: 0.85,
    null_herald: 1.25,
  },
  ROAM: Record<GuestKind, number> = {
    shard_brood: 1.6,
    cinder_mortar: 1.1,
    rift_burrower: 1.7,
    pulse_mender: 1.6,
    chain_warden: 1.4,
    null_herald: 1.4,
  },
  SPEED: Record<GuestKind, number> = {
    shard_brood: 85,
    cinder_mortar: 70,
    rift_burrower: 320,
    pulse_mender: 95,
    chain_warden: 130,
    null_herald: 110,
  };

export function newGuests(seed: number): Guests {
  const rng = new Rng((seed ^ 0x51f7) >>> 0 || 1),
    order = GUESTS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { order, next: 0, wait: T(GUEST.first), one: null, cubs: [] };
}
export function sendHome(gs: Guests) {
  gs.one = null;
  gs.cubs = [];
  gs.wait = T(GUEST.first);
}
const set = (g: GuestS, st: GuestPhase, s: number) => {
  g.st = st;
  g.t = g.of = T(s);
};
type What = 'come' | 'warn' | 'act' | 'hurt' | 'fall' | 'go' | 'cub' | 'pop' | 'gift';
const tell = (m: Match, what: What, kind: GuestKind, x: number, y: number, p = -1) =>
  m.emit({ t: 'guest', what, kind: GUESTS.indexOf(kind), x, y, p });
const grounded = (p: PlayerS) => p.active && isDown(p) && p.stagger <= 0;
const fast = (p: PlayerS) => p.sonic > 0 || p.dashT > 0 || p.slideT > 0 || p.air === 4;
function nearest(m: Match, x: number, y: number): PlayerS | undefined {
  let best: PlayerS | undefined,
    d = Infinity;
  for (const p of m.players) {
    const q = p.active && isDown(p) ? hyp(p.x - x, p.y - y) : Infinity;
    if (q < d) {
      d = q;
      best = p;
    }
  }
  return best;
}

export function guestsTick(m: Match) {
  const gs = m.guests;
  if (!gs || m.phase !== 'live') return;
  cubsTick(m, gs);
  const g = gs.one;
  if (!g) {
    if (--gs.wait <= 0) arrive(m, gs);
    return;
  }
  if (g.imm > 0) g.imm--;
  g.t--;
  g.moving = false;
  if (g.st === 'roam') roam(m, g);
  if (g.st !== 'come' && g.st !== 'fall' && g.st !== 'go') bodies(m, g);
  if (g.t > 0) return;
  switch (g.st) {
    case 'come':
    case 'rest':
      if (g.acts <= 0) {
        set(g, 'go', 0.7);
        tell(m, 'go', g.kind, g.x, g.y);
        break;
      }
      set(g, 'roam', ROAM[g.kind]);
      g.under = g.kind === 'rift_burrower';
      break;
    case 'roam':
      aim(m, g);
      set(g, 'warn', WARN[g.kind]);
      tell(m, 'warn', g.kind, g.tx, g.ty);
      break;
    case 'warn':
      g.acts--;
      g.under = false;
      set(g, 'act', 0.35);
      act(m, gs, g);
      break;
    case 'act':
      set(g, 'rest', 0.9);
      break;
    default:
      gs.one = null;
      gs.wait = T(GUEST.between);
  }
}
function arrive(m: Match, gs: Guests) {
  const kind = GUESTS[gs.order[gs.next % gs.order.length]],
    y = m.core.y < FIELD.h / 2 ? FIELD.h * 0.74 : FIELD.h * 0.3;
  gs.next++;
  gs.one = {
    kind,
    x: FIELD.w / 2,
    y,
    face: m.core.x < FIELD.w / 2 ? -1 : 1,
    st: 'come',
    t: 0,
    of: 0,
    acts: GUEST.acts,
    hp: 2,
    imm: 0,
    tx: FIELD.w / 2,
    ty: y,
    under: false,
    moving: false,
  };
  set(gs.one, 'come', 1.1);
  tell(m, 'come', kind, gs.one.x, y);
}
/** every kind keeps the distance that suits it */
function roam(m: Match, g: GuestS) {
  const c = m.core;
  let x: number = c.x,
    y: number = c.y,
    keep = 0;
  if (g.kind === 'rift_burrower') {
    const p = m.players[c.holder] ?? nearest(m, c.x, c.y);
    if (p) [x, y] = [p.x, p.y];
  } else if (g.kind === 'pulse_mender') {
    // always the quiet side, so its gift asks for a detour
    x = FIELD.w - c.x;
    y = FIELD.h - c.y;
  } else keep = g.kind === 'cinder_mortar' ? 560 : g.kind === 'chain_warden' ? 430 : g.kind === 'shard_brood' ? 330 : 210;
  const d = hyp(x - g.x, y - g.y),
    [ux, uy] = unit(x - g.x, y - g.y),
    way = d > keep + 30 ? 1 : d < keep - 60 ? -1 : 0;
  if (Math.abs(x - g.x) > 12) g.face = x < g.x ? -1 : 1;
  if (d < 14 || !way) return;
  g.x = clamp(g.x + ux * way * SPEED[g.kind] * DT, 260, FIELD.w - 260);
  g.y = clamp(g.y + uy * way * SPEED[g.kind] * DT, 170, FIELD.h - 130);
  g.moving = true;
}
function aim(m: Match, g: GuestS) {
  const c = m.core;
  g.tx = g.x;
  g.ty = g.y;
  if (g.kind === 'cinder_mortar') {
    const p = m.players[c.holder] ?? nearest(m, c.x, c.y);
    if (p) {
      g.tx = clamp(p.x + p.vx * 0.75, 90, FIELD.w - 90);
      g.ty = clamp(p.y + p.vy * 0.75, 90, FIELD.h - 90);
    }
  } else if (g.kind === 'chain_warden') {
    const [ux, uy] = unit(c.x + c.vx * 0.45 - g.x, c.y + c.vy * 0.45 - g.y, g.face, 0);
    g.tx = g.x + ux * GUEST.hook;
    g.ty = g.y + uy * GUEST.hook;
    g.face = ux < 0 ? -1 : 1;
  }
}
/** the part of a circle or line that is about to be struck */
export function threatens(g: GuestS, x: number, y: number, more = 0): boolean {
  if (g.st !== 'warn') return false;
  if (g.kind === 'cinder_mortar') return hyp(x - g.tx, y - g.ty) < GUEST.blast + more;
  if (g.kind === 'rift_burrower') return hyp(x - g.x, y - g.y) < GUEST.burst + more;
  if (g.kind === 'null_herald') return hyp(x - g.x, y - g.y) < GUEST.hush + more;
  if (g.kind === 'chain_warden') return offLine(g, x, y) < PLAYER_R + 14 + more;
  return false;
}
function offLine(g: GuestS, x: number, y: number) {
  const dx = g.tx - g.x,
    dy = g.ty - g.y,
    u = clamp(((x - g.x) * dx + (y - g.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return hyp(x - g.x - dx * u, y - g.y - dy * u);
}
function act(m: Match, gs: Guests, g: GuestS) {
  tell(m, 'act', g.kind, g.tx, g.ty);
  const c = m.core,
    low = isDown(c) && c.deck === 0 && c.z < 90;
  if (g.kind === 'cinder_mortar') {
    for (const p of m.players)
      if (grounded(p) && hyp(p.x - g.tx, p.y - g.ty) < GUEST.blast) {
        const [nx, ny] = unit(p.x - g.tx, p.y - g.ty);
        m.stagger(p, 0.7, nx * 420, ny * 420, 0.7);
      }
    if (low && hyp(c.x - g.tx, c.y - g.ty) < GUEST.blast + CORE_R) {
      const [nx, ny] = unit(c.x - g.tx, c.y - g.ty);
      throwCore(m, nx * 980, ny * 980, 300);
    }
  } else if (g.kind === 'rift_burrower') {
    for (const p of m.players)
      if (grounded(p) && hyp(p.x - g.x, p.y - g.y) < GUEST.burst) {
        const [nx, ny] = unit(p.x - g.x, p.y - g.y);
        m.stagger(p, 0.75, nx * 460, ny * 460, 0.75);
      }
    if (low && hyp(c.x - g.x, c.y - g.y) < GUEST.burst + CORE_R + 10) {
      c.holder = -1;
      sendUp(m, 0.5);
    }
  } else if (g.kind === 'chain_warden') {
    const [ux, uy] = unit(g.x - g.tx, g.y - g.ty);
    if (low && offLine(g, c.x, c.y) < GUEST.hookWide) throwCore(m, ux * 860, uy * 860, 0);
    for (const p of m.players)
      if (grounded(p) && offLine(g, p.x, p.y) < PLAYER_R + 14 && hyp(p.x - g.x, p.y - g.y) > 80) m.stagger(p, 0.45, ux * 620, uy * 620);
  } else if (g.kind === 'pulse_mender') {
    for (const p of m.players)
      if (p.active && isDown(p) && hyp(p.x - g.x, p.y - g.y) < GUEST.ring) {
        p.energy = Math.min(TUNE.energyMax, p.energy + 35);
        tell(m, 'gift', g.kind, p.x, p.y, p.idx);
      }
  } else if (g.kind === 'null_herald') {
    for (const p of m.players)
      if (p.active && isDown(p) && hyp(p.x - g.x, p.y - g.y) < GUEST.hush) {
        p.energy = Math.max(0, p.energy - 25);
        p.regenDelay = 1.6;
        p.magT = 0;
        p.magCd = Math.max(p.magCd, 2.5);
        p.charging = false;
        p.charge = 0;
        tell(m, 'hurt', g.kind, p.x, p.y, p.idx);
      }
  } else for (const s of [-1, 0, 1]) gs.cubs.push({ x: g.x + s * 44, y: g.y + 34, vx: s * 150, vy: 120, t: T(6) });
}
function throwCore(m: Match, vx: number, vy: number, up: number) {
  const c = m.core;
  c.holder = -1;
  c.vx = vx;
  c.vy = vy;
  c.curve = 0;
  if (up) {
    c.z = Math.max(1, c.z);
    c.vz = up;
  }
}
/** The core bounces off a guest, and a hard shot, a ram or a dive hurts it. */
function bodies(m: Match, g: GuestS) {
  if (g.under) return;
  const c = m.core,
    R = GUEST.body + CORE_R,
    d = hyp(c.x - g.x, c.y - g.y);
  if (c.holder < 0 && isDown(c) && c.z < 95 && d < R) {
    const [nx, ny] = unit(c.x - g.x, c.y - g.y),
      vn = c.vx * nx + c.vy * ny,
      sp = hyp(c.vx, c.vy);
    c.x = g.x + nx * R;
    c.y = g.y + ny * R;
    if (vn < 0) {
      c.vx -= 1.8 * vn * nx;
      c.vy -= 1.8 * vn * ny;
      if (sp >= GUEST.hurtSpeed) hurt(m, g, m.players[m.touches[m.touches.length - 1]?.p ?? -1], 2);
    }
  }
  for (const p of m.players) {
    if (g.imm > 0 || (g.st as GuestPhase) === 'fall') return;
    if (!p.active || !fast(p) || p.alt > 0.5 || hyp(p.x - g.x, p.y - g.y) > GUEST.body + PLAYER_R) continue;
    hurt(m, g, p, p.sonic > 0 || p.air === 4 ? 2 : 1);
  }
}
function hurt(m: Match, g: GuestS, by: PlayerS | undefined, n: number) {
  if (g.imm > 0 || g.st === 'fall') return;
  g.hp -= n;
  g.imm = T(0.5);
  if (g.hp > 0) {
    tell(m, 'hurt', g.kind, g.x, g.y, by?.idx ?? -1);
    return;
  }
  set(g, 'fall', 0.75);
  if (by) {
    by.energy = TUNE.energyMax;
    by.resonance = Math.min(100, by.resonance + GUEST.resonance);
  }
  tell(m, 'fall', g.kind, g.x, g.y, by?.idx ?? -1);
}
function cubsTick(m: Match, gs: Guests) {
  if (!gs.cubs.length) return;
  const c = m.core;
  gs.cubs = gs.cubs.filter(q => {
    if (--q.t <= 0) {
      tell(m, 'pop', 'shard_brood', q.x, q.y);
      return false;
    }
    const p = nearest(m, q.x, q.y);
    if (p) {
      const [ux, uy] = unit(p.x - q.x, p.y - q.y);
      q.vx += (ux * 265 - q.vx) * 0.07;
      q.vy += (uy * 265 - q.vy) * 0.07;
    }
    // they keep apart instead of running inside one another
    for (const o of gs.cubs)
      if (o !== q && hyp(o.x - q.x, o.y - q.y) < 46) {
        const [ux, uy] = unit(q.x - o.x, q.y - o.y, 0, 1);
        q.x += ux * 1.4;
        q.y += uy * 1.4;
      }
    q.x = clamp(q.x + q.vx * DT, 40, FIELD.w - 40);
    q.y = clamp(q.y + q.vy * DT, 40, FIELD.h - 40);
    if (isDown(c) && c.z < 60 && hyp(c.vx, c.vy) > 420 && hyp(c.x - q.x, c.y - q.y) < CORE_R + 20) {
      const by = m.players[m.touches[m.touches.length - 1]?.p ?? -1];
      if (by) by.energy = Math.min(TUNE.energyMax, by.energy + 12);
      tell(m, 'pop', 'shard_brood', q.x, q.y, by?.idx ?? -1);
      return false;
    }
    if (!p || hyp(p.x - q.x, p.y - q.y) > PLAYER_R + 18) return true;
    if (fast(p)) {
      p.energy = Math.min(TUNE.energyMax, p.energy + 12);
      tell(m, 'pop', 'shard_brood', q.x, q.y, p.idx);
    } else {
      p.energy = Math.max(0, p.energy - 14);
      p.vx *= 0.4;
      p.vy *= 0.4;
      tell(m, 'cub', 'shard_brood', q.x, q.y, p.idx);
    }
    return false;
  });
}
/** Which way a computer player steps to get out of what is coming, or null when nothing is. It sees the mark once `after` of the warning is gone. */
export function stepClear(m: Match, p: PlayerS, after: number): [number, number] | null {
  const g = m.guests?.one;
  if (!g || !isDown(p) || g.t > g.of * (1 - after) || !threatens(g, p.x, p.y, 24)) return null;
  if (g.kind !== 'chain_warden') {
    const [cx, cy] = g.kind === 'cinder_mortar' ? [g.tx, g.ty] : [g.x, g.y];
    return unit(p.x - cx, p.y - cy, 0, 1);
  }
  const [ux, uy] = unit(g.tx - g.x, g.ty - g.y),
    side = (p.x - g.x) * -uy + (p.y - g.y) * ux < 0 ? -1 : 1;
  return [-uy * side, ux * side];
}
