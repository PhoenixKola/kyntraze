import { FONT } from './font';
import Phaser from 'phaser';
import { isPainted } from '../../../tactics/presentation/choreo';
import { accentLook, coreKey, type Beat } from '../../../presentation/accents';
import { CARD } from '../../content/cards';
import { CardQuad, type LivingCard } from '../LivingCard';
import { fxFrames } from '../kits';
import type { LegendsScene, Point } from '../LegendsScene';

/** Short-lived light on the table: numbers, bursts, rings, bolts, beams and echoes. */
export class TableFx {
  constructor(private readonly scene: LegendsScene) {}

  mote = 0;

  /* ------------------------------------------------------------------ effects */
  fade(o: Phaser.GameObjects.GameObject, props: Record<string, unknown>, ms: number) {
    this.scene.live++;
    this.scene.tweens.add({
      targets: o,
      ...props,
      duration: ms * this.scene.pace,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.scene.live--;
        o.destroy();
      },
    });
  }
  number(at: Point, text: string, color: string, size = 34) {
    if (this.scene.skipping) return;
    const t = this.scene.add
      .text(at.x, at.y, text, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#130a05',
        strokeThickness: 6,
        resolution: this.scene.res,
      })
      .setOrigin(0.5)
      .setDepth(90)
      .setScale(1.5);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.fade(t, { y: at.y - 46, alpha: { from: 1, to: 0, delay: 480 } }, 980);
  }
  burst(at: Point, tint: number, n = 12, spread = 60) {
    if (this.scene.skipping || this.scene.live > 160) return;
    const count = this.scene.ctl.settings.reduced ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + i,
        p = this.scene.add
          .image(at.x, at.y, 'lg-orb')
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(85)
          .setScale(0.5 + (i % 3) * 0.2);
      this.fade(
        p,
        { x: at.x + Math.cos(a) * spread * (0.6 + (i % 4) / 6), y: at.y + Math.sin(a) * spread * 0.7, alpha: 0, scale: 0.1 },
        420 + (i % 3) * 90,
      );
    }
  }
  ring(at: Point, tint: number, w = 90, h = 110) {
    if (this.scene.skipping) return;
    const r = this.scene.add.ellipse(at.x, at.y, w, h).setStrokeStyle(4, tint, 1).setDepth(86).setScale(0.4);
    this.fade(r, { scale: 1.35, alpha: 0 }, 460);
  }
  rising(at: Point, tint: number, n = 14) {
    if (this.scene.skipping || this.scene.live > 160) return;
    for (let i = 0; i < (this.scene.ctl.settings.reduced ? 5 : n); i++) {
      const x = at.x + ((i * 37) % 80) - 40,
        p = this.scene.add
          .image(x, at.y, 'lg-orb')
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(84)
          .setScale(0.28 + (i % 3) * 0.12);
      this.fade(p, { y: at.y - 70 - ((i * 23) % 80), alpha: 0 }, 520 + (i % 5) * 80);
    }
  }
  /** one piece of real effect art, `size` wide, playing its frames if it has them */
  art(
    key: string,
    at: Point,
    size: number,
    ms: number,
    o: { depth?: number; flat?: number; from?: number; flip?: boolean; alpha?: number } = {},
  ): Phaser.GameObjects.Image | null {
    if (this.scene.skipping || this.scene.dead) return null;
    const frames = fxFrames(key).filter(k => this.scene.textures.exists(k));
    if (!frames.length) return null;
    const im = this.scene.add
      .image(at.x, at.y, frames[0])
      .setDepth(o.depth ?? 87)
      .setFlipX(!!o.flip);
    if (!isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD);
    const s = size / Math.max(1, im.width),
      flat = o.flat ?? 1,
      from = o.from ?? 0.6;
    im.setScale(s * from, s * from * flat).setAlpha(o.alpha ?? 1);
    frames.forEach((f, i) => {
      if (i)
        this.scene.time.delayedCall((i * ms * this.scene.pace) / (frames.length + 1), () => {
          if (im.active) im.setTexture(f);
        });
    });
    this.scene.tweens.add({ targets: im, scaleX: s, scaleY: s * flat, duration: ms * this.scene.pace * 0.5, ease: 'Cubic.easeOut' });
    this.fade(im, { alpha: { from: o.alpha ?? 1, to: 0, delay: ms * this.scene.pace * 0.6 } }, ms * 0.4);
    return im;
  }
  /** a champion state's own element on a beat (Kai sparks, Ren claws, Sora shards, Vex cuts, Astra blades): the five families read apart even where staging is shared */
  accent(def: string, beat: Beat, at: Point, size: number, o: { flip?: boolean; ms?: number } = {}) {
    const c = CARD[def];
    if (!c?.hero || (beat === 'gather' && this.scene.reduced)) return;
    const l = accentLook(c.hero, beat),
      key = l && coreKey(c.hero, c.stage ?? 0, l.name);
    if (!l || !key) return;
    const p = l.rise ? { x: at.x, y: at.y - size * 0.42 } : at,
      ms = o.ms ?? (beat === 'contact' ? 340 : beat === 'cast' ? 360 : 560);
    this.art(key, p, size, ms, {
      flat: l.flat ? 0.5 : 1,
      from: beat === 'gather' ? 1.6 : beat === 'contact' ? 0.7 : 0.5,
      depth: l.flat ? 60 : 87,
      flip: o.flip,
    });
  }
  /** a soft local light (no full-table flash): `size` across, fading as it swells */
  bloom(at: Point, tint: number, size = 300, ms = 520, alpha = 0.5) {
    if (this.scene.skipping || this.scene.reduced) return;
    const g = this.scene.add.image(at.x, at.y, 'lg-glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(84).setAlpha(alpha);
    g.setDisplaySize(size, size * 0.8);
    this.fade(g, { scaleX: g.scaleX * 1.3, scaleY: g.scaleY * 1.3, alpha: 0 }, ms);
  }
  /** a figure steps out of its card: the same painting without the frame, moved on its own */
  spirit(a: LivingCard, o: Partial<CardQuad> = {}): CardQuad {
    const q = new CardQuad(this.scene, a.def, a.side, a.scale, a.iid);
    Object.assign(q, { x: a.x, y: a.y, size: a.size, angle: a.angle, pop: a.pop, popX: a.popX, popY: a.popY, clock: a.clock, frame: 0 }, o);
    q.depth(82).draw();
    this.scene.quads.add(q);
    this.scene.props.add(q);
    return q;
  }
  dismiss(q: CardQuad) {
    this.scene.quads.delete(q);
    this.scene.props.delete(q);
    q.destroy();
  }
  /** coloured echoes of a moving figure, left behind while it flies */
  echoes(q: CardQuad, a: LivingCard, tint: number, every = 26) {
    const c: [number, number, number] = [((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255];
    return this.scene.time.addEvent({
      delay: every,
      loop: true,
      callback: () => {
        if (!q.active || this.scene.skipping || this.scene.reduced || this.scene.quads.size > 9) return;
        const e = this.spirit(a, {
          x: q.x,
          y: q.y,
          size: q.size,
          angle: q.angle,
          yaw: q.yaw,
          pitch: q.pitch,
          pop: q.pop,
          frame: 0,
          flat: [...c, 0.72],
          alpha: 0.5,
        });
        e.depth(80);
        void this.scene.tw(e, { alpha: 0, size: e.size * 0.94 }, 240, 'Quad.easeOut').then(() => this.dismiss(e));
      },
    });
  }
  /** a comet of light along the path of a charge */
  streak(from: Point, to: Point, tint: number, w: number, ms = 360) {
    if (this.scene.skipping) return;
    const d = Math.hypot(to.x - from.x, to.y - from.y),
      turn = Math.atan2(to.y - from.y, to.x - from.x);
    for (const [c, k, al] of [
      [tint, 1, 0.9],
      [0xffffff, 0.34, 0.9],
    ] as const) {
      const s = this.scene.add
        .image(to.x, to.y, 'lg-streak')
        .setOrigin(0.96, 0.5)
        .setRotation(turn)
        .setTint(c)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(79)
        .setAlpha(al);
      s.setDisplaySize(d + 30, w * k);
      this.fade(s, { alpha: 0, scaleY: s.scaleY * 0.2 }, ms);
    }
  }
  async bolt(from: Point, to: Point, tint: number, ms = 300) {
    if (this.scene.skipping) return;
    const head = this.scene.add
      .image(from.x, from.y, 'lg-orb')
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(88)
      .setScale(1.5);
    this.scene.props.add(head);
    const trail = this.scene.time.addEvent({
      delay: 22,
      loop: true,
      callback: () => {
        if (!head.active) return;
        const t = this.scene.add.image(head.x, head.y, 'lg-orb').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(87);
        this.fade(t, { scale: 0.15, alpha: 0 }, 220);
      },
    });
    await this.scene.tw(head, { x: to.x, y: to.y }, ms, 'Quad.easeIn');
    trail.remove();
    this.scene.props.delete(head);
    head.destroy();
  }
  beam(from: Point, to: Point, tint: number, width = 1) {
    if (this.scene.skipping) return;
    const g = this.scene.add.graphics().setDepth(88).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(26 * width, tint, 0.28)
      .lineBetween(from.x, from.y, to.x, to.y)
      .lineStyle(12 * width, tint, 0.8)
      .lineBetween(from.x, from.y, to.x, to.y)
      .lineStyle(4 * width, 0xffffff, 1)
      .lineBetween(from.x, from.y, to.x, to.y);
    this.fade(g, { alpha: 0 }, 420 * width);
  }
  /** the ring of light that runs across the whole table as it changes */
  wave(at: Point, tint: number) {
    if (this.scene.skipping || this.scene.reduced) return;
    for (let i = 0; i < 3; i++) {
      const r = this.scene.add
        .ellipse(at.x, at.y, 200, 110)
        .setStrokeStyle(9 - i * 3, i === 2 ? 0xffffff : tint, 0.9)
        .setDepth(10)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.3);
      this.fade(r, { scale: 8 - i, alpha: 0 }, 900 + i * 120);
    }
  }
}
