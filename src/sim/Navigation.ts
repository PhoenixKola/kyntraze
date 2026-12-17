import { RULES } from '../core/Rules';
import type { ArenaId, Obstacle } from '../content/arenas';
import type { Enemy } from './GameState';
import { activeArena, arenaCollision, blocked } from './CollisionSystem';

/** Ground navigation for ordinary foes around static props. A coarse clearance grid per arena and radius bucket (built once, immutable) and a cost field
 *  toward a target cell (a pure function of arena, bucket and cell, kept in a small cache), so routing never depends on when or how often it was asked. */
const CELL = 32, COLS = Math.ceil(RULES.worldWidth / CELL), ROWS = Math.ceil(RULES.worldHeight / CELL), N = COLS * ROWS;
const ORTHO = 2, DIAG = 3, UNSET = 0xffff, FIELD_CACHE = 12;
interface Grid { free: Uint8Array; fields: Map<number, Uint16Array> }
const grids = new Map<string, Grid>();
const bucketOf = (r: number) => Math.ceil(r / 8) * 8;

function clear(obs: readonly Obstacle[], inset: number, x: number, y: number, r: number) {
  if (x < r + inset || y < r + inset || x > RULES.worldWidth - r - inset || y > RULES.worldHeight - r - inset) return false;
  for (const o of obs) { const cx = Math.min(Math.max(x, o.x), o.x + o.w), cy = Math.min(Math.max(y, o.y), o.y + o.h); if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return false; }
  return true;
}
function gridFor(id: ArenaId, radius: number): Grid {
  const b = bucketOf(radius), key = `${id}:${b}`; let g = grids.get(key);
  if (g) return g;
  const { obstacles, inset } = arenaCollision(id), free = new Uint8Array(N);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) free[j * COLS + i] = clear(obstacles, inset, i * CELL + CELL / 2, j * CELL + CELL / 2, b + 2) ? 1 : 0;
  g = { free, fields: new Map() }; grids.set(key, g); return g;
}
const cellAt = (x: number, y: number) => Math.min(ROWS - 1, Math.max(0, Math.floor(y / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

/** The goal cells: the target's own cell, or when the target stands where this body cannot (over or against a prop), the nearest ring of open cells around it. */
function seeds(g: Grid, target: number): number[] {
  if (g.free[target]) return [target];
  const ti = target % COLS, tj = (target - ti) / COLS;
  for (let r = 1; r <= 12; r++) {
    const ring: number[] = [];
    for (let j = tj - r; j <= tj + r; j++) for (let i = ti - r; i <= ti + r; i++) {
      if (Math.max(Math.abs(i - ti), Math.abs(j - tj)) !== r || i < 0 || j < 0 || i >= COLS || j >= ROWS) continue;
      if (g.free[j * COLS + i]) ring.push(j * COLS + i);
    }
    if (ring.length) return ring;
  }
  return [target];
}
/** Chamfer cost (2 straight, 3 diagonal, no corner cutting) from every reachable free cell to the target cell; a target standing inside a prop's clearance seeds from it anyway. */
function fieldFor(g: Grid, target: number): Uint16Array {
  let f = g.fields.get(target);
  if (f) { g.fields.delete(target); g.fields.set(target, f); return f; }
  f = new Uint16Array(N).fill(UNSET);
  const heads: number[][] = [seeds(g, target)]; for (const c of heads[0]) f[c] = 0;
  // bucketed Dijkstra over small integer costs: buckets are cost values, processed in order, so the result is exact and deterministic
  for (let c = 0; c < heads.length; c++) {
    const list = heads[c]; if (!list) continue;
    for (let k = 0; k < list.length; k++) {
      const cur = list[k]; if (f[cur] !== c) continue;
      const ci = cur % COLS, cj = (cur - ci) / COLS;
      for (let d = 0; d < 8; d++) {
        const ni = ci + DI[d], nj = cj + DJ[d]; if (ni < 0 || nj < 0 || ni >= COLS || nj >= ROWS) continue;
        const n = nj * COLS + ni; if (!g.free[n]) continue;
        if (d >= 4 && (!g.free[cj * COLS + ni] || !g.free[nj * COLS + ci])) continue;
        const nc = c + (d >= 4 ? DIAG : ORTHO); if (nc >= f[n]) continue;
        f[n] = nc; (heads[nc] ??= []).push(n);
      }
    }
  }
  g.fields.set(target, f);
  if (g.fields.size > FIELD_CACHE) g.fields.delete(g.fields.keys().next().value!);
  return f;
}

/** Whether a body of `radius` can travel the straight segment (x,y)->(ax,ay) in the active arena (sampled every 6 px). */
function sweepOpen(x: number, y: number, ax: number, ay: number, radius: number) {
  const len = Math.hypot(ax - x, ay - y), n = Math.max(1, Math.ceil(len / 6));
  for (let k = 1; k <= n; k++) if (blocked(x + (ax - x) * k / n, y + (ay - y) * k / n, radius)) return false;
  return true;
}
const LOOK = 6, CX = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071], CY = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
const path = new Int32Array(LOOK);

/** The direction an ordinary foe of `radius` at (x,y) should walk to reach (tx,ty) around the active arena's props; {0,0} when it already stands at the goal, null when no route exists.
 *  It walks the cost field downhill a few cells and aims at the farthest of them it can reach in a straight line, so the heading is steady and never cuts a corner;
 *  when even the next cell is not in a straight line (hugging a corner) it takes the open compass heading closest to it. */
export function routeToward(x: number, y: number, radius: number, tx: number, ty: number): { x: number; y: number } | null {
  const g = gridFor(activeArena(), radius), f = fieldFor(g, cellAt(tx, ty));
  let cur = cellAt(x, y), n = 0;
  for (let step = 0; step < LOOK && (f[cur] > 0 || step === 0); step++) {
    const ci = cur % COLS, cj = (cur - ci) / COLS; let next = -1, bv = f[cur];
    for (let d = 0; d < 8; d++) {
      const ni = ci + DI[d], nj = cj + DJ[d]; if (ni < 0 || nj < 0 || ni >= COLS || nj >= ROWS) continue;
      const c = nj * COLS + ni; if (f[c] < bv) { bv = f[c]; next = c; }
    }
    if (next < 0) break; path[n++] = cur = next;
  }
  if (!n) {
    if (f[cur] !== 0) return null;
    if (!g.free[cellAt(tx, ty)]) return { x: 0, y: 0 };   // the goal ring of a target nobody can stand on: wait here
    const m = Math.hypot(tx - x, ty - y); return m < 0.5 ? { x: 0, y: 0 } : { x: (tx - x) / m, y: (ty - y) / m };
  }
  const cx = (c: number) => (c % COLS) * CELL + CELL / 2, cy = (c: number) => Math.floor(c / COLS) * CELL + CELL / 2;
  for (let k = n - 1; k >= 0; k--) {
    const ax = cx(path[k]), ay = cy(path[k]), m = Math.hypot(ax - x, ay - y);
    if (m > 0.5 && sweepOpen(x, y, ax, ay, radius)) return { x: (ax - x) / m, y: (ay - y) / m };
  }
  const wx = cx(path[0]) - x, wy = cy(path[0]) - y; let best = -1, bd = -2;
  for (let d = 0; d < 8; d++) { const dot = CX[d] * wx + CY[d] * wy; if (dot > bd && !blocked(x + CX[d] * 3, y + CY[d] * 3, radius)) { bd = dot; best = d; } }
  return best < 0 || bd <= 0 ? null : { x: CX[best], y: CY[best] };
}

const stepOpen = (x: number, y: number, radius: number, dx: number, dy: number, len: number) => !blocked(x + dx * len, y + dy * len, radius);
/** A bolt-sized line from (x,y) to (tx,ty) clears every prop (enemy bolts end on props). */
const lineOfFire = (x: number, y: number, tx: number, ty: number) => { const n = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 12)); for (let k = 1; k < n; k++) if (blocked(x + (tx - x) * k / n, y + (ty - y) * k / n, 3)) return false; return true; };

