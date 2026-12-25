/** Orvath's Overdrive spirit, drawn as one living serpent (the technique the other heroes' Overdrive creatures use): a tapered, glowing body built every frame from a follow-the-leader chain that coils round the hero in a perspective ellipse (the far half behind her, the near half in front), led by the painted Orvath head. Pure presentation. */
import Phaser from 'phaser';
import { heroFxKey } from './heroFxView';
import { p03FxKey } from './flightFx';
export const ORVATH_SEG = ['seg', 'segthin', 'tail', 'segsmall'] as const;

const N = 30,
  TURNS = 1.05;
const STYLE = {
  0: { w: 24 },
  1: { w: 26 },
  2: { w: 28 },
} as const;
const sstep = (a: number) => {
  const t = Math.max(0, Math.min(1, a));
  return t * t * (3 - 2 * t);
};
export interface SpiritInput {
  dt: number;
  clock: number;
  x: number;
  y: number;
  sc: number;
  form: 0 | 1 | 2;
  amount: number;
  vx: number;
  vy: number;
  aimX: number;
  fly: boolean;
  reduced: boolean;
}

export class OrvathSpirit {
  private readonly rear: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly head: Phaser.GameObjects.Image;
  private readonly px = new Float32Array(N);
  private readonly py = new Float32Array(N);
  private readonly cx = new Float32Array(N);
  private readonly cy = new Float32Array(N);
  private readonly rearSeg: Phaser.GameObjects.Image[] = [];
  private readonly frontSeg: Phaser.GameObjects.Image[] = [];
  private fresh = true;
  private spin = 0;
  private aim = 0;
  private flyMix = 0;
  private lastRight = true;
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'ov-blank';
    if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    this.rear = scene.add.graphics().setDepth(8.9);
    this.front = scene.add.graphics().setDepth(11.2);
    this.head = scene.add.image(0, 0, blank).setVisible(false).setOrigin(0.3, 0.55).setDepth(11.25);
  }
  get visible() {
    return this.head.visible;
  }
  hide() {
    this.rear.clear();
    this.front.clear();
    this.head.setVisible(false);
    for (const im of [...this.rearSeg, ...this.frontSeg]) im.setVisible(false);
    this.fresh = true;
  }
  update(i: SpiritInput) {
    const { dt, clock, sc } = i;
    if (i.amount < 0.02) {
      if (this.head.visible) this.hide();
      return;
    }
    this.rear.clear();
    this.front.clear();
    const st = STYLE[i.form],
      A = i.amount,
      cy0 = i.y - 40 * sc;
    this.flyMix += ((i.fly ? 1 : 0) - this.flyMix) * Math.min(1, dt * 7);
    const aimT = i.aimX < -0.15 ? Math.PI : i.aimX > 0.15 ? 0 : this.lastRight ? 0 : Math.PI;
    let da = aimT - this.aim;
    while (da > Math.PI) da -= 6.2832;
    while (da < -Math.PI) da += 6.2832;
    this.aim += da * Math.min(1, dt * 5);
    const sp = Math.hypot(i.vx, i.vy),
      dirA = sp > 40 ? Math.atan2(i.vy, i.vx) : this.aim,
      dx = Math.cos(dirA),
      dy = Math.sin(dirA);
    this.spin += dt * 0.9;
    const R0 = 82 * sc,
      vis = Math.min(N, Math.ceil(N * Math.min(1, A * 1.4)));
    for (let n = 0; n < N; n++) {
      const s = n / (N - 1),
        k = this.fresh ? 1 : Math.min(1, dt * (15 - 10 * s));
      this.cx[n] += (i.x - this.cx[n]) * k;
      this.cy[n] += (cy0 - this.cy[n]) * k;
      const th = this.aim + s * TURNS * 6.2832 + Math.sin(clock * 1.2) * 0.1 + this.spin,
        R = (R0 - 26 * s * sc) * (1 + 0.05 * Math.sin(clock * 2 + s * 5));
      const rx = this.cx[n] + Math.cos(th) * R,
        ry = this.cy[n] + Math.sin(th) * R * 0.46 - (1 - s) * 30 * sc + s * 22 * sc + Math.sin(clock * 1.6 + s * 6) * 2 * sc;
      const tl = n * 10 * sc,
        wv = Math.sin(clock * 6 - s * 9) * 7 * sc * s,
        tx = this.cx[n] - dx * tl - dy * wv,
        ty = this.cy[n] - dy * tl * 0.7 + dx * wv * 0.5 - (1 - s) * 16 * sc;
      this.px[n] = rx + (tx - rx) * this.flyMix;
      this.py[n] = ry + (ty - ry) * this.flyMix;
    }
    const hs = sstep(1 - this.flyMix),
      hx = this.cx[0] + Math.cos(this.aim) * 30 * sc * hs + dx * 44 * sc * this.flyMix,
      hy = this.cy[0] - 92 * sc + Math.sin(clock * 1.7) * 3 * sc + dy * 14 * sc * this.flyMix;
    for (let n = 0; n < 6; n++) {
      const w = sstep(n / 5);
      this.px[n] = hx + (this.px[n] - hx) * w;
      this.py[n] = hy + (this.py[n] - hy) * w;
    }
    const L: number[] = [],
      R: number[] = [],
      wd: number[] = [];
    for (let n = 0; n < vis; n++) {
      const a = Math.max(0, n - 1),
        b = Math.min(N - 1, n + 1);
      let tx = this.px[a] - this.px[b],
        ty = this.py[a] - this.py[b];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const s = n / (N - 1),
        w =
          st.w *
          sc *
          (0.55 + 0.45 * Math.sin(Math.min(1, s / 0.2) * 1.5708)) *
          Math.pow(Math.max(0.05, 1 - s * 0.88), 0.8) *
          (0.45 + 0.55 * Math.min(1, A * 1.6 - s * 0.6 + 0.2));
      let qx = -ty,
        qy = tx;
      if (qy < 0) {
        qx = -qx;
        qy = -qy;
      }
      const ql = Math.hypot(qx, qy) || 1;
      qx /= ql;
      qy /= ql;
      wd[n] = w;
      L.push(this.px[n] + (qx * w) / 2, this.py[n] + (qy * w) / 2);
      R.push(this.px[n] - (qx * w) / 2, this.py[n] - (qy * w) / 2);
    }
    // P03: the body is a chain of ImageGen scale segments (public/art/fx/p03/orvath/) laid along the coil, fins up, the near half translucent and below the chest so Astra stays readable
    let ri = 0,
      fi = 0;
    const tint = i.form === 1 ? 0xc6eef2 : i.form === 2 ? 0xffd98c : 0xffffff;
    for (let n = vis - 1; n >= 1; n--) {
      const s = n / (N - 1),
        x0 = this.px[n],
        y0 = this.py[n],
        x1 = this.px[n - 1],
        y1 = this.py[n - 1],
        len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.5) continue;
      const farHalf = Math.sin(this.aim + s * TURNS * 6.2832 + this.spin) <= 0 || this.flyMix > 0.5,
        last = n === vis - 1 && vis === N;
      const name = last ? 'tail' : s < 0.34 ? 'seg' : s < 0.7 ? 'segthin' : 'segsmall',
        key = p03FxKey('orvath', name);
      if (!this.scene.textures.exists(key)) continue;
      const pool = farHalf ? this.rearSeg : this.frontSeg,
        idx = farHalf ? ri++ : fi++;
      let im = pool[idx];
      if (!im) {
        im = this.scene.add.image(0, 0, key).setOrigin(0.5, 0.55);
        pool.push(im);
      }
      let ang = Math.atan2(y1 - y0, x1 - x0),
        flip = false;
      if (Math.cos(ang) < 0) {
        ang -= Math.PI;
        flip = true;
      }
      const drop = farHalf ? 0 : 12 * sc * (1 - this.flyMix),
        th = wd[n] * 1.05,
        segLen = last ? len * 2.4 : len * 1.55;
      if (im.texture.key !== key) im.setTexture(key);
      im.setVisible(true)
        .setPosition((x0 + x1) / 2, (y0 + y1) / 2 + drop)
        .setRotation(ang)
        .setFlipX(last ? !flip : false)
        .setScale(segLen / im.width, th / im.height)
        .setTint(tint)
        .setDepth((farHalf ? 8.9 : 11.2) + (N - n) * 0.0005)
        .setAlpha(A * (1 - s * 0.35) * (farHalf ? 1 : 0.32));
    }
    for (let k = ri; k < this.rearSeg.length; k++) this.rearSeg[k].setVisible(false);
    for (let k = fi; k < this.frontSeg.length; k++) this.frontSeg[k].setVisible(false);
    const right = Math.abs(Math.cos(this.aim)) > 0.3 ? Math.cos(this.aim) > 0 : this.lastRight,
      ang = Math.atan2(hy - this.py[3], Math.abs(hx - this.px[3]) + 4) * 0.5 * (right ? 1 : -1),
      fk = heroFxKey('astra', `odhead_f${i.form}${Math.floor(clock * 7) % 4}`);
    if (this.scene.textures.exists(fk)) {
      const w = 150 * sc * (0.6 + 0.4 * Math.min(1, A * 1.6));
      this.head
        .setTexture(fk)
        .setVisible(true)
        .setPosition(Math.round(hx), Math.round(hy))
        .setScale((w / this.head.width) * (right ? 1 : -1), w / this.head.width)
        .setRotation(ang)
        .setAlpha(Math.min(1, A * 1.3));
    }
    this.lastRight = right;
    this.fresh = false;
  }
  destroy() {
    this.rear.destroy();
    this.front.destroy();
    this.head.destroy();
    for (const im of [...this.rearSeg, ...this.frontSeg]) im.destroy();
  }
}
