/** P03 transformation layer shared by every fighter, read only from the sim's own cinema ({t, commitAt, dur, to, broke}) and the form id, never from input:
 *  - tension (before commit): a local lighting dip around the body, the new form's sparks converging on the chest faster and faster, contracting ground rings
 *    and, in the last half, rising streaks; nothing covers the face;
 *  - commit (the frame the sim swaps the form): a burst in the new form's own art at the real body (flare at the chest, eruption, two staggered shock rings,
 *    radial accents) and one camera kick for the local player only;
 *  - settle: motes falling away and dust at the feet, then nothing;
 *  - an instant form change without a cinema (Flarebound, an unlocked shift) gets the commit burst alone; a return to base gets a short downward release
 *    in the old form's colours; an interrupted cinema scatters its sparks.
 *  Bounded (one FxPool + one Graphics), Reduced Effects keeps only the shape of each beat. */
import type Phaser from 'phaser';
import { FxPool } from './fxPool';
import { p03FxKey } from './flightFx';
import { KX, ensureKaiTextures } from './kai/kaiTex';

export interface RevealIn {
  /** Pass D5: the hero has its own reveal owners (Kai): this layer then draws only the release back to base */ upOwned?: boolean;
  dt: number;
  cinema: { t: number; dur: number; commitAt: number; to: number; broke: boolean } | null;
  form: number;
  folderOf: (form: number) => string | null;
  x: number;
  gy: number;
  bodyY: number;
  scale: number;
  reduced: boolean;
  running: boolean;
  /** Kai: the hard shock/ring art is replaced by a thin smooth rim in this tint (his form layers draw the commit) */ rimTint?: number;
}