/** Static props, not crowds, decide routing. While an ordinary foe's own heading (mx,my) is walled off it follows the arena route toward its target when it is
 *  pursuing, or turns along the wall to its fixed side when it is spacing (backing off, strafing), and keeps the routed heading for ROUTE_HOLD after the wall clears
 *  so it never flips between the two every tick. A foe whose bolts need a clear line (`needsLine`) and has none routes toward the target until it has held one for LINE_HOLD.
 *  Returns a unit heading to use instead, or null when the caller's own heading stands; speed, target, attacks and timings stay the caller's. */
const ROUTE_HOLD = 0.45, LINE_HOLD = 0.6;
export function steerAround(e: Enemy, tp: { x: number; y: number }, mx: number, my: number, v: { x: number; y: number }, step: number, dt: number, needsLine = false): { x: number; y: number } | null {
  let pursuing = mx * v.x + my * v.y > 0.2, own = true;
  if (needsLine && !pursuing) {
    if (!lineOfFire(e.x, e.y, tp.x, tp.y)) e.lineT = LINE_HOLD; else if (e.lineT! > 0) e.lineT! -= dt;
    if (e.lineT! > 0) { e.navT = ROUTE_HOLD; mx = v.x; my = v.y; pursuing = true; own = false; }
  }
  const open = stepOpen(e.x, e.y, e.radius, mx, my, Math.max(2, step));
  if (open && !(e.navT! > 0)) return null;
  e.navT = open ? e.navT! - dt : ROUTE_HOLD;
  if (pursuing) { const r = routeToward(e.x, e.y, e.radius, tp.x, tp.y); if (r) { if (!r.x && !r.y) e.navT = ROUTE_HOLD; return r; } }
  if (open) return own ? null : { x: mx, y: my };
  const s = e.id % 2 === 0 ? 1 : -1, ax = -my * s, ay = mx * s;
  return stepOpen(e.x, e.y, e.radius, ax, ay, Math.max(2, step)) ? { x: ax, y: ay } : { x: -ax, y: -ay };
}
