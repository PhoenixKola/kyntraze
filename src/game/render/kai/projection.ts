/** Kai's Arcane Target Projection: the exact hit footprint of every aimed / placed Kai ability, computed from the same sim helpers and formulas the hit tests use.
 *  Pure (no Phaser): the renderer draws these shapes and nothing larger; tests pin them to the sim rules. Footprints are on the sim plane (true circles / rectangles), like the shared enemy telegraphs. */
import type { Cast, GameState } from '../../../sim/GameState';
import { BEAM, SPHERE } from '../../../content/abilities';
import { CANNON, CARRY, DRAGON } from '../../../content/cometheart';
import { CRUCIBLE, METEOR } from '../../../content/kaiKit';
import { blocked } from '../../../sim/CollisionSystem';
import { RIFT } from '../../../content/stillfire';
import { cannonHalfWidth } from '../../../sim/AbilitySystem';
import { beamLength, beamOrigin } from '../../../sim/bodyPoints';
import { reversalReach } from '../../../sim/ApexSystem';

/** A straight footprint from (ox, oy) along the unit (dx, dy): `len` long, `hw` half wide. `maxLen` is the unobstructed range, so `len < maxLen` means a wall cut it short. */
export interface LaneShape {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  len: number;
  maxLen: number;
  hw: number;
}
export interface CircleShape {
  x: number;
  y: number;
  r: number;
}
/** Celestial Dragonbreaker (earned R, UltimateSystem): strikes on the locked point at these times / radii, then a cannon from Kai's position along the locked direction (not wall-clipped). Pinned to the sim by a test. */
export const DRAGONBREAKER = { strikeT: [0.5, 0.9, 1.3], strikeR: [110, 150, 190], cannonT: 1.7, len: 720, hw: 60 } as const;

export const RIFT_TIER = (charge: number) => (charge >= RIFT.tier2At ? 2 : charge >= RIFT.tier1At ? 1 : 0);
const lane = (o: { x: number; y: number }, dx: number, dy: number, max: number, hw: number): LaneShape => ({
  ox: o.x,
  oy: o.y,
  dx,
  dy,
  len: beamLength(o.x, o.y, dx, dy, max),
  maxLen: max,
  hw,
});

