/** The small steps every hero kit is built from: finding a target, aiming, pushing, starting a cast and reporting it. */
import type { GameState, Face, Enemy, HeroCast } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { freeAim } from './aim';
import { normalize, clamp } from '../core/Math';
import { blocked, slideMove } from './CollisionSystem';
import { isBoss } from '../content/enemies';
import type { HeroAct } from '../content/heroKits';
import { HERO_ANCHORS } from '../content/heroAnchors';
import { KAI_SCALE, KAI_GROUND_DY } from '../assets/kaiAnimation';

export const EVENT_CAP = 24,
  BOLT_CAP = 90;
export function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n });
  if (s.abilityEvents.length > EVENT_CAP) s.abilityEvents.splice(0, s.abilityEvents.length - EVENT_CAP);
}
export const faceOf = (dx: number, dy: number): Face =>
  Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : dy >= 0 ? 'south' : 'north';
export const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
export const nearest = (s: GameState, range: number): Enemy | null => {
  const p = s.player;
  let best: Enemy | null = null,
    bd = range * range;
  for (const e of s.enemies) {
    if (!alive(e)) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d <= bd) {
      bd = d;
      best = e;
    }
  }
  return best;
};
/** Free aim (pointer / right stick) wins; otherwise the nearest enemy in `range`; otherwise the facing. */
export function aimDir(s: GameState, range: number): { x: number; y: number } {
  const fa = freeAim(s);
  if (fa) return { x: fa.x, y: fa.y };
  const p = s.player,
    e = nearest(s, range);
  if (e) {
    const d = normalize(e.x - p.x, e.y - p.y);
    if (d.x || d.y) return d;
  }
  return normalize(p.aimX, p.aimY);
}
/** Is the straight path between two points free of walls (sampled at the player's body radius)? */
export function pathClear(x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0),
    n = Math.max(1, Math.ceil(d / 12));
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    if (blocked(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r)) return false;
  }
  return true;
}
export const driveGain = (s: GameState, amount: number) => {
  if (s.player.form === 0) s.player.drive = Math.min(100, s.player.drive + amount * s.mods.driveGain);
};
export const push = (_s: GameState, e: Enemy, dx: number, dy: number, dist: number, stagger = 0) => {
  if (isBoss(e.kind) || e.hp <= 0) return;
  const d = Math.hypot(dx, dy) || 1;
  for (let i = 0; i < 4; i++) slideMove(e, (dx / d) * dist * 4, (dy / d) * dist * 4, 0.0625); // 4 x 0.0625 s x (dist * 4 px/s) = dist px
  if (stagger > 0) e.stagger = Math.max(e.stagger, stagger);
};
export function newCast(s: GameState, act: HeroAct, dir: { x: number; y: number }, dur: number): HeroCast {
  const p = s.player;
  return {
    id: s.nextId++,
    act,
    t: 0,
    dirX: dir.x,
    dirY: dir.y,
    face: faceOf(dir.x, dir.y),
    form: p.form,
    released: false,
    dur,
    moving: s.hx.moving,
    beats: 0,
    hop: 0,
    hopT: 0,
    hops: [],
    sx: p.x,
    sy: p.y,
    tx: p.x,
    ty: p.y,
    charge: 0,
    tier: 0,
    len: 0,
    pulses: 0,
    hits: [],
  };
}
/* ------------------------------------------------------------------ hand anchors (muzzles) */
/** Where a hero's energy leaves the hands, in world px: the exported sprite hand anchors for the facing and form when they exist (needle = leading hand at the strike, lance / orb = both hands), else a casting hand a little forward of the body at chest height. */
export const hand = (s: GameState, dx: number, dy: number, forward = 24, which: 'needle' | 'lance' | 'orb' = 'needle') => {
  const set = HERO_ANCHORS[s.hero as 'ren' | 'sora']?.[s.player.form >= 1 ? 'f1' : 'base'],
    a = set?.[faceOf(dx, dy)]?.[which];
  if (a) return { x: s.player.x + a.x * KAI_SCALE, y: s.player.y + KAI_GROUND_DY + a.y * KAI_SCALE };
  return { x: s.player.x + dx * forward, y: s.player.y - 14 + dy * forward * 0.7 };
};
/** Direction from a muzzle point to the nearest enemy within `range` of the muzzle (so a shot leaves the HAND and still crosses the target), else the given fallback. */
export function aimFromMuzzle(
  s: GameState,
  ox: number,
  oy: number,
  range: number,
  fallback: { x: number; y: number },
): { x: number; y: number } {
  const fa = freeAim(s);
  if (fa) return fallback;
  let best: Enemy | null = null,
    bd = range * range;
  for (const e of s.enemies) {
    if (!alive(e)) continue;
    const d = (e.x - ox) ** 2 + (e.y - oy) ** 2;
    if (d <= bd) {
      bd = d;
      best = e;
    }
  }
  if (!best) return fallback;
  const d = normalize(best.x - ox, best.y - oy);
  return d.x || d.y ? d : fallback;
}
/** Ground target for a leap / blast: the pointer spot (or stick direction at the default range) pulled onto the densest nearby cluster; walls pull it back. */
export function pickGround(s: GameState, maxRange: number, defaultRange: number, cluster: number, bodyR: number): { x: number; y: number } {
  const p = s.player,
    fa = freeAim(s);
  let best: { x: number; y: number } | null = null,
    bestScore = -Infinity,
    pt: { x: number; y: number };
  const clampWall = (x: number, y: number) => {
    let r = Math.hypot(x - p.x, y - p.y);
    const d = normalize(x - p.x, y - p.y);
    while (r > 0 && blocked(p.x + d.x * r, p.y + d.y * r, bodyR)) r -= 10;
    return { x: p.x + d.x * r, y: p.y + d.y * r };
  };
  if (fa) {
    const r = clamp(fa.d ?? defaultRange, 70, maxRange);
    pt = clampWall(p.x + fa.x * r, p.y + fa.y * r);
  }
  const near = s.enemies.filter(e => alive(e) && Math.hypot(e.x - p.x, e.y - p.y) <= maxRange);
  for (const e of near) {
    if (fa && Math.hypot(e.x - pt!.x, e.y - pt!.y) > cluster * 0.9) continue;
    let n = 0;
    for (const o of near) if (Math.hypot(o.x - e.x, o.y - e.y) <= cluster) n++;
    const score = n * 1000 - (fa ? Math.hypot(e.x - pt!.x, e.y - pt!.y) : Math.hypot(e.x - p.x, e.y - p.y));
    if (score > bestScore) {
      bestScore = score;
      best = { x: e.x, y: e.y };
    }
  }
  if (best) return clampWall(best.x, best.y);
  if (fa) return pt!;
  const d = normalize(p.aimX, p.aimY);
  return clampWall(p.x + d.x * defaultRange, p.y + d.y * defaultRange);
}
/** The orb target with the most living foes around it: a precision blast goes where it matters, not at the average of the orbs. */
export function densestOrbTarget(s: GameState): { cx: number; cy: number } {
  const o = s.hx.orbs;
  let best = { cx: o[0].tx, cy: o[0].ty },
    bn = -1;
  const R = s.hx.orbRadius * 1.3 || 120;
  for (const q2 of o) {
    let n = 0;
    for (const e of s.enemies) if (e.hp > 0 && (e.x - q2.tx) ** 2 + (e.y - q2.ty) ** 2 <= (R + e.radius) ** 2) n++;
    if (n > bn) {
      bn = n;
      best = { cx: q2.tx, cy: q2.ty };
    }
  }
  return best;
}
