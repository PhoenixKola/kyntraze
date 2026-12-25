/** Living Nexus navigation: a rasterised walk mask per space, A* on it, and collision-safe stepping. Pure: no DOM, no clocks. Coordinates are world units (every space is 1600 x 900). */
export type Pt = [number, number];
export interface Ellipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
export interface NavDef {
  w: number;
  h: number;
  walk: Pt[];
  block: Ellipse[];
}
export const CELL = 10;

export function inPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inEllipse = (x: number, y: number, e: Ellipse) => ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 < 1;
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly mask: Uint8Array;
  constructor(readonly def: NavDef) {
    this.cols = Math.ceil(def.w / CELL);
    this.rows = Math.ceil(def.h / CELL);
    this.mask = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const x = c * CELL + CELL / 2,
          y = r * CELL + CELL / 2;
        this.mask[r * this.cols + c] = inPoly([x, y], def.walk) && !def.block.some(e => inEllipse(x, y, e)) ? 1 : 0;
      }
  }
  cell(x: number, y: number): [number, number] {
    return [Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL))), Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL)))];
  }
  walkable(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.def.w || y >= this.def.h) return false;
    const [c, r] = this.cell(x, y);
    return this.mask[r * this.cols + c] === 1;
  }
  /** The closest walkable point to (x, y), searched in growing rings; the space centre if the mask is empty. */
  nearest(x: number, y: number): Pt {
    if (this.walkable(x, y)) return [x, y];
    const [c0, r0] = this.cell(x, y);
    for (let d = 1; d < Math.max(this.cols, this.rows); d++) {
      let best: Pt | null = null,
        bd = Infinity;
      for (let r = r0 - d; r <= r0 + d; r++)
        for (let c = c0 - d; c <= c0 + d; c++) {
          if (
            Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== d ||
            c < 0 ||
            r < 0 ||
            c >= this.cols ||
            r >= this.rows ||
            !this.mask[r * this.cols + c]
          )
            continue;
          const px = c * CELL + CELL / 2,
            py = r * CELL + CELL / 2,
            dd = Math.hypot(px - x, py - y);
          if (dd < bd) {
            bd = dd;
            best = [px, py];
          }
        }
      if (best) return best;
    }
    return [this.def.w / 2, this.def.h / 2];
  }
  /** A straight segment is clear when sampled every half cell. */
  clear(a: Pt, b: Pt): boolean {
    const n = Math.max(1, Math.ceil(dist(a, b) / (CELL / 2)));
    for (let i = 0; i <= n; i++) if (!this.walkable(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
    return true;
  }
  /** One step of (dx, dy): the full move, else each axis alone (so walls slide instead of stopping). */
  step(p: Pt, dx: number, dy: number): Pt {
    if (this.walkable(p[0] + dx, p[1] + dy)) return [p[0] + dx, p[1] + dy];
    if (dx && this.walkable(p[0] + dx, p[1])) return [p[0] + dx, p[1]];
    if (dy && this.walkable(p[0], p[1] + dy)) return [p[0], p[1] + dy];
    return p;
  }
  /** A* over the mask with corner-cut prevention, then line-of-sight smoothing. Null when the goal is unreachable. */
  path(from: Pt, to: Pt): Pt[] | null {
    const s = this.nearest(from[0], from[1]),
      g = this.nearest(to[0], to[1]);
    const [sc, sr] = this.cell(s[0], s[1]),
      [gc, gr] = this.cell(g[0], g[1]),
      W = this.cols,
      N = W * this.rows;
    const gScore = new Float32Array(N).fill(Infinity),
      prev = new Int32Array(N).fill(-1),
      closed = new Uint8Array(N);
    const open: [number, number][] = [],
      push = (f: number, i: number) => {
        open.push([f, i]);
        let k = open.length - 1;
        while (k > 0) {
          const p = (k - 1) >> 1;
          if (open[p][0] <= open[k][0]) break;
          [open[p], open[k]] = [open[k], open[p]];
          k = p;
        }
      };
    const pop = () => {
      const top = open[0],
        last = open.pop()!;
      if (open.length) {
        open[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1,
            r = l + 1;
          let m = k;
          if (l < open.length && open[l][0] < open[m][0]) m = l;
          if (r < open.length && open[r][0] < open[m][0]) m = r;
          if (m === k) break;
          [open[m], open[k]] = [open[k], open[m]];
          k = m;
        }
      }
      return top;
    };
    const si = sr * W + sc,
      gi = gr * W + gc;
    gScore[si] = 0;
    push(0, si);
    while (open.length) {
      const [, i] = pop();
      if (closed[i]) continue;
      closed[i] = 1;
      if (i === gi) break;
      const c = i % W,
        r = (i / W) | 0;
      for (const [dc, dr, cost] of DIRS) {
        const nc = c + dc,
          nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= W || nr >= this.rows) continue;
        const ni = nr * W + nc;
        if (!this.mask[ni] || closed[ni]) continue;
        if (dc && dr && (!this.mask[r * W + nc] || !this.mask[nr * W + c])) continue;
        const t = gScore[i] + cost;
        if (t < gScore[ni]) {
          gScore[ni] = t;
          prev[ni] = i;
          push(t + Math.hypot(nc - gc, nr - gr), ni);
        }
      }
    }
    if (gScore[gi] === Infinity) return null;
    const cells: Pt[] = [];
    for (let i = gi; i !== -1; i = prev[i]) cells.push([(i % W) * CELL + CELL / 2, ((i / W) | 0) * CELL + CELL / 2]);
    cells.reverse();
    const out: Pt[] = [];
    let anchor: Pt = s,
      k = 0;
    while (k < cells.length) {
      let far = k;
      for (let j = cells.length - 1; j > k; j--)
        if (this.clear(anchor, cells[j])) {
          far = j;
          break;
        }
      out.push(cells[far]);
      anchor = cells[far];
      k = far + 1;
    }
    if (this.walkable(to[0], to[1])) out[out.length - 1] = to;
    return out;
  }
  reachable(a: Pt, b: Pt): boolean {
    return !!this.walkable(a[0], a[1]) && !!this.walkable(b[0], b[1]) && !!this.path(a, b);
  }
}
