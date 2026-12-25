import Phaser from 'phaser';
import { fxFiles, isPainted, isSequence } from '../choreo';
import type { EnemyView, HeroView } from '../views';
import type { BattleScene } from '../BattleScene';

const MAX_FX = 220;

/** Short-lived pictures on the board: flashes, beams, projectiles, motes and ghosts. */
export class BattleFx {
  constructor(private readonly scene: BattleScene) {}

  /** transient effect sprites, oldest first: a hard ceiling so no sequence can pile up draw calls */
  private readonly fx = new Set<Phaser.GameObjects.Sprite>();
  /** One effect sprite by key; four-frame effects animate. `keep` marks a long-lived prop outside the transient ceiling. */
  img(
    key: string,
    x: number,
    y: number,
    o: {
      w?: number;
      a?: number;
      tint?: number;
      rot?: number;
      ox?: number;
      oy?: number;
      depth?: number;
      add?: boolean;
      keep?: boolean;
    } = {},
  ): Phaser.GameObjects.Sprite {
    const seq = isSequence(key),
      tex = seq ? `${key}#0` : key,
      ok = this.scene.textures.exists(tex);
    if (!ok) console.error(`[tactics] missing effect texture ${key}`);
    const im = this.scene.add.sprite(x, y, ok ? tex : 'ab/flash');
    if (seq && this.scene.anims.exists(`${key}-seq`)) im.play(`${key}-seq`);
    im.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5)
      .setAlpha(o.a ?? 1)
      .setRotation(o.rot ?? 0)
      .setDepth(o.depth ?? 35);
    if (o.add !== false && !isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD);
    if (o.tint) im.setTint(o.tint);
    if (o.w) im.setScale(o.w / this.fxWidth(key, im));
    if (!ok) im.setVisible(false);
    if (!o.keep) {
      this.fx.add(im);
      im.once(Phaser.GameObjects.Events.DESTROY, () => this.fx.delete(im));
      if (this.fx.size > MAX_FX) this.fx.values().next().value?.destroy();
    }
    return im;
  }
  /** the widest frame of an effect, so an animated one never swells past the size asked for */
  private fxWidth(key: string, im: Phaser.GameObjects.Sprite) {
    return Math.max(
      1,
      ...(isSequence(key)
        ? fxFiles(key)
            .filter(([k]) => this.scene.textures.exists(k))
            .map(([k]) => this.scene.textures.get(k).getSourceImage().width)
        : [im.width]),
    );
  }
  /** a short flash sprite that fades out and removes itself */
  blip(
    key: string,
    x: number,
    y: number,
    o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number } = {},
    ms = 260,
  ) {
    const im = this.img(key, x, y, o);
    this.scene.tweens.add({ targets: im, alpha: 0, duration: this.scene.T(ms), onComplete: () => im.destroy() });
    return im;
  }
  /** an effect sprite that grows from w0 to w1 while fading out */
  async pulse(
    key: string,
    x: number,
    y: number,
    o: {
      w0: number;
      w1: number;
      ms: number;
      a?: number;
      tint?: number;
      rot?: number;
      ox?: number;
      oy?: number;
      depth?: number;
      ease?: string;
      /** squash onto the floor */ flat?: number;
    },
  ) {
    const im = this.img(key, x, y, { w: o.w0, a: o.a ?? 1, tint: o.tint, rot: o.rot, ox: o.ox, oy: o.oy, depth: o.depth });
    const k = o.w1 / o.w0;
    if (o.flat) im.scaleY *= o.flat;
    await this.scene.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: 0 }, o.ms, o.ease ?? 'Quad.easeIn');
    im.destroy();
  }
  async fly(
    key: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    ms: number,
    o: { w?: number; tint?: number; arc?: number; rotate?: boolean } = {},
  ) {
    const im = this.img(key, from.x, from.y, {
      w: o.w ?? 40,
      tint: o.tint,
      rot: o.rotate === false ? 0 : Math.atan2(to.y - from.y, to.x - from.x),
    });
    const arc = o.arc ?? 0,
      p = { t: 0 };
    await new Promise<void>(res => {
      if (this.scene.dead) {
        res();
        return;
      }
      this.scene.tweens.add({
        targets: p,
        t: 1,
        duration: this.scene.T(ms),
        ease: 'Sine.easeIn',
        onUpdate: () => im.setPosition(from.x + (to.x - from.x) * p.t, from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc),
        onComplete: () => res(),
      });
    });
    im.destroy();
  }
  /** a generated energy streak laid from a to b; the caller owns it */
  beam(
    a: { x: number; y: number },
    b: { x: number; y: number },
    o: { h: number; tint?: number; a?: number; depth?: number },
  ): Phaser.GameObjects.Sprite {
    const im = this.img('tf/fx_streak', a.x, a.y, {
      ox: 0.07,
      a: o.a ?? 1,
      tint: o.tint,
      depth: o.depth ?? 36,
      rot: Math.atan2(b.y - a.y, b.x - a.x),
    });
    im.setDisplaySize(Math.hypot(b.x - a.x, b.y - a.y) * 1.16 + 20, o.h);
    return im;
  }
  streak(a: { x: number; y: number }, b: { x: number; y: number }, o: { w: number; tint?: number; ms: number; depth?: number }) {
    const im = this.beam(a, b, { h: o.w, tint: o.tint, depth: o.depth });
    this.scene.tweens.add({
      targets: im,
      alpha: 0,
      scaleY: im.scaleY * 0.25,
      duration: this.scene.T(o.ms),
      ease: 'Quad.easeIn',
      onComplete: () => im.destroy(),
    });
  }
  /** motes drawn into a point, or thrown up out of it */
  motes(at: { x: number; y: number }, tint: number, n: number, way: 'in' | 'out', ms: number) {
    const count = this.scene.ctl.settings.reduced ? Math.ceil(n / 4) : n;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996,
        d = 80 + ((i * 47) % 150),
        far = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * 0.7 - (way === 'out' ? 90 : 0) };
      this.scene.time.delayedCall(this.scene.T((i / count) * ms * 0.5), () => {
        if (this.scene.dead) return;
        const from = way === 'in' ? far : at,
          to = way === 'in' ? at : far,
          m = this.img('ab/flash', from.x, from.y, { w: 10 + ((i * 13) % 18), tint, depth: i % 2 ? 37 : 24, a: way === 'in' ? 0 : 0.95 });
        void this.scene
          .tw(m, { x: to.x, y: to.y, alpha: way === 'in' ? 0.95 : 0 }, ms * 0.6, way === 'in' ? 'Cubic.easeIn' : 'Sine.easeOut')
          .then(() => m.destroy());
      });
    }
  }
  each(p: { t: number }, to: { t: number }, ms: number, ease: string, fn: (t: number) => void): Promise<void> {
    return new Promise(res => {
      if (this.scene.dead) {
        res();
        return;
      }
      this.scene.tweens.add({ targets: p, t: to.t, duration: this.scene.T(ms), ease, onUpdate: () => fn(p.t), onComplete: () => res() });
    });
  }
  /** a tinted copy of the hero's current frame (afterimages and summons) */
  copyOf(h: HeroView, x: number, y: number, tint: number, alpha: number): Phaser.GameObjects.Sprite {
    const f = h.frameNow();
    return this.scene.add
      .sprite(x, y, f.key, f.frame)
      .setOrigin(f.ox, f.oy)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(9 + y / 1000);
  }
  /** a fading tinted copy of a foe's current frame: the trail of an agile body */
  foeGhost(v: EnemyView, tint: number, ms: number) {
    if (this.scene.ctl.settings.reduced) return;
    const g = this.scene.add
      .sprite(v.spr.x, v.spr.y, v.spr.texture.key, v.spr.frame.name)
      .setOrigin(v.spr.originX, v.spr.originY)
      .setScale(v.spr.scaleX, v.spr.scaleY)
      .setFlipX(true)
      .setTint(tint)
      .setAlpha(0.45)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(v.spr.depth - 0.01);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: this.scene.T(ms), onComplete: () => g.destroy() });
  }
  ghost(h: HeroView, ms: number, tint: number) {
    if (this.scene.ctl.settings.reduced) return;
    const g = this.copyOf(h, h.x, h.y, tint, 0.55);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: this.scene.T(ms), onComplete: () => g.destroy() });
  }
  /** The commit of a transformation or a merge: the new body lit from inside in the form's colour, swelling out as two fading shells. The hero stays readable underneath. */
  formShell(h: HeroView, tint: number) {
    for (const [i, a] of [
      [0, 0.75],
      [1, 0.45],
    ] as const) {
      const g = this.copyOf(h, h.x, h.y, tint, a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(h.spr.depth + 0.5);
      const k = g.scaleX;
      this.scene.tweens.add({
        targets: g,
        alpha: 0,
        scaleX: k * (1.18 + i * 0.22),
        scaleY: k * (1.12 + i * 0.18),
        delay: this.scene.T(i * 90),
        duration: this.scene.T(460 + i * 120),
        ease: 'Cubic.easeOut',
        onComplete: () => g.destroy(),
      });
    }
  }
}
