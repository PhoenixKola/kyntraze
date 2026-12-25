/** The authored exploration maps (areas.json, traced over each painted map) with the walking rules on top of them. Pure: no Phaser, no DOM. Coordinates are map pixels at the feet. */
import data from './areas.json';
import type { AreaId } from './steps';

export type Point = [number, number];
export interface AreaDef {
  name: string;
  music: string;
  map: string;
  spawn: Point;
  gate: Point;
  rest: Point;
  tint: string;
  walk: Point[][];
  blocked: Point[][] /** round obstacles [x, y, radius] */;
  solids: [number, number, number][];
  npcs: Record<string, Point>;
  markers: Record<string, Point>;
  parts: Record<string, Point>;
}
export const AREAS = data as unknown as Record<AreaId, AreaDef>;
export const MAP_W = 1536,
  MAP_H = 1024;
/** sprites shrink a little with distance up the painted three-quarter view */
export const depthScale = (y: number) => 0.78 + 0.22 * Math.max(0, Math.min(1, y / MAP_H));

function inside(poly: Point[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
export function walkable(a: AreaDef, x: number, y: number): boolean {
  if (!a.walk.some(p => inside(p, x, y))) return false;
  if (a.blocked.some(p => inside(p, x, y))) return false;
  return !a.solids.some(([sx, sy, r]) => (x - sx) ** 2 + ((y - sy) / 0.6) ** 2 < r * r);
}
/** One movement step that slides along edges: the full step, else each axis alone, else a deflected step. */
export function move(a: AreaDef, x: number, y: number, dx: number, dy: number): Point {
  const len = Math.hypot(dx, dy);
  if (!len) return [x, y];
  const steps = Math.max(1, Math.ceil(len / 4)),
    sx = dx / steps,
    sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (walkable(a, x + sx, y + sy)) {
      x += sx;
      y += sy;
      continue;
    }
    const turn = (rad: number): Point => [x + (sx * Math.cos(rad) - sy * Math.sin(rad)), y + (sx * Math.sin(rad) + sy * Math.cos(rad))];
    const tries: Point[] = [turn(0.6), turn(-0.6), turn(1.15), turn(-1.15), [x + sx, y], [x, y + sy]];
    const ok = tries.find(([nx, ny]) => Math.hypot(nx - x, ny - y) > 0.5 && walkable(a, nx, ny));
    if (!ok) break;
    [x, y] = ok;
  }
  return [x, y];
}
const CELL = 8;
/** Shortest walking route between two points on an 8 px grid (used by click-to-move and by the reachability test). Returns way-points, or null when there is no route. */
export function route(a: AreaDef, from: Point, to: Point, near = 0): Point[] | null {
  const cols = Math.ceil(MAP_W / CELL),
    key = (cx: number, cy: number) => cy * cols + cx;
  const at = (cx: number, cy: number): Point => [cx * CELL + CELL / 2, cy * CELL + CELL / 2];
  const sx = Math.floor(from[0] / CELL),
    sy = Math.floor(from[1] / CELL);
  const prev = new Map<number, number>([[key(sx, sy), -1]]),
    queue: number[] = [key(sx, sy)];
  const reach = Math.max(CELL, near);
  for (let head = 0; head < queue.length; head++) {
    const k = queue[head],
      cx = k % cols,
      cy = Math.floor(k / cols),
      [px, py] = at(cx, cy);
    if (Math.hypot(px - to[0], py - to[1]) <= reach) {
      const path: Point[] = [];
      for (let c = k; c >= 0; c = prev.get(c)!) path.push(at(c % cols, Math.floor(c / cols)));
      path.reverse();
      path.shift();
      if (walkable(a, to[0], to[1])) path.push(to);
      return path;
    }
    for (const [ox, oy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const nx = cx + ox,
        ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= cols || ny * CELL >= MAP_H) continue;
      const nk = key(nx, ny);
      if (prev.has(nk)) continue;
      const [wx, wy] = at(nx, ny);
      if (!walkable(a, wx, wy)) continue;
      prev.set(nk, k);
      queue.push(nk);
    }
  }
  return null;
}
/** The nearest standable point to `p` (a saved position that no longer fits the map falls back to the entrance). */
export function settlePoint(a: AreaDef, x: number, y: number): Point {
  return x >= 0 && walkable(a, x, y) ? [x, y] : [a.spawn[0], a.spawn[1]];
}
export const REACH = 70;