/** Fracture Lance while charging / held, and while firing (the fired lane keeps the release length). Same width rule as `beamPulse`. */
export function lanceLane(s: GameState, c: Cast): LaneShape {
  const hold = Math.min(1, (c.charge ?? 0) / BEAM.holdMax),
    hw = BEAM.halfWidth * s.mods.beamWidth * (c.form ? BEAM.formWidth : 1) * (1 + 0.8 * hold);
  const o = beamOrigin(s, c);
  const l = lane(o, c.dirX, c.dirY, BEAM.length, hw);
  if (c.released) l.len = c.len;
  return l;
}
/** Silver Rift: the tier the current charge has reached (or the released tier), its half width with Wide Lance, and the ray to the first wall (`rayLength` in ApexSystem is the same 8 px march). */
export function riftLane(s: GameState, c: Cast): LaneShape & { tier: number; charge: number } {
  const charge = c.released ? (c.charge ?? 0) : c.t,
    tier = c.released ? (c.tier ?? 0) : RIFT_TIER(charge);
  const l = lane(beamOrigin(s, c), c.dirX, c.dirY, RIFT.length, RIFT.halfWidth[tier] * s.mods.beamWidth);
  if (c.released) l.len = c.len;
  return { ...l, tier, charge };
}
/** Cometbreaker Cannon: the current half width (`cannonHalfWidth` at the beam's age; the opening width before release) and the full opened width it will reach. */
export function cannonLane(s: GameState, c: Cast): LaneShape & { hwOpen: number; tf: number } {
  const tf = c.released ? Math.max(0, c.t - CANNON.gather) : 0;
  const l = lane(beamOrigin(s, c), c.dirX, c.dirY, CANNON.length, cannonHalfWidth(s, tf));
  if (c.released) l.len = c.len;
  return { ...l, hwOpen: CANNON.halfWidth1 * s.mods.sphereRadius, tf };
}
/** Dragonfang Rush: the lane the dragon's head sweeps from where Kai started (`c.sx/sy`); hits are not wall-limited, so neither is this. `dragonHead` peaks at reach + lunge + 28. */
export function dragonLane(s: GameState, c: Cast): LaneShape {
  const reach = DRAGON.reach + CARRY.afterburnReach * s.mods.beamLinger + DRAGON.lungeDist + 28;
  return { ox: c.sx, oy: c.sy, dx: c.dirX, dy: c.dirY, len: reach, maxLen: reach, hw: DRAGON.halfWidth * s.mods.beamWidth };
}
/** Meteor Drive: the strike circle of every beat not yet thrown, walking the body forward in four wall-checked sub-steps exactly as `castMeteor` does (the last beat is the heavy one). */
export function meteorBeats(s: GameState, c: Cast, done: number): (CircleShape & { beat: number; last: boolean })[] {
  const p = s.player,
    out: (CircleShape & { beat: number; last: boolean })[] = [];
  let x = p.x,
    y = p.y;
  for (let b = done; b < METEOR.beats; b++) {
    for (let sub = 0; sub < 4; sub++) {
      const nx = x + (c.dirX * METEOR.step) / 4,
        ny = y + (c.dirY * METEOR.step) / 4;
      if (blocked(nx, ny, p.radius)) break;
      x = nx;
      y = ny;
    }
    const last = b === METEOR.beats - 1;
    out.push({ x: x + c.dirX * 30, y: y + c.dirY * 30, r: last ? METEOR.finalReach : METEOR.reach, beat: b, last });
  }
  return out;
}
/** Nova Bloom landing zone (as `detonate`). */
export const novaCircle = (s: GameState, x: number, y: number, form: number): CircleShape => ({
  x,
  y,
  r: SPHERE.radius * s.mods.sphereRadius * (form ? SPHERE.formRadius : 1),
});
/** Sunfall Crucible before it lands (cast wind-up): the zone `crucibleR` will create at the cast target. */
export const crucibleCircle = (s: GameState, c: Cast): CircleShape & { finalR: number } => {
  const r = CRUCIBLE.radius * s.mods.sphereRadius;
  return { x: c.tx, y: c.ty, r, finalR: r * CRUCIBLE.finalRadiusMul };
};
/** Instinct Reversal: Kai's reach and the foes `reversalTargets` would accept right now (same filter, same order key: distance then id). */
export function reversalSense(s: GameState): CircleShape & { targets: { id: number; x: number; y: number; r: number }[] } {
  const p = s.player,
    R = reversalReach(s);
  const targets = s.enemies
    .filter(e => e.hp > 0 && !e.ai?.invuln && !(e.part && e.part.role === 'decoy') && Math.hypot(e.x - p.x, e.y - p.y) <= R + e.radius)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y) || a.id - b.id)
    .map(e => ({ id: e.id, x: e.x, y: e.y, r: e.radius }));
  return { x: p.x, y: p.y, r: R, targets };
}
/** The four corners of a lane (origin-left, origin-right, end-right, end-left). */
export function laneCorners(l: LaneShape): [number, number][] {
  const nx = -l.dy,
    ny = l.dx,
    ex = l.ox + l.dx * l.len,
    ey = l.oy + l.dy * l.len;
  return [
    [l.ox + nx * l.hw, l.oy + ny * l.hw],
    [l.ox - nx * l.hw, l.oy - ny * l.hw],
    [ex - nx * l.hw, ey - ny * l.hw],
    [ex + nx * l.hw, ey + ny * l.hw],
  ];
}
/** Does a point (plus a radius) fall inside the lane the same way the sim's lane tests decide it? */
export function laneContains(l: LaneShape, x: number, y: number, r = 0): boolean {
  const ex = x - l.ox,
    ey = y - l.oy,
    along = ex * l.dx + ey * l.dy;
  return along >= -r && along <= l.len + r && Math.abs(ex * -l.dy + ey * l.dx) <= l.hw + r;
}
