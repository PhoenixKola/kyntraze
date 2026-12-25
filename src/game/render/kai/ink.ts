import Phaser from 'phaser';

/** Immediate-mode, pooled sprite drawing for continuous Kai effects: each frame `begin()`, describe what is visible with `img` / `tile`, then `end()` hides whatever was not used.
 *  Nothing is created once the pool is warm; the cap bounds the worst case. Positions are not rounded (smooth gradients), actors keep their pixel snapping. */
export type Blend = 'add' | 'normal' | 'screen';
const BLEND = { add: Phaser.BlendModes.ADD, normal: Phaser.BlendModes.NORMAL, screen: Phaser.BlendModes.SCREEN } as const;
export interface InkOpt {
  sx?: number;
  sy?: number;
  rot?: number;
  a?: number;
  tint?: number;
  blend?: Blend;
  depth?: number;
  ox?: number;
  oy?: number;
}

export class Ink {
  private imgs: Phaser.GameObjects.Image[] = [];
  private tiles: Phaser.GameObjects.TileSprite[] = [];
  private ui = 0;
  private ti = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
    private readonly cap = 160,
  ) {}
  begin() {
    this.ui = 0;
    this.ti = 0;
  }
  get used() {
    return this.ui + this.ti;
  }
  img(key: string, x: number, y: number, o: InkOpt = {}): Phaser.GameObjects.Image | null {
    const a = o.a ?? 1;
    if (a <= 0.004 || !this.scene.textures.exists(key)) return null;
    let im = this.imgs[this.ui];
    if (!im) {
      if (this.imgs.length >= this.cap) return null;
      im = this.scene.add.image(0, 0, key);
      this.imgs.push(im);
    }
    this.ui++;
    if (im.texture.key !== key) im.setTexture(key);
    im.setVisible(true)
      .setPosition(x, y)
      .setScale(o.sx ?? 1, o.sy ?? o.sx ?? 1)
      .setRotation(o.rot ?? 0)
      .setAlpha(Math.min(1, a))
      .setBlendMode(BLEND[o.blend ?? 'add'])
      .setDepth(o.depth ?? this.depth)
      .setOrigin(o.ox ?? 0.5, o.oy ?? 0.5);
    if (o.tint !== undefined) im.setTint(o.tint);
    else im.clearTint();
    return im;
  }
  /** a texture stretched to a world size (w x h px) instead of a scale */
  size(key: string, x: number, y: number, w: number, h: number, o: InkOpt = {}) {
    const f = this.scene.textures.exists(key) ? this.scene.textures.get(key).getSourceImage() : null;
    if (!f || w <= 0.01 || h <= 0.01) return null;
    return this.img(key, x, y, { ...o, sx: w / f.width, sy: h / f.height });
  }
  /** a scrolling strip from (x, y) along `rot`, `len` long and `h` tall; `scroll` is the texture offset in texture px (u) */
  tile(key: string, x: number, y: number, len: number, h: number, scroll: number, o: InkOpt = {}) {
    const a = o.a ?? 1;
    if (a <= 0.004 || len < 1 || h < 0.2 || !this.scene.textures.exists(key)) return null;
    let t = this.tiles[this.ti];
    if (!t) {
      if (this.tiles.length >= 24) return null;
      t = this.scene.add.tileSprite(0, 0, 8, 8, key);
      this.tiles.push(t);
    }
    this.ti++;
    if (t.texture.key !== key) t.setTexture(key);
    const th = t.frame?.height || 16;
    t.width = len / (o.sx ?? 1);
    t.height = th;
    t.tilePositionX = scroll;
    t.setVisible(true)
      .setPosition(x, y)
      .setOrigin(o.ox ?? 0, 0.5)
      .setRotation(o.rot ?? 0)
      .setScale(o.sx ?? 1, h / th)
      .setAlpha(Math.min(1, a))
      .setBlendMode(BLEND[o.blend ?? 'add'])
      .setDepth(o.depth ?? this.depth);
    if (o.tint !== undefined) t.setTint(o.tint);
    else t.clearTint();
    return t;
  }
  /** a straight soft line from a to b (`key` should be a horizontal strip such as kx-bolt / kx-edge) */
  line(key: string, x0: number, y0: number, x1: number, y1: number, h: number, o: InkOpt = {}) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 0.5) return null;
    return this.size(key, x0, y0, d, h, { ...o, rot: Math.atan2(y1 - y0, x1 - x0), ox: 0, oy: 0.5 });
  }
  end() {
    for (let i = this.ui; i < this.imgs.length; i++) if (this.imgs[i].visible) this.imgs[i].setVisible(false);
    for (let i = this.ti; i < this.tiles.length; i++) if (this.tiles[i].visible) this.tiles[i].setVisible(false);
  }
  clear() {
    this.begin();
    this.end();
  }
  destroy() {
    this.imgs.forEach(i => i.destroy());
    this.tiles.forEach(t => t.destroy());
    this.imgs = [];
    this.tiles = [];
  }
}
