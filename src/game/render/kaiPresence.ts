/** Kai Transformation Presence 2.0 (Kai's three transformed forms only): an energy silhouette that breathes and lags behind the body, body-bound energy at shoulders / fists / feet, afterimages that echo the real sprite on fast movement, and small ground shockwaves. Code-drawn from existing textures and the live sprite frame; reads render state only. */
import Phaser from 'phaser';

/** ImageGen sheets (art/fx-b24 -> public/art/fx/kai-p): per form 4 variants of a limb-wrapping energy arc (the ring and wisp sheets are retired). */
const KP_FORM = ['', 'flare', 'comet', 'still'] as const;
export const KP_NAMES = (['flare', 'comet', 'still'] as const).flatMap(f =>
  (['wrap'] as const).flatMap(k => [0, 1, 2, 3].map(i => `${f}_${k}${i}`)),
);
export const kpKey = (n: string) => `kp-${n}`;
export const kpUrl = (n: string) => `/art/fx/kai-p/${n}.png`;
interface Look {
  col: number;
  hot: number;
  sil: number;
  ghost: number;
  ghostLife: number;
}
const LOOK: Record<1 | 2 | 3, Look> = {
  1: { col: 0xff9a2e, hot: 0xffd27a, sil: 0.22, ghost: 0.18, ghostLife: 0.3 },
  2: { col: 0xffcf2a, hot: 0xfff2a0, sil: 0.28, ghost: 0.34, ghostLife: 0.34 },
  3: { col: 0xcfdcff, hot: 0xffffff, sil: 0.2, ghost: 0.3, ghostLife: 0.5 },
};
interface Ghost {
  spr: Phaser.GameObjects.Sprite;
  life: number;
  max: number;
  a: number;
}
export interface PresenceInput {
  dt: number;
  form: 0 | 1 | 2 | 3;
  on: boolean;
  hero: Phaser.GameObjects.Sprite;
  srcKey: string;
  srcFrame: number | string;
  scale: number;
  dashing: boolean;
  casting: boolean;
  reduced: boolean;
  crowded: boolean;
  hand: { m: { x: number; y: number } } | null;
  running: boolean;
}

