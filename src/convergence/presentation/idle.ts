/** A standing motion for figures that were painted in one pose: the picture is bent, not moved, so the feet stay planted while the chest sinks and rises, the head sways and cloth and blades at the edges trail behind. */
import type Phaser from 'phaser';

export const IDLE_FRAMES = 12;
export const IDLE_SECONDS = 2.4;
const COLS = 4;
const idleKey = (sheet: string) => `${sheet}-idle`;
export interface Stance {
  /** the point between the feet, in frame pixels */ x: number;
  y: number;
  /** nothing holds a floating figure down, so it sways more */ hover: boolean;
}
const smooth = (v: number) => {
  const c = Math.max(0, Math.min(1, v));
  return c * c * (3 - 2 * c);
};
/** how far the pixel at (x, y) has travelled at `phase` (0..1). It only ever sinks from the painted pose, so a tall crest never leaves the frame */
export function idleShift(x: number, y: number, w: number, s: Stance, phase: number): { dx: number; dy: number } {
  const p = phase * Math.PI * 2,
    high = smooth((s.y - y) / s.y),
    breath = (1 - Math.cos(p)) / 2,
    side = (x - s.x) / (w / 2),
    edge = smooth((Math.abs(side) - 0.3) / 0.5) * high,
    chest = Math.sin(Math.PI * high),
    sway = s.hover ? 0.016 : 0.009;
  return {
    dx: Math.sin(p - 0.6) * high * sway * s.y + (x - s.x) * 0.022 * chest * breath,
    dy: high * breath * 0.034 * s.y + edge * 0.013 * s.y * (1 + Math.sin(p - Math.abs(side) * 2.4)),
  };
}
/** one frame of the loop, sampled smoothly from the painted pose */
export function idleFrame(src: Uint8ClampedArray, out: Uint8ClampedArray, w: number, h: number, s: Stance, phase: number) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = idleShift(x, y, w, s, phase),
        sx = x - d.dx,
        sy = y - d.dy,
        x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        fx = sx - x0,
        fy = sy - y0;
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const u = x0 + i,
            v = y0 + j;
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const q = (v * w + u) * 4,
            k = (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * src[q + 3];
          r += src[q] * k;
          g += src[q + 1] * k;
          b += src[q + 2] * k;
          a += k;
        }
      const o = (y * w + x) * 4;
      out[o] = a ? r / a : 0;
      out[o + 1] = a ? g / a : 0;
      out[o + 2] = a ? b / a : 0;
      out[o + 3] = a;
    }
}
interface Job {
  key: string;
  src: Uint8ClampedArray;
  w: number;
  h: number;
  s: Stance;
  sheet: HTMLCanvasElement;
  next: number;
}
/** Makes the loops of the figures that are actually on the board, a few milliseconds per drawn frame, so that buying a unit never stalls the game. */
export class IdleBook {
  private readonly jobs = new Map<string, Job>();
  constructor(private readonly scene: Phaser.Scene) {}
  /** the texture of the loop, or null while it is still being made */
  of(sheet: string, frame: number, s: Stance): string | null {
    const key = idleKey(sheet);
    if (this.scene.textures.exists(key)) return key;
    if (!this.jobs.has(key)) {
      const f = this.scene.textures.getFrame(sheet, frame),
        w = f.cutWidth,
        h = f.cutHeight,
        one = document.createElement('canvas'),
        c = one.getContext('2d', { willReadFrequently: true })!,
        all = document.createElement('canvas');
      one.width = w;
      one.height = h;
      c.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, w, h, 0, 0, w, h);
      all.width = w * COLS;
      all.height = h * (IDLE_FRAMES / COLS);
      this.jobs.set(key, { key, src: c.getImageData(0, 0, w, h).data, w, h, s, sheet: all, next: 0 });
    }
    return null;
  }
  work(ms = 4) {
    const end = performance.now() + ms;
    for (const j of this.jobs.values())
      do {
        const c = j.sheet.getContext('2d')!,
          img = c.createImageData(j.w, j.h);
        idleFrame(j.src, img.data, j.w, j.h, j.s, j.next / IDLE_FRAMES);
        c.putImageData(img, (j.next % COLS) * j.w, Math.floor(j.next / COLS) * j.h);
        if (++j.next === IDLE_FRAMES) {
          const t = this.scene.textures.addCanvas(j.key, j.sheet)!;
          for (let i = 0; i < IDLE_FRAMES; i++) t.add(i, 0, (i % COLS) * j.w, Math.floor(i / COLS) * j.h, j.w, j.h);
          this.jobs.delete(j.key);
          break;
        }
        if (performance.now() > end) return;
      } while (performance.now() <= end);
  }
}
