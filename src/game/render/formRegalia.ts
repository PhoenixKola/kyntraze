/** Draws the pieces a transformed fighter wears (presentation/forms/regalia.ts places them): springs for lean and fold, the unfolding when the form lands, the fraying when it runs out, and the scatter when it ends. */
import Phaser from 'phaser';
import { PIECES, type PieceId } from '../../presentation/forms/pieces';
import { FORMS, burnOf, hex, type FormId } from '../../presentation/forms/forms';
import { REGALIA, layoutRegalia, type Item, type Sway } from '../../presentation/forms/regalia';
import { SOFT_LIGHT_KEY, ensureTexture } from './lightLayer';

export const pieceKey = (id: PieceId) => `tf-${id}`;
export const pieceUrl = (id: PieceId) => `/art/forms/${id}.webp`;
export const piecesOf = (ids: readonly FormId[]): PieceId[] => [...new Set(ids.flatMap(id => REGALIA[id].map(p => p.art)))];
export interface RegaliaIn {
  dt: number;
  id: FormId | null;
  drive: number;
  x: number;
  y: number;
  scale: number;
  facing: string;
  vx: number;
  vy: number;
  maxSpeed: number;
  dashing: boolean;
  striking: boolean;
  flying: boolean;
  alpha: number;
  bank: number /** something else already owns the outline (an overdrive's spirit) */;
  yielded: boolean;
  crowded: boolean;
  reduced: boolean /** the wearer's own depth, in games that sort several by it */;
  depth?: number;
}
interface Loose {
  im: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  vr: number;
  t: number;
  s: number;
}
const BACK = 9.24,
  FRONT = 10.42;