export class KaiPresence {
  private sil: Phaser.GameObjects.Sprite[] = [];
  private ghosts: Ghost[] = [];
  private lx = 0;
  private ly = 0;
  private px = 0;
  private py = 0;
  private clock = 0;
  private ghostClock = 0;
  private speed = 0;
  private lastDir = { x: 0, y: 0 };
  private fresh = true;
  private jit = { x: 0, y: 0 };
  private jitClock = 0;
  private wraps: Phaser.GameObjects.Image[] = [];
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'kp-blank';
    if (!scene.textures.exists(blank)) {
      scene.textures.createCanvas(blank, 2, 2)!.refresh();
    }
    for (let i = 0; i < 2; i++)
      this.sil.push(
        scene.add
          .sprite(0, 0, blank, 0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.35 - i * 0.02)
          .setVisible(false),
      );
    for (let i = 0; i < 2; i++)
      this.wraps.push(scene.add.image(0, 0, blank).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.45).setVisible(false));
  }
  private hide() {
    for (const s of this.wraps) s.setVisible(false);
    for (const s of this.sil) s.setVisible(false);
    this.fresh = true;
  }
  update(o: PresenceInput) {
    const dt = o.running ? o.dt : 0;
    for (const g of this.ghosts) {
      if (g.life > 0) {
        g.life -= dt;
        g.spr.setVisible(g.life > 0).setAlpha(Math.max(0, g.life / g.max) * g.a);
      } else g.spr.setVisible(false);
    }
    if (!o.on || o.form < 1) {
      this.hide();
      return;
    }
    const f = o.form as 1 | 2 | 3;
    const L = LOOK[f],
      h = o.hero,
      x = h.x,
      y = h.y,
      k = o.reduced ? 0.6 : o.crowded ? 0.8 : 1;
    if (this.fresh) {
      this.lx = x;
      this.ly = y;
      this.px = x;
      this.py = y;
      this.fresh = false;
    }
    this.clock += dt;
    this.jitClock -= dt;
    if (this.jitClock <= 0) {
      this.jitClock = 0.05;
      this.jit = { x: Math.round((Math.random() - 0.5) * 5), y: Math.round((Math.random() - 0.5) * 3) };
    }
    const mvx = x - this.px,
      mvy = y - this.py,
      sp = dt > 0 ? Math.hypot(mvx, mvy) / dt : 0;
    this.speed += (sp - this.speed) * Math.min(1, dt * 12);
    const drive = Math.min(1, this.speed / 320) + (o.dashing ? 0.6 : 0) + (o.casting ? 0.3 : 0);
    let turned = false;
    if (sp > 60) {
      const d = { x: mvx / (sp * dt), y: mvy / (sp * dt) };
      turned = (this.lastDir.x !== 0 || this.lastDir.y !== 0) && d.x * this.lastDir.x + d.y * this.lastDir.y < 0.2;
      this.lastDir = d;
    }
    this.px = x;
    this.py = y;

    // energy silhouette: two body copies, larger and lagging, breathing; stronger in motion, calm at idle
    const ease = Math.min(1, dt * (f === 3 ? 7 : 10));
    this.lx += (x - this.lx) * ease;
    this.ly += (y - this.ly) * ease;
    const breathe = 0.5 + 0.5 * Math.sin(this.clock * (f === 2 ? 5.2 : f === 3 ? 1.8 : 3.1)),
      sa = L.sil * (0.55 + 0.45 * breathe) * (0.7 + 0.6 * Math.min(1, drive)) * k;
    this.sil.forEach((s, i) => {
      s.setTexture(o.srcKey, o.srcFrame)
        .setOrigin(h.originX, h.originY)
        .setFlipX(h.flipX)
        .setVisible(true)
        .setTint(i ? L.hot : L.col);
      s.tintMode = Phaser.TintModes.FILL;
      const grow = 1.06 + i * 0.07 + 0.03 * breathe + 0.05 * Math.min(1, drive),
        lag = i ? 1 : 0.55;
      const rise = f === 1 && i ? (this.clock * 0.9) % 1 : 0,
        split = f === 3 ? (i ? 4 : -4) * (0.5 + 0.5 * Math.sin(this.clock * 1.3)) : 0;
      s.setScale(o.scale * grow, o.scale * grow * (1 + 0.08 * rise))
        .setPosition(
          Math.round(x + (this.lx - x) * lag + split + (f === 2 ? this.jit.x : 0)),
          Math.round(y + (this.ly - y) * lag - 2 - 3 * breathe - 10 * rise + (f === 2 ? this.jit.y : 0)),
        )
        .setAlpha(sa * (i ? 0.55 : 1) * (f === 1 && i ? 1 - rise : 1));
    });

    const sc = o.scale / 0.5;

    // ImageGen energy bound to the body: arcs wrapped around the shins (flipbooks, pinned to the sprite)
    const fps = f === 2 ? 22 : f === 3 ? 5 : 11,
      fr = Math.floor(this.clock * fps),
      fk = KP_FORM[f],
      act = (0.5 + 0.5 * Math.min(1, drive)) * k;
    const place = (im: Phaser.GameObjects.Image, name: string, px: number, py: number, w: number, rot: number, a: number, flip = false) => {
      const key = kpKey(name);
      if (!this.scene.textures.exists(key)) {
        im.setVisible(false);
        return;
      }
      im.setTexture(key)
        .setVisible(true)
        .setPosition(Math.round(px), Math.round(py))
        .setRotation(rot)
        .setScale(((w * sc) / im.width) * (flip ? -1 : 1), (w * sc) / im.width)
        .setAlpha(Math.min(1, a));
    };
    const flipL = h.flipX ? -1 : 1;
    const W: [number, number, number, number, number][] = [
      [-8, -4, 40, 0.1, 0],
      [8, -4, 40, -0.1, 1],
    ];
    this.wraps.forEach((im, i) => {
      const q = W[i];
      place(
        im,
        `${fk}_wrap${(fr + q[4]) % 4}`,
        x + q[0] * sc * flipL,
        y + q[1] * sc * 1.6,
        q[2],
        q[3] * flipL,
        (0.3 + 0.12 * Math.sin(this.clock * 7 + i + 4)) * act,
        i % 2 === 1,
      );
    });
    // afterimages: echoes of the real frame on fast travel, dash and a sharp change of direction
    this.ghostClock -= dt;
    const want = !o.reduced && this.ghostClock <= 0 && f === 2 && (o.dashing || turned); // Pass B: Form III owns its single dash / evasion ghost (stillfireFx); Form I's dash is the shared flight layer's
    if (want) {
      this.ghostClock = f === 2 ? 0.045 : f === 3 ? 0.06 : 0.07;
      let g = this.ghosts.find(q => q.life <= 0);
      if (!g && this.ghosts.length < (o.crowded ? 2 : 4)) {
        g = { spr: this.scene.add.sprite(0, 0, o.srcKey, 0).setBlendMode(Phaser.BlendModes.ADD).setDepth(9.2), life: 0, max: 1, a: 0 };
        this.ghosts.push(g);
      }
      if (g) {
        g.max = g.life = L.ghostLife;
        g.a = L.ghost * (turned ? 1.3 : 1);
        g.spr
          .setTexture(o.srcKey, o.srcFrame)
          .setOrigin(h.originX, h.originY)
          .setFlipX(h.flipX)
          .setScale(o.scale * 1.02)
          .setPosition(Math.round(x), Math.round(y))
          .setTint(L.col)
          .setVisible(true);
        g.spr.tintMode = Phaser.TintModes.FILL;
      }
    }
  }
  destroy() {
    for (const s of this.wraps) s.destroy();
    for (const s of this.sil) s.destroy();
    for (const g of this.ghosts) g.spr.destroy();
  }
}
