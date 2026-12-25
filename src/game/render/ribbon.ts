/** P03: a bounded tapered ribbon through a moving point's recent path (flight wake, dash smear). A fixed ring of samples; drawing is two fill passes (edge, core)
 *  of quads made from triangle pairs, widest and brightest at the newest sample and fading toward the tail. No allocation per frame. */
import type Phaser from 'phaser';

export class Ribbon {
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly t: Float32Array;
  private n = 0;
  constructor(private readonly cap = 16) {
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.t = new Float32Array(cap);
  }
  clear() {
    this.n = 0;
  }
  push(x: number, y: number, t: number) {
    if (this.n > 0) {
      const j = (this.n - 1) % this.cap;
      if (Math.hypot(x - this.x[j], y - this.y[j]) < 2) {
        this.t[j] = t;
        return;
      }
    }
    const k = this.n % this.cap;
    this.x[k] = x;
    this.y[k] = y;
    this.t[k] = t;
    this.n++;
  }
  /** `span` = seconds of path shown; `width` = half-width at the head (px); `amount` 0..1 scales width and alpha */
  draw(g: Phaser.GameObjects.Graphics, now: number, span: number, width: number, amount: number, core: number, edge: number) {
    const n = Math.min(this.n, this.cap);
    if (n < 3 || amount < 0.05) return;
    for (const [col, wMul, aMul] of [
      [edge, 1, 0.42],
      [core, 0.42, 0.8],
    ] as const) {
      let px = 0,
        py = 0,
        pu = 0,
        have = false;
      for (let k = 0; k < n; k++) {
        const j = (this.n - 1 - k + this.cap * 4) % this.cap,
          u = (now - this.t[j]) / span;
        if (u > 1) break;
        const x = this.x[j],
          y = this.y[j];
        if (have) {
          const dx = x - px,
            dy = y - py,
            l = Math.hypot(dx, dy) || 1,
            nx = -dy / l,
            ny = dx / l,
            w0 = (1 - pu) * width * wMul * amount,
            w1 = (1 - u) * width * wMul * amount;
          g.fillStyle(col, (1 - pu) * aMul * Math.min(1, amount * 1.6))
            .fillTriangle(px + nx * w0, py + ny * w0, x + nx * w1, y + ny * w1, x - nx * w1, y - ny * w1)
            .fillTriangle(px + nx * w0, py + ny * w0, x - nx * w1, y - ny * w1, px - nx * w0, py - ny * w0);
        }
        px = x;
        py = y;
        pu = u;
        have = true;
      }
    }
  }
}