export class RevealFx {
  private readonly pool: FxPool;
  private readonly g: Phaser.GameObjects.Graphics;
  private lastT = -1;
  private committed = false;
  private lastForm = -1;
  private sparkT = 0;
  private ringT = 0;
  private riseT = 0;
  private settle = 0;
  private settleForm: string | null = null;
  private shake = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mine: boolean,
  ) {
    this.pool = new FxPool(scene, 70);
    this.g = scene.add.graphics().setDepth(3.75);
  }
  takeShake() {
    const s = this.mine ? this.shake : 0;
    this.shake = 0;
    return s;
  }
  private tint: number | undefined;
  private kx = false;
  private put(f: string, n: string, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    if (this.tint !== undefined && (n === 'shock' || n === 'ring')) {
      if (n === 'ring')
        this.pool.spawn({
          key: KX.rimM,
          blend: 'add',
          ...o,
          tint: this.tint,
          s0: (o.s0 ?? 1) * 1.6,
          s1: (o.s1 ?? 1) * 1.6,
          a0: (o.a0 ?? 1) * 0.3,
          a1: (o.a1 ?? 0) * 0.3,
        });
      return;
    }
    const key = p03FxKey(f, n);
    if (this.scene.textures.exists(key))
      this.pool.spawn({ key, blend: n === 'dust' || n === 'debris' || n === 'crack' || n === 'scorch' ? 'normal' : 'add', ...o });
  }
  private burst(f: string, i: RevealIn, sc: number, calm: boolean) {
    const chest = i.bodyY - 36 * sc;
    this.put(f, 'flare', { x: i.x, y: chest, depth: 9.7, life: 0.36, s0: 0.3 * sc, s1: 0.7 * sc, a0: 0.75, a1: 0, oy: 0.75 });
    this.put(f, 'launch', { x: i.x, y: i.gy + 4, depth: 9.62, life: 0.4, s0: 0.3 * sc, s1: 0.68 * sc, sy: 1.3, a0: 1, a1: 0, oy: 0.92 });
    this.put(f, 'shock', { x: i.x, y: i.gy + 2, depth: 4.4, life: 0.45, s0: 0.2 * sc, s1: 1.05 * sc, a0: 1, a1: 0 });
    this.put(f, 'ring', { x: i.x, y: i.gy + 3, depth: 4.35, life: 0.55, s0: 0.15 * sc, s1: 0.95 * sc, a0: 0.9, a1: 0, delay: 0.1 });
    this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.6, s0: 0.25 * sc, s1: 0.6 * sc, sy: 0.8, a0: 0.8, a1: 0 });
    if (!calm)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.2,
          v = 170 + (k % 3) * 40;
        this.put(f, 'accent', {
          x: i.x + Math.cos(a) * 14 * sc,
          y: chest + Math.sin(a) * 10 * sc,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.6,
          rot: a,
          life: 0.36,
          depth: 9.66,
          s0: 0.2 * sc,
          s1: 0.08 * sc,
          a0: 0.95,
          a1: 0,
        });
      }
    this.shake = Math.max(this.shake, calm ? 0 : 0.004);
  }
  update(i: RevealIn) {
    const dt = i.running ? i.dt : 0,
      sc = i.scale / 0.5,
      calm = i.reduced,
      c = i.cinema;
    this.g.clear();
    this.tint = i.rimTint;
    if (this.tint !== undefined && !this.kx) {
      ensureKaiTextures(this.scene);
      this.kx = true;
    }
    if (c && c.t < this.lastT) this.committed = false; // a new cinema
    if (c && !i.upOwned) {
      const f = i.folderOf(c.to),
        chest = i.bodyY - 36 * sc;
      if (f && !c.broke && c.t < c.commitAt) {
        const u = Math.max(0, Math.min(1, c.t / Math.max(0.05, c.commitAt)));
        this.g.fillStyle(0x000000, (calm ? 0.12 : 0.22) * u).fillEllipse(i.x, i.gy + 2, 210 * sc, 92 * sc); // a local light dip: the change reads as gathered power, not a full-screen flash
        if (dt > 0) {
          this.sparkT -= dt;
          if (this.sparkT <= 0) {
            this.sparkT = (calm ? 0.12 : 0.075) - 0.045 * u;
            const a = Math.random() * Math.PI * 2,
              r = (95 + Math.random() * 35) * sc;
            this.put(f, 'spark', {
              x: i.x + Math.cos(a) * r,
              y: chest + Math.sin(a) * r * 0.55,
              vx: -Math.cos(a) * r * 3.2,
              vy: -Math.sin(a) * r * 1.75,
              life: 0.3,
              depth: 9.64,
              s0: 0.16 * sc,
              s1: 0.05 * sc,
              a0: 0.95,
              a1: 0.2,
            });
          }
          this.ringT -= dt;
          if (this.ringT <= 0) {
            this.ringT = 0.34 - 0.14 * u;
            this.put(f, 'ring', { x: i.x, y: i.gy + 3, depth: 4.35, life: 0.32, s0: 0.62 * sc, s1: 0.14 * sc, a0: 0.15, a1: 0.7 });
          }
          if (u > 0.5 && !calm) {
            this.riseT -= dt;
            if (this.riseT <= 0) {
              this.riseT = 0.06;
              const ox = (Math.random() - 0.5) * 44 * sc;
              this.put(f, 'trail', {
                x: i.x + ox,
                y: i.gy - 4,
                vy: -260,
                rot: -Math.PI / 2,
                ox: 0.9,
                life: 0.3,
                depth: Math.random() < 0.5 ? 5.9 : 9.62,
                s0: 0.22 * sc,
                s1: 0.14 * sc,
                a0: 0.8,
                a1: 0,
              });
            }
          }
        }
      }
      if (f && !this.committed && !c.broke && c.t >= c.commitAt) {
        this.committed = true;
        this.burst(f, i, sc, calm);
        this.settle = 0.7;
        this.settleForm = f;
      }
      if (c.broke && this.lastT >= 0 && this.lastT < c.commitAt && f && !this.committed) {
        this.committed = true;
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * Math.PI * 2;
          this.put(f, 'spark', {
            x: i.x,
            y: chest,
            vx: Math.cos(a) * 160,
            vy: Math.sin(a) * 100,
            life: 0.25,
            depth: 9.64,
            s0: 0.14 * sc,
            s1: 0.04 * sc,
            a0: 0.9,
            a1: 0,
          });
        }
      }
      this.lastT = c.t;
    } else this.lastT = -1;
    if (this.lastForm >= 0 && i.form !== this.lastForm && !c) {
      if (i.form > this.lastForm) {
        const f = i.upOwned ? null : i.folderOf(i.form);
        if (f) {
          this.burst(f, i, sc, calm);
          this.settle = 0.6;
          this.settleForm = f;
        }
      } // an instant shift without a reveal
      else {
        const f = i.folderOf(this.lastForm);
        if (f) {
          this.put(f, 'ring', { x: i.x, y: i.gy + 3, depth: 4.35, life: 0.4, s0: 0.5 * sc, s1: 0.2 * sc, a0: 0.8, a1: 0 });
          this.put(f, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.5, s0: 0.2 * sc, s1: 0.45 * sc, sy: 0.8, a0: 0.7, a1: 0 });
          if (!calm)
            for (let k = 0; k < 5; k++)
              this.put(f, 'trail', {
                x: i.x + (k - 2) * 9 * sc,
                y: i.bodyY - 50 * sc,
                vy: 200,
                rot: Math.PI / 2,
                ox: 0.9,
                life: 0.32,
                depth: 9.62,
                s0: 0.18 * sc,
                s1: 0.08 * sc,
                a0: 0.7,
                a1: 0,
                delay: k * 0.03,
              });
        }
      } // the power drains back into the ground
    }
    this.lastForm = i.form;
    if (this.settle > 0 && this.settleForm && dt > 0) {
      this.settle -= dt;
      this.sparkT -= dt;
      if (this.sparkT <= 0 && !calm) {
        this.sparkT = 0.07;
        const ox = (Math.random() - 0.5) * 60 * sc;
        this.put(this.settleForm, 'spark', {
          x: i.x + ox,
          y: i.bodyY - (40 + Math.random() * 30) * sc,
          vy: 60,
          ay: 90,
          life: 0.5,
          depth: 9.6,
          s0: 0.12 * sc,
          s1: 0.03 * sc,
          a0: 0.9,
          a1: 0,
        });
      }
    }
    this.pool.update(dt);
  }
  destroy() {
    this.pool.clear();
    this.g.destroy();
  }
}