export class FormRegalia {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly halo: Phaser.GameObjects.Image;
  private readonly items: Item[] = [];
  private readonly loose: Loose[] = [];
  private readonly w: Sway = { t: 0, side: 0, away: false, lean: 0, fold: 0, open: 0, burn: 0, air: 0 };
  private leanV = 0;
  private openV = 0;
  private id: FormId | null = null;
  private show = 1;
  private strike = 0;
  constructor(private readonly scene: Phaser.Scene) {
    ensureTexture(scene);
    this.halo = scene.add.image(0, 0, SOFT_LIGHT_KEY).setBlendMode(Phaser.BlendModes.ADD).setDepth(9.16).setVisible(false);
  }
  /** QA: how many pieces are drawn, and how far out they are */
  stats() {
    return { id: this.id, pieces: this.items.length, open: this.w.open, burn: this.w.burn, loose: this.loose.length };
  }
  update(i: RegaliaIn) {
    const w = this.w,
      dt = Math.min(0.05, i.dt);
    if (i.id !== this.id) {
      if (this.id && !i.reduced) this.scatter(FORMS[this.id].main);
      this.id = i.id;
      w.open = 0;
      this.openV = 0;
      w.lean = 0;
      this.leanV = 0;
      this.show = 1;
    }
    this.drift(dt);
    if (!i.id) {
      this.hide(0);
      this.halo.setVisible(false);
      return;
    }
    const sp = Math.min(1.2, Math.hypot(i.vx, i.vy) / Math.max(60, i.maxSpeed)),
      f = FORMS[i.id];
    w.t += dt * (i.reduced ? 0.4 : 1);
    w.side = i.facing === 'east' ? 1 : i.facing === 'west' ? -1 : 0;
    w.away = i.facing === 'north';
    this.strike = i.striking ? Math.min(1, this.strike + dt * 9) : Math.max(0, this.strike - dt * 3.5);
    const wantFold = (i.dashing ? 1 : 0.42 * sp) - 0.38 * this.strike,
      wantLean = i.reduced ? 0 : Phaser.Math.Clamp((-i.vx / Math.max(60, i.maxSpeed)) * (i.dashing ? 0.42 : 0.17), -0.45, 0.45) + i.bank;
    w.fold += (wantFold - w.fold) * (1 - Math.exp(-dt * (i.dashing ? 22 : 8)));
    this.leanV += ((wantLean - w.lean) * 95 - this.leanV * 9) * dt;
    w.lean += this.leanV * dt;
    if (i.reduced) w.open = Math.min(1, w.open + dt * 4);
    else {
      this.openV += ((1 - w.open) * 130 - this.openV * 11.5) * dt;
      w.open = Math.max(0, w.open + this.openV * dt);
    }
    w.air += ((i.flying ? 1 : 0) - w.air) * Math.min(1, dt * 6);
    w.burn = burnOf(i.drive);
    this.show += ((i.yielded ? 0 : 1) - this.show) * Math.min(1, dt * 8);
    layoutRegalia(i.id, w, this.items);
    const flick =
        w.burn > 0 && !i.reduced ? 1 - w.burn * (0.3 + 0.35 * Math.max(0, Math.sin(w.t * 31) * Math.sin(w.t * 13.7))) : 1 - 0.35 * w.burn,
      a = i.alpha * this.show * flick * (i.crowded ? 0.82 : 1),
      k = i.scale;
    this.items.forEach((q, n) => {
      const im = this.at(n),
        art = PIECES[q.art],
        key = pieceKey(q.art);
      if (!this.scene.textures.exists(key)) {
        im.setVisible(false);
        return;
      }
      const c = Math.round(255 * (1 - q.shade)),
        z = i.depth === undefined ? (q.front ? FRONT : BACK) + n * 0.002 : i.depth + (q.front ? 0.002 : -0.012) + n * 0.0004;
      im.setTexture(key, q.frame)
        .setOrigin(art.ox, art.oy)
        .setPosition(i.x + q.x * k, i.y + q.y * k)
        .setRotation(q.rot)
        .setScale(q.sx * k, q.sy * k)
        .setAlpha(a * q.a)
        .setDepth(z)
        .setTint((c << 16) | (c << 8) | c)
        .setVisible(a > 0.02);
    });
    this.hide(this.items.length);
    const r = (150 + 34 * f.tier) * k * 2;
    this.halo
      .setVisible(a > 0.02)
      .setDepth(i.depth === undefined ? 9.16 : i.depth - 0.013)
      .setTint(hex(f.main))
      .setPosition(i.x, i.y - 82 * k)
      .setDisplaySize(r * w.open, r * 0.92 * w.open)
      .setAlpha((0.2 + 0.05 * f.tier + 0.04 * Math.sin(w.t * 3.1) + 0.12 * this.strike) * a);
  }
  private at(n: number) {
    return (this.pool[n] ??= this.scene.add.image(0, 0, SOFT_LIGHT_KEY).setVisible(false));
  }
  private hide(from: number) {
    for (let n = from; n < this.pool.length; n++) this.pool[n].setVisible(false);
    if (!from) this.items.length = 0;
  }
  /** the form is over: every piece tears loose where it stood and falls apart in the air */
  private scatter(tint: string) {
    this.items.forEach((_q, n) => {
      const im = this.pool[n];
      if (!im?.visible || this.loose.length >= 14) return;
      const c = this.scene.add
        .image(im.x, im.y, im.texture.key, im.frame.name)
        .setOrigin(im.originX, im.originY)
        .setRotation(im.rotation)
        .setScale(im.scaleX, im.scaleY)
        .setDepth(im.depth)
        .setAlpha(im.alpha)
        .setTint(hex(tint));
      const out = im.scaleX < 0 ? 1 : -1;
      this.loose.push({
        im: c,
        vx: out * (26 + Math.random() * 46),
        vy: -52 - Math.random() * 44,
        vr: out * (0.5 + Math.random() * 1.1),
        t: 0,
        s: 1,
      });
    });
  }
  private drift(dt: number) {
    for (let n = this.loose.length - 1; n >= 0; n--) {
      const q = this.loose[n];
      q.t += dt;
      const u = q.t / 0.75;
      if (u >= 1) {
        q.im.destroy();
        this.loose.splice(n, 1);
        continue;
      }
      q.vy += 70 * dt;
      q.im.x += q.vx * dt;
      q.im.y += q.vy * dt;
      q.im.rotation += q.vr * dt;
      q.im.scaleX *= 1 - 0.7 * dt;
      q.im.scaleY *= 1 - 0.7 * dt;
      q.im.setAlpha((1 - u) * (u < 0.3 || Math.floor(q.t * 36) % 2 ? 1 : 0.45));
      if (u > 0.55) q.im.setTint(0x6a6a72);
    }
  }
  destroy() {
    for (const i of this.pool) i.destroy();
    for (const q of this.loose) q.im.destroy();
    this.halo.destroy();
    this.pool.length = 0;
    this.loose.length = 0;
  }
}
