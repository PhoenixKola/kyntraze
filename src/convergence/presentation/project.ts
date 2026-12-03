/** The one board-to-screen transform. Sprites, shadows, cell highlights, hit areas, drag targets, projectile ends, damage numbers and the DOM cell buttons all go through `Projection`; nothing else may place a board object on screen. Orientation `flip` is the half-turn view of the second seat. */
import { CELLS, centre, cellId, colOf, rowOf } from '../core/hex';

export interface Insets { top: number; bottom: number; left: number; right: number }
export interface Size { w: number; h: number }
/** vertical squash of the board plane (tilt) and how much smaller the far row is than the near row */
export const TILT = 0.58, DEPTH_FAR = 0.9, HEX_H = 1.1547;
const BX = 3.25, BY = (7 * 0.8660254) / 2;   // centre of the board in cell units

export class Projection {
  readonly cw: number; readonly cx: number; readonly cy: number; readonly flip: boolean;
  constructor(readonly size: Size, readonly insets: Insets, flip = false) {
    this.flip = flip;
    const aw = Math.max(40, size.w - insets.left - insets.right), ah = Math.max(40, size.h - insets.top - insets.bottom);
    this.cw = Math.max(24, Math.min(aw / 7.9, ah / (7.2 * TILT + 1.15)));
    this.cx = insets.left + aw / 2;
    this.cy = insets.top + ah * 0.5 + this.cw * 0.5;   // the headroom above the far row holds the sprites standing on it
  }
  /** unit scale at a board depth (0 far .. 7 near rows, in row units) */
  depthScale(row: number) { return DEPTH_FAR + (1 - DEPTH_FAR) * (row / 7); }
  /** a point in cell units (x right, y down) to screen pixels */
  at(x: number, y: number): { x: number; y: number; s: number } {
    if (this.flip) { x = 6.5 - x; y = 7 * 0.8660254 - y; }
    const row = y / 0.8660254, s = this.depthScale(row);
    return { x: this.cx + (x - BX) * this.cw * s, y: this.cy + (y - BY) * this.cw * TILT * (0.5 + 0.5 * s) * 1, s: s * this.cw };
  }
  cell(id: number) { const c = centre(id); return this.at(c.x, c.y); }
  /** the six corners of a cell on screen, for drawing and hit testing */
  corners(id: number): { x: number; y: number }[] {
    const c = centre(id), out: { x: number; y: number }[] = [];
    for (let k = 0; k < 6; k++) { const a = (Math.PI / 180) * (60 * k - 30), r = 0.5774; out.push(this.at(c.x + r * Math.cos(a) * 1.0, c.y + r * Math.sin(a) * 1.0)); }
    return out;
  }
  /** the exact box of a cell's outline plus the matching clip-path, for the DOM buttons that carry focus, hover and taps */
  rect(id: number): { left: number; top: number; width: number; height: number; clip: string } {
    const k = this.corners(id), xs = k.map(q => q.x), ys = k.map(q => q.y), l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, h = Math.max(...ys) - t;
    return { left: l, top: t, width: w, height: h, clip: `polygon(${k.map(q => `${(((q.x - l) / w) * 100).toFixed(1)}% ${(((q.y - t) / h) * 100).toFixed(1)}%`).join(',')})` };
  }
  /** inverse: the cell under a screen point (inside the hex outline), or -1 */
  cellAt(px: number, py: number): number {
    let best = -1, bd = Infinity;
    for (let id = 0; id < CELLS; id++) { const p = this.cell(id), d = (p.x - px) ** 2 + ((p.y - py) * 1.6) ** 2; if (d < bd) { bd = d; best = id; } }
    if (best < 0) return -1; return inside(this.corners(best), px, py) ? best : -1;
  }
}
function inside(poly: { x: number; y: number }[], x: number, y: number): boolean {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c;
}
export const cellKey = (c: number, r: number) => cellId(c, r);
export const colRow = (id: number) => [colOf(id), rowOf(id)] as const;
