/** The weight of a transformation in the arena, for every hero: stones lifting while the world gathers, the landing (light pillar, shock rings, a mark burnt into the floor), and while the form lasts a pool of its light, marked footsteps and drifting embers; low Drive sheds it, the end blows it out. Reads the sim, never writes it. */
import Phaser from 'phaser';
import { FORMS, burnOf, formArtUrl, hex, type FormId } from '../../presentation/forms/forms';
import { FxPool } from './fxPool';
import { p03FxKey } from './flightFx';
import { SOFT_LIGHT_KEY, ensureTexture } from './lightLayer';

export const markKey = (id: FormId) => `tf-${id}-mark`;
export const markUrl = (id: FormId) => formArtUrl(id, 'mark');
export interface PowerIn {
  dt: number;
  id: FormId | null /** 0..1 while the reveal gathers, and the form it ends in */;
  gather: number;
  to: FormId | null;
  drive: number;
  x: number;
  gy: number;
  bodyY: number;
  scale: number;
  flying: boolean;
  dead: boolean;
  reduced: boolean;
  crowded: boolean;
}
interface Mark {
  base: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  t: number;
  life: number;
  w: number;
  k: number;
}
const FLOOR = 2.6;

export class FormPower {
  private readonly pool: FxPool;
  private readonly light: Phaser.GameObjects.Image;
  private readonly marks: Mark[] = [];
  private readonly spare: Mark[] = [];
  private t = 0;
  private px = NaN;
  private py = 0;
  private walked = 0;
  private foot = 1;
  private emberT = 0;
  private stoneT = 0;
  private lightK = 0;
  private last: FormId | null = null;
  private shake = 0;
  private stop = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mine: boolean,
  ) {
    ensureTexture(scene);
    this.pool = new FxPool(scene, 90);
    this.light = scene.add.image(0, 0, SOFT_LIGHT_KEY).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.1).setVisible(false);
  }
  takeShake() {
    const s = this.mine ? this.shake : 0;
    this.shake = 0;
    return s;
  }
  takeHitstop() {
    const s = this.mine ? this.stop : 0;
    this.stop = 0;
    return s;
  }
  private put(id: FormId, n: string, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    const key = p03FxKey(FORMS[id].fx, n);
    if (this.scene.textures.exists(key)) this.pool.spawn({ key, blend: n === 'dust' || n === 'debris' ? 'normal' : 'add', ...o });
  }
  /** a mark on the floor: the art lies flat and dark, its light burns off over it */
  private mark(id: FormId, x: number, y: number, w: number, life: number, k: number) {
    const key = markKey(id);
    if (!this.scene.textures.exists(key)) return;
    const m = this.spare.pop() ?? {
      base: this.scene.add.image(0, 0, key),
      glow: this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD),
      t: 0,
      life: 1,
      w: 1,
      k: 1,
    };
    m.t = 0;
    m.life = life;
    m.w = w;
    m.k = k;
    for (const [i, d] of [
      [m.base, FLOOR],
      [m.glow, FLOOR + 0.02],
    ] as const)
      i.setTexture(key).setPosition(Math.round(x), Math.round(y)).setDepth(d).setVisible(true).setAlpha(0);
    m.glow.setTint(hex(FORMS[id].hot));
    this.marks.push(m);
    if (this.marks.length > 14) {
      const o = this.marks.shift()!;
      o.base.setVisible(false);
      o.glow.setVisible(false);
      this.spare.push(o);
    }
  }
  /** the hero lands in the new form. `k`: 1 for a transformation, less for a change between two forms */
  land(id: FormId, i: Pick<PowerIn, 'x' | 'gy' | 'bodyY' | 'scale' | 'reduced'>, k = 1) {
    const f = FORMS[id],
      s = (i.scale / 0.5) * (0.82 + 0.2 * f.tier) * k,
      main = hex(f.main),
      hot = hex(f.hot),
      chest = i.bodyY - 40 * (i.scale / 0.5),
      soft = SOFT_LIGHT_KEY;
    this.mark(id, i.x, i.gy + 2, 210 * s, k < 1 ? 3 : 7, 1);
    if (i.reduced) {
      this.pool.spawn({
        key: soft,
        x: i.x,
        y: chest,
        depth: 9.1,
        life: 0.6,
        blend: 'add',
        tint: main,
        s0: 1.6 * s,
        s1: 2 * s,
        a0: 0.5,
        a1: 0,
      });
      return;
    }
    this.pool.spawn({
      key: soft,
      x: i.x,
      y: i.gy,
      depth: 9.05,
      life: 0.5,
      blend: 'add',
      tint: main,
      s0: 0.95 * s,
      s1: 0.25 * s,
      sy: 9,
      oy: 0.86,
      a0: 1,
      a1: 0,
    });
    this.pool.spawn({
      key: soft,
      x: i.x,
      y: i.gy,
      depth: 9.06,
      life: 0.36,
      blend: 'add',
      tint: 0xffffff,
      s0: 0.4 * s,
      s1: 0.06 * s,
      sy: 20,
      oy: 0.86,
      a0: 1,
      a1: 0.2,
    });
    this.pool.spawn({
      key: soft,
      x: i.x,
      y: chest,
      depth: 11,
      life: 0.3,
      blend: 'add',
      tint: hot,
      s0: 2.2 * s,
      s1: 3.6 * s,
      a0: 0.95,
      a1: 0,
    });
    for (let n = 0; n < f.tier + 1; n++) {
      this.put(id, 'shock', {
        x: i.x,
        y: i.gy + 2,
        depth: 4.4,
        life: 0.5 + n * 0.12,
        s0: 0.2 * s,
        s1: (1.5 + n * 0.55) * s,
        a0: 1,
        a1: 0,
        delay: n * 0.09,
      });
      this.put(id, 'ring', {
        x: i.x,
        y: i.gy + 3,
        depth: 4.35,
        life: 0.6 + n * 0.12,
        s0: 0.2 * s,
        s1: (1.3 + n * 0.6) * s,
        a0: 0.9,
        a1: 0,
        delay: 0.05 + n * 0.09,
      });
    }
    this.put(id, 'launch', { x: i.x, y: i.gy + 4, depth: 9.62, life: 0.45, s0: 0.4 * s, s1: 0.95 * s, sy: 1.35, a0: 1, a1: 0, oy: 0.92 });
    this.put(id, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.8, s0: 0.4 * s, s1: 1.15 * s, sy: 0.75, a0: 0.85, a1: 0 });
    const n = Math.round((10 + 5 * f.tier) * k);
    for (let q = 0; q < n; q++) {
      const a = (q / n) * Math.PI * 2 + 0.2,
        v = 210 + (q % 4) * 70;
      this.put(id, q % 3 ? 'accent' : 'debris', {
        x: i.x + Math.cos(a) * 16 * s,
        y: (q % 3 ? chest : i.gy) + Math.sin(a) * 9 * s,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.62 - (q % 3 ? 0 : 150),
        ay: q % 3 ? 0 : 520,
        rot: a,
        spin: q % 3 ? 0 : 6,
        life: 0.55,
        depth: 9.66,
        s0: 0.3 * s,
        s1: 0.1 * s,
        a0: 1,
        a1: 0,
      });
    }
    this.shake = Math.max(this.shake, (0.005 + 0.0026 * f.tier) * k);
    this.stop = Math.max(this.stop, k < 1 ? 40 : 50 + 25 * f.tier);
    this.lightK = 1.8;
  }
  /** the last of it leaves as smoke and falling light */
  private fade(id: FormId, i: PowerIn) {
    const s = i.scale / 0.5,
      chest = i.bodyY - 40 * s,
      main = hex(FORMS[id].main);
    this.put(id, 'ring', { x: i.x, y: i.gy + 3, depth: 4.35, life: 0.5, s0: 1.1 * s, s1: 0.12 * s, a0: 0.2, a1: 0.9 });
    this.put(id, 'dust', { x: i.x, y: i.gy + 6, depth: 4.2, life: 0.9, s0: 0.3 * s, s1: 0.8 * s, sy: 0.8, a0: 0.8, a1: 0 });
    this.pool.spawn({
      key: SOFT_LIGHT_KEY,
      x: i.x,
      y: chest,
      depth: 9.1,
      life: 0.55,
      blend: 'add',
      tint: main,
      s0: 1.9 * s,
      s1: 0.2 * s,
      a0: 0.8,
      a1: 0,
    });
    if (i.reduced) return;
    for (let q = 0; q < 12; q++)
      this.put(id, q % 2 ? 'spark' : 'trail', {
        x: i.x + (Math.random() - 0.5) * 60 * s,
        y: chest - 20 * s + (Math.random() - 0.5) * 50 * s,
        vy: 40 + Math.random() * 60,
        ay: 150,
        rot: Math.PI / 2,
        life: 0.7,
        depth: 9.6,
        s0: 0.2 * s,
        s1: 0.04 * s,
        a0: 0.9,
        a1: 0,
        delay: q * 0.02,
      });
  }
  update(i: PowerIn) {
    const dt = i.dt,
      s = i.scale / 0.5,
      chest = i.bodyY - 40 * s;
    this.t += dt;
    if (this.last && !i.id) {
      if (!i.dead) this.fade(this.last, i);
    }
    this.last = i.id;
    if (i.to && i.gather > 0 && i.gather < 1 && dt > 0 && !i.reduced) {
      // the floor starts to come apart around the hero
      this.stoneT -= dt;
      if (this.stoneT <= 0) {
        this.stoneT = 0.09 - 0.055 * i.gather;
        const a = Math.random() * Math.PI * 2,
          r = (46 + Math.random() * 90) * s;
        this.put(i.to, 'debris', {
          x: i.x + Math.cos(a) * r,
          y: i.gy + Math.sin(a) * r * 0.45,
          vy: -34 - 60 * i.gather,
          spin: (Math.random() - 0.5) * 5,
          life: 0.9,
          depth: 9.62,
          s0: (0.13 + Math.random() * 0.13) * s,
          s1: 0.05 * s,
          a0: 1,
          a1: 0,
          fadeIn: 0.12,
        });
      }
    }
    const f = i.id ? FORMS[i.id] : null,
      burn = i.id ? burnOf(i.drive) : 0,
      flick = burn && !i.reduced ? 1 - burn * 0.6 * Math.max(0, Math.sin(this.t * 23) * Math.sin(this.t * 9.1)) : 1;
    this.lightK += ((f ? 1 : 0) - this.lightK) * Math.min(1, dt * (this.lightK > 1 ? 2.2 : 5));
    const lr = (230 + 60 * (f?.tier ?? 1)) * s * 2;
    this.light
      .setVisible(this.lightK > 0.02)
      .setPosition(i.x, i.gy + 4)
      .setDisplaySize(lr, lr * 0.52)
      .setAlpha(
        Math.min(
          0.75,
          (0.2 + 0.05 * (f?.tier ?? 1)) * this.lightK * flick * (1 - 0.4 * burn) * (1 + (i.reduced ? 0 : 0.1 * Math.sin(this.t * 2.7))),
        ),
      );
    if (f) this.light.setTint(hex(f.main));
    if (i.id && f && dt > 0 && !i.dead) {
      const moved = Number.isNaN(this.px) ? 0 : Math.hypot(i.x - this.px, i.gy - this.py);
      if (moved < 60 && !i.flying) this.walked += moved;
      if (this.walked > 30 * s) {
        this.walked = 0;
        this.foot = -this.foot;
        const l = Math.max(0.01, moved),
          ox = (-(i.gy - this.py) / l) * 5 * this.foot * s,
          oy = ((i.x - this.px) / l) * 3 * this.foot * s;
        this.mark(i.id, i.x + ox, i.gy + 1 + oy, (24 + 5 * f.tier) * s, i.crowded ? 0.7 : 1.4, 0.6);
      }
      this.emberT -= dt;
      if (this.emberT <= 0 && !i.reduced) {
        this.emberT = (i.crowded ? 0.3 : 0.17) - 0.03 * f.tier - 0.05 * burn;
        const down = Math.random() < burn;
        this.put(i.id, 'spark', {
          x: i.x + (Math.random() - 0.5) * 110 * s,
          y: chest + (Math.random() - 0.4) * 80 * s,
          vx: (Math.random() - 0.5) * 20,
          vy: down ? 46 : -42 - Math.random() * 26,
          ay: down ? 90 : 0,
          life: 0.8,
          depth: Math.random() < 0.5 ? 9.2 : 10.5,
          s0: (0.1 + Math.random() * 0.07) * s,
          s1: 0.02 * s,
          a0: 0.95,
          a1: 0,
          fadeIn: 0.15,
        });
      }
    }
    this.px = i.x;
    this.py = i.gy;
    for (let n = this.marks.length - 1; n >= 0; n--) {
      const m = this.marks[n];
      m.t += dt;
      const u = m.t / m.life;
      if (u >= 1) {
        m.base.setVisible(false);
        m.glow.setVisible(false);
        this.marks.splice(n, 1);
        this.spare.push(m);
        continue;
      }
      const grow = Math.min(1, 0.55 + m.t * 4.5),
        out = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1,
        k = (m.w / 300) * grow,
        rest = m.life > 2 ? 0.34 + 0.66 * Math.exp(-Math.max(0, m.t - 0.35) * 1.7) : 1;
      m.base.setScale(k).setAlpha(m.k * out * rest * Math.min(1, m.t * 16));
      m.glow.setScale(k).setAlpha(m.k * out * (0.07 + 0.8 * Math.exp(-m.t * (m.life > 2 ? 2.6 : 5))));
    }
    this.pool.update(dt);
  }
  stats() {
    return { marks: this.marks.length, light: this.light.alpha, fx: this.pool.count };
  }
  destroy() {
    this.pool.destroy();
    this.light.destroy();
    for (const m of [...this.marks, ...this.spare]) {
      m.base.destroy();
      m.glow.destroy();
    }
    this.marks.length = 0;
    this.spare.length = 0;
  }
}
