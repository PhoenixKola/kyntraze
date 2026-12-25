/** Walkable-area maths for the zone maps (all coordinates are in the 1536x1024 art space). Pure: point-in-polygon, collision slide and grid pathfinding. */
export interface Pt {
  x: number;
  y: number;
}
export const MAP_W = 1536,
  MAP_H = 1024;
export function inPoly(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
export const inAny = (p: Pt, polys: Pt[][]) => polys.some(q => inPoly(p, q));
/** Walkable test with a small dilation so adjacent traced polygons that nearly touch still connect. */
export const walkable = (p: Pt, polys: Pt[][], pad = 8) =>
  inAny(p, polys) ||
  inAny({ x: p.x + pad, y: p.y }, polys) ||
  inAny({ x: p.x - pad, y: p.y }, polys) ||
  inAny({ x: p.x, y: p.y + pad }, polys) ||
  inAny({ x: p.x, y: p.y - pad }, polys);
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** Moves from `from` by (dx,dy), sliding along edges: tries the full move, then each axis alone. */
export function slide(from: Pt, dx: number, dy: number, walk: Pt[][], blocked: (p: Pt) => boolean = () => false): Pt {
  const ok = (p: Pt) => walkable(p, walk) && !blocked(p);
  const full = { x: from.x + dx, y: from.y + dy };
  if (ok(full)) return full;
  const hx = { x: from.x + dx, y: from.y },
    hy = { x: from.x, y: from.y + dy };
  if (dx && ok(hx)) return hx;
  if (dy && ok(hy)) return hy;
  return from;
}
export interface Grid {
  cell: number;
  cols: number;
  rows: number;
  ok: boolean[];
}
export function buildGrid(walk: Pt[][], cell = 16): Grid {
  const cols = Math.ceil(MAP_W / cell),
    rows = Math.ceil(MAP_H / cell),
    ok: boolean[] = new Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) ok[r * cols + c] = walkable({ x: c * cell + cell / 2, y: r * cell + cell / 2 }, walk);
  return { cell, cols, rows, ok };
}
const nearestOk = (g: Grid, p: Pt): [number, number] | null => {
  const c0 = Math.min(g.cols - 1, Math.max(0, Math.floor(p.x / g.cell))),
    r0 = Math.min(g.rows - 1, Math.max(0, Math.floor(p.y / g.cell)));
  if (g.ok[r0 * g.cols + c0]) return [c0, r0];
  for (let d = 1; d < 40; d++)
    for (let r = r0 - d; r <= r0 + d; r++)
      for (let c = c0 - d; c <= c0 + d; c++) {
        if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) continue;
        if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== d) continue;
        if (g.ok[r * g.cols + c]) return [c, r];
      }
  return null;
};
/** 8-connected BFS over the walkable grid; returns waypoints (cell centres) from `from` to the nearest walkable cell to `to`, or [] when unreachable. */
export function findPath(g: Grid, from: Pt, to: Pt): Pt[] {
  const s = nearestOk(g, from),
    t = nearestOk(g, to);
  if (!s || !t) return [];
  const idx = (c: number, r: number) => r * g.cols + c,
    prev = new Int32Array(g.cols * g.rows).fill(-2),
    q: number[] = [idx(s[0], s[1])];
  prev[q[0]] = -1;
  const goal = idx(t[0], t[1]);
  const N = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let h = 0; h < q.length && prev[goal] === -2; h++) {
    const cur = q[h],
      cc = cur % g.cols,
      cr = (cur - cc) / g.cols;
    for (const [dc, dr] of N) {
      const nc = cc + dc,
        nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const ni = idx(nc, nr);
      if (prev[ni] !== -2 || !g.ok[ni]) continue;
      if (dc && dr && (!g.ok[idx(cc + dc, cr)] || !g.ok[idx(cc, cr + dr)])) continue;
      prev[ni] = cur;
      q.push(ni);
    }
  }
  if (prev[goal] === -2) return [];
  const path: Pt[] = [];
  for (let c = goal; c !== -1; c = prev[c])
    path.push({ x: (c % g.cols) * g.cell + g.cell / 2, y: Math.floor(c / g.cols) * g.cell + g.cell / 2 });
  path.reverse();
  return path.slice(1);
}
export const depthScale = (y: number, near = 1.15, far = 0.8) => far + (near - far) * Math.min(1, Math.max(0, y / MAP_H));
