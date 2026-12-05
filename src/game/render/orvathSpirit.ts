/** Orvath's Overdrive spirit, drawn as one living serpent (the technique the other heroes' Overdrive creatures use): a tapered, glowing body built every frame from a follow-the-leader chain that coils round the hero in a perspective ellipse (the far half behind her, the near half in front), led by the painted Orvath head. Pure presentation. */
import Phaser from 'phaser';
import { heroFxKey } from './heroFxView';

const N = 30, TURNS = 1.45;
const STYLE = {
  0: { fill: [224, 214, 190], edge: [255, 226, 150], core: [255, 244, 214], w: 24 },
  1: { fill: [168, 224, 232], edge: [236, 250, 255], core: [255, 255, 255], w: 26 },
  2: { fill: [255, 206, 96], edge: [255, 238, 168], core: [255, 250, 226], w: 28 },
} as const;
const sstep = (a: number) => { const t = Math.max(0, Math.min(1, a)); return t * t * (3 - 2 * t); };
export interface SpiritInput { dt: number; clock: number; x: number; y: number; sc: number; form: 0 | 1 | 2; amount: number; vx: number; vy: number; aimX: number; fly: boolean; reduced: boolean }

export class OrvathSpirit {
  private readonly rear: Phaser.GameObjects.Graphics; private readonly front: Phaser.GameObjects.Graphics; private readonly head: Phaser.GameObjects.Image;
  private readonly px = new Float32Array(N); private readonly py = new Float32Array(N); private readonly cx = new Float32Array(N); private readonly cy = new Float32Array(N);
  private fresh = true; private spin = 0; private aim = 0; private flyMix = 0; private lastRight = true;
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'ov-blank'; if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    this.rear = scene.add.graphics().setDepth(8.9); this.front = scene.add.graphics().setDepth(11.2);
    this.head = scene.add.image(0, 0, blank).setVisible(false).setOrigin(0.3, 0.55).setDepth(11.25);
  }
  get visible() { return this.head.visible; }
  hide() { this.rear.clear(); this.front.clear(); this.head.setVisible(false); this.fresh = true; }
  update(i: SpiritInput) {
    const { dt, clock, sc } = i;
    if (i.amount < 0.02) { if (this.head.visible) this.hide(); return; }
    this.rear.clear(); this.front.clear();
    const st = STYLE[i.form], A = i.amount, cy0 = i.y - 40 * sc, fill = (st.fill[0] << 16) | (st.fill[1] << 8) | st.fill[2], edge = (st.edge[0] << 16) | (st.edge[1] << 8) | st.edge[2], core = (st.core[0] << 16) | (st.core[1] << 8) | st.core[2];
    this.flyMix += ((i.fly ? 1 : 0) - this.flyMix) * Math.min(1, dt * 7);
    const aimT = i.aimX < -0.15 ? Math.PI : i.aimX > 0.15 ? 0 : this.lastRight ? 0 : Math.PI; let da = aimT - this.aim; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; this.aim += da * Math.min(1, dt * 5);
    const sp = Math.hypot(i.vx, i.vy), dirA = sp > 40 ? Math.atan2(i.vy, i.vx) : this.aim, dx = Math.cos(dirA), dy = Math.sin(dirA);
    this.spin += dt * 0.9;
    const R0 = 56 * sc, vis = Math.min(N, Math.ceil(N * Math.min(1, A * 1.4)));
    for (let n = 0; n < N; n++) {
      const s = n / (N - 1), k = this.fresh ? 1 : Math.min(1, dt * (15 - 10 * s));
      this.cx[n] += (i.x - this.cx[n]) * k; this.cy[n] += (cy0 - this.cy[n]) * k;
      const th = this.aim + s * TURNS * 6.2832 + Math.sin(clock * 1.2) * 0.1 + this.spin, R = (R0 - 20 * s * sc) * (1 + 0.05 * Math.sin(clock * 2 + s * 5));
      const rx = this.cx[n] + Math.cos(th) * R, ry = this.cy[n] + Math.sin(th) * R * 0.46 - (1 - s) * 44 * sc + s * 34 * sc + Math.sin(clock * 1.6 + s * 6) * 2 * sc;
      const tl = n * 10 * sc, wv = Math.sin(clock * 6 - s * 9) * 7 * sc * s, tx = this.cx[n] - dx * tl - dy * wv, ty = this.cy[n] - dy * tl * 0.7 + dx * wv * 0.5 - (1 - s) * 16 * sc;
      this.px[n] = rx + (tx - rx) * this.flyMix; this.py[n] = ry + (ty - ry) * this.flyMix;
    }
    const hs = sstep(1 - this.flyMix), hx = this.cx[0] + Math.cos(this.aim) * 30 * sc * hs + dx * 44 * sc * this.flyMix, hy = this.cy[0] - 92 * sc + Math.sin(clock * 1.7) * 3 * sc + dy * 14 * sc * this.flyMix;
    for (let n = 0; n < 6; n++) { const w = sstep(n / 5); this.px[n] = hx + (this.px[n] - hx) * w; this.py[n] = hy + (this.py[n] - hy) * w; }
    const L: number[] = [], R: number[] = [], wd: number[] = [];
    for (let n = 0; n < vis; n++) {
      const a = Math.max(0, n - 1), b = Math.min(N - 1, n + 1); let tx = this.px[a] - this.px[b], ty = this.py[a] - this.py[b]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const s = n / (N - 1), w = st.w * sc * (0.55 + 0.45 * Math.sin(Math.min(1, s / 0.2) * 1.5708)) * Math.pow(Math.max(0.05, 1 - s * 0.88), 0.8) * (0.45 + 0.55 * Math.min(1, A * 1.6 - s * 0.6 + 0.2));
      let qx = -ty, qy = tx; if (qy < 0) { qx = -qx; qy = -qy; } const ql = Math.hypot(qx, qy) || 1; qx /= ql; qy /= ql;
      wd[n] = w; L.push(this.px[n] + qx * w / 2, this.py[n] + qy * w / 2); R.push(this.px[n] - qx * w / 2, this.py[n] - qy * w / 2);
    }
    // the body is a tube of overlapping scale discs: each disc's rim overlaps the next one, which reads as scales
    for (let n = vis - 1; n >= 1; n--) for (const t of [0.5, 0]) {
      const m = n - t, a = Math.floor(m), b = Math.min(N - 1, a + 1), f = m - a, x = this.px[a] + (this.px[b] - this.px[a]) * f, y = this.py[a] + (this.py[b] - this.py[a]) * f, w = (wd[a] + ((wd[b] ?? wd[a]) - wd[a]) * f) * 0.62;
      const farHalf = Math.sin(this.aim + (m / (N - 1)) * TURNS * 6.2832 + this.spin) <= 0 || this.flyMix > 0.5, g = farHalf ? this.rear : this.front, fade = 1 - m / (N * 1.25), al = A * fade * (farHalf ? 1 : 0.34);
      g.fillStyle(fill, 0.78 * al); g.fillCircle(x, y, w);
      g.fillStyle(core, 0.5 * al); g.fillCircle(x - w * 0.12, y - w * 0.28, w * 0.5);
      g.lineStyle(1.6, edge, 0.85 * al); g.strokeCircle(x, y, w);
    }
    const right = Math.abs(Math.cos(this.aim)) > 0.3 ? Math.cos(this.aim) > 0 : this.lastRight, ang = Math.atan2(hy - this.py[3], Math.abs(hx - this.px[3]) + 4) * 0.5 * (right ? 1 : -1), fk = heroFxKey('astra', `odhead_f${i.form}${Math.floor(clock * 7) % 4}`);
    if (this.scene.textures.exists(fk)) { const w = 150 * sc * (0.6 + 0.4 * Math.min(1, A * 1.6)); this.head.setTexture(fk).setVisible(true).setPosition(Math.round(hx), Math.round(hy)).setScale((w / this.head.width) * (right ? 1 : -1), w / this.head.width).setRotation(ang).setAlpha(Math.min(1, A * 1.3)); }
    this.lastRight = right; this.fresh = false;
  }
  destroy() { this.rear.destroy(); this.front.destroy(); this.head.destroy(); }
}
