/** Pass D5: Flarebound's reveal, The Solar Ignition. Flarebound commits instantly in the sim (no cinema, no freeze); this is the one owner of its reveal material and plays
 *  only after the real commit (form 0 -> 1 seen in the state), non-blocking: ~0.85 s the first time in a run, ~0.45 s on a repeat. Compression at the feet, a fire surge
 *  hugging the body from the feet up into the hair, a warm underlight, one outward pressure ring and embers that lift and settle. Nothing over the face, no blanket flash. */
import type Phaser from 'phaser';
import { FxPool } from '../fxPool';
import { KX, ensureKaiTextures } from './kaiTex';
import { kaiStyle } from './kaiStyle';

export interface IgnitionIn {
  dt: number;
  form: number;
  cinema: boolean;
  x: number;
  gy: number;
  bodyY: number;
  k: number;
  reduced: boolean;
}
const ST = kaiStyle(1),
  rnd = Math.random;

export class KaiIgnition {
  private readonly pool: FxPool;
  private last = -1;
  private shake = 0;
  /** ignitions played this run (the renderer lives for one run) and the last one's kind, for QA */ count = 0;
  lastFirst: boolean | null = null;
  constructor(
    scene: Phaser.Scene,
    private readonly mine: boolean,
  ) {
    ensureKaiTextures(scene);
    this.pool = new FxPool(scene, 80);
  }
  takeShake() {
    const s = this.mine ? this.shake : 0;
    this.shake = 0;
    return s;
  }
  private fx(key: string, x: number, y: number, o: Omit<Parameters<FxPool['spawn']>[0], 'key' | 'x' | 'y'>) {
    this.pool.spawn({ key, x, y, blend: 'add', ...o });
  }

  update(i: IgnitionIn) {
    if (this.last === 0 && i.form === 1 && !i.cinema) this.ignite(i, this.count++ === 0);
    this.last = i.form;
    this.pool.update(i.dt);
  }

  private ignite(i: IgnitionIn, first: boolean) {
    this.lastFirst = first;
    const k = i.k,
      x = i.x,
      g = i.gy,
      H = 72 * k,
      calm = i.reduced,
      s = first ? 1 : 0.6;
    // compression: a tight ring closing on the feet
    this.fx(KX.rimM, x, g + 2, {
      depth: 4.4,
      life: first ? 0.16 : 0.1,
      tint: ST.hot,
      s0: (70 * k) / 124,
      s1: (16 * k) / 124,
      sy: 0.5,
      a0: 0.4,
      a1: 0.95,
    });
    // the surge: flames hugging the silhouette, lit from the feet upward into the hair
    const n = calm ? 5 : first ? 16 : 8;
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1),
        side = j % 2 ? 1 : -1,
        w = (14 - 5 * u) * k,
        y = g - u * H * (first ? 1.08 : 0.9);
      this.fx(KX.flame, x + side * w * (0.8 + 0.4 * rnd()), y, {
        depth: j % 3 ? 9.62 : 5.9,
        life: (first ? 0.36 : 0.24) + 0.08 * rnd(),
        tint: u > 0.7 ? ST.hot : ST.mid,
        oy: 0.9,
        vy: -(55 - 35 * u) * s,
        s0: 0.24 * k * s,
        s1: (0.46 - 0.22 * u) * k * s,
        a0: 0.95,
        a1: 0,
        delay: 0.08 + u * (first ? 0.22 : 0.12),
      });
    }
    if (first && !calm)
      for (let j = 0; j < 3; j++)
        this.fx(KX.wisp, x + (j - 1) * 9 * k, g - H * 0.98, {
          depth: 9.64,
          life: 0.26,
          tint: ST.hot,
          vy: -50,
          s0: 0.25 * k,
          s1: 0.08 * k,
          a0: 0.9,
          a1: 0,
          delay: 0.3 + j * 0.03,
        }); // the colour runs up through the hair
    // the warm underlight that shows the new silhouette, kept on the floor
    this.fx(KX.glow, x, g + 4, {
      depth: 3.6,
      life: first ? 0.75 : 0.4,
      tint: ST.deep,
      s0: (90 * k) / 128,
      s1: (160 * k * s) / 128,
      sy: 0.45,
      a0: 0.75,
      a1: 0,
      delay: 0.06,
    });
    this.fx(KX.glow, x, g - 6, {
      depth: 3.62,
      life: first ? 0.5 : 0.3,
      tint: ST.hot,
      s0: (40 * k) / 128,
      s1: (90 * k * s) / 128,
      sy: 0.5,
      a0: 0.6,
      a1: 0,
      delay: 0.08,
    });
    // one outward pressure accent at the commit
    this.fx(KX.shock, x, g + 3, {
      depth: 4.38,
      life: first ? 0.42 : 0.3,
      tint: ST.mid,
      s0: 0.15,
      s1: (170 * k * s) / 124,
      sy: 0.5,
      a0: 0.9,
      a1: 0,
      delay: first ? 0.14 : 0.08,
    });
    // embers lift and settle quickly
    if (!calm)
      for (let j = 0; j < (first ? 18 : 6); j++) {
        const a = rnd() * Math.PI * 2,
          r = (10 + rnd() * 26) * k;
        this.fx(KX.spark, x + Math.cos(a) * r, g + Math.sin(a) * r * 0.4, {
          depth: rnd() < 0.5 ? 9.66 : 5.8,
          life: 0.55 + rnd() * 0.3,
          tint: j % 3 ? ST.hot : ST.accent,
          vx: Math.cos(a) * 30,
          vy: -(150 + rnd() * 120) * s,
          ay: 420,
          s0: 0.42,
          s1: 0.08,
          a0: 1,
          a1: 0,
          delay: 0.12 + rnd() * 0.18,
        });
      }
    this.shake = Math.max(this.shake, calm ? 0 : first ? 0.0035 : 0.002);
  }
  clear() {
    this.pool.clear();
  }
  destroy() {
    this.pool.destroy();
  }
}
