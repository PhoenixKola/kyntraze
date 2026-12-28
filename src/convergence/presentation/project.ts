/** The one board-to-screen transform. Sprites, shadows, cell highlights, hit areas, drag targets, projectile ends, damage numbers and the DOM cell buttons all go through `Projection`; nothing else may place a board object on screen. Orientation `flip` is the half-turn view of the second seat. */
import { CELLS, centre } from '../core/hex';

export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}
export interface Size {
  w: number;
  h: number;
}
/** TILT: how much of a row's depth is seen; FAR: size of the far row against the near row. A true perspective, so straight lines stay straight; art/convergence/board/build.py warps the painted arenas with the same two numbers */
const TILT = 0.66,
  FAR = 0.79;
const BX = 3.25,
  ROW = 0.8660254,
  DEPTH = (7 * ROW * TILT) / (1 - FAR),
  MID = (1 + FAR) / 2;
const scaleAt = (row: number) => 1 / (1 / FAR + ((1 - 1 / FAR) * row) / 7),
  depthAt = (row: number) => DEPTH * (scaleAt(row) - MID);
/** the tiled area in cell widths from the board centre, the headroom that holds the sprites on the far row, and the foot under the near one */
const TOP = depthAt(-2 / 3),
  BOT = depthAt(7 + 2 / 3),
  HEAD = 0.95,
  FOOT = 0.1,
  WIDE = 7.8;

export class Projection {
  readonly cw: number;
  readonly cx: number;
  readonly cy: number;
  readonly flip: boolean;
  constructor(
    readonly size: Size,
    readonly insets: Insets,
    flip = false,
  ) {
    this.flip = flip;
    const aw = Math.max(40, size.w - insets.left - insets.right),
      ah = Math.max(40, size.h - insets.top - insets.bottom),
      tall = HEAD + BOT - TOP + FOOT;
    this.cw = Math.max(24, Math.min(aw / WIDE, ah / tall));
    this.cx = insets.left + aw / 2;
    this.cy = insets.top + (ah - tall * this.cw) / 2 + (HEAD - TOP) * this.cw;
  }
  /** unit scale at a board depth (0 far .. 7 near rows, in row units) */
  depthScale(row: number) {
    return scaleAt(row);
  }
  /** a point in cell units (x right, y down) to screen pixels */
  at(x: number, y: number): { x: number; y: number; s: number } {
    if (this.flip) {
      x = 6.5 - x;
      y = 7 * ROW - y;
    }
    const row = y / ROW,
      s = scaleAt(row);
    return { x: this.cx + (x - BX) * this.cw * s, y: this.cy + depthAt(row) * this.cw, s: s * this.cw };
  }
  cell(id: number) {
    const c = centre(id);
    return this.at(c.x, c.y);
  }
  /** the six corners of a cell on screen, for drawing and hit testing; `grow` shrinks or widens the outline on the floor */
  corners(id: number, grow = 1): { x: number; y: number }[] {
    const c = centre(id),
      out: { x: number; y: number }[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 180) * (60 * k - 30),
        r = 0.5774 * grow;
      out.push(this.at(c.x + r * Math.cos(a), c.y + r * Math.sin(a)));
    }
    return out;
  }
  /** the exact box of a cell's outline plus the matching clip-path, for the DOM buttons that carry focus, hover and taps */
  rect(id: number): { left: number; top: number; width: number; height: number; clip: string } {
    const k = this.corners(id),
      xs = k.map(q => q.x),
      ys = k.map(q => q.y),
      l = Math.min(...xs),
      t = Math.min(...ys),
      w = Math.max(...xs) - l,
      h = Math.max(...ys) - t;
    return {
      left: l,
      top: t,
      width: w,
      height: h,
      clip: `polygon(${k.map(q => `${(((q.x - l) / w) * 100).toFixed(1)}% ${(((q.y - t) / h) * 100).toFixed(1)}%`).join(',')})`,
    };
  }
  /** inverse: the cell under a screen point (inside the hex outline), or -1 */
  cellAt(px: number, py: number): number {
    for (let id = 0; id < CELLS; id++) {
      const p = this.cell(id);
      if (Math.abs(p.x - px) < p.s && Math.abs(p.y - py) < p.s && inside(this.corners(id), px, py)) return id;
    }
    return -1;
  }
  /** the unit under a point, by its body as well as its cell; the body whose middle is nearest wins */
  unitAt(cells: readonly number[], px: number, py: number): number {
    const on = this.cellAt(px, py);
    if (cells.includes(on)) return on;
    let best = -1,
      near = Number.POSITIVE_INFINITY;
    for (const id of cells) {
      const p = this.cell(id),
        dx = (px - p.x) / p.s,
        dy = (py - (p.y - p.s * 0.45)) / p.s;
      if (Math.abs(dx) > 0.46 || Math.abs(dy) > 0.8) continue;
      const d = dx * dx + dy * dy * 0.5;
      if (d < near) {
        near = d;
        best = id;
      }
    }
    return best;
  }
}
function inside(poly: { x: number; y: number }[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
