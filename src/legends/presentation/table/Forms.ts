import { FONT } from './font';
import { famPalette } from '../../../content/familiars';
import { grayKey } from '../../../game/render/vexTint';
import Phaser from 'phaser';
import { ASSET_BASE } from '../../../app/assetBase';
import { revealOf } from '../../../tactics/presentation/choreo';
import { CARD } from '../../content/cards';
import type { Snap, SnapUnit } from '../../core/types';
import { formIdOf, fusionIdOf } from '../../../presentation/forms/forms';
import { formReveal } from '../../../ui/revealStore';
import type { LivingCard } from '../LivingCard';
import { lgCue, lgDuck } from '../audio';
import { ALLEGIANCE_TINT as TINT, BOSSES, KITS } from '../kits';
import { HAND, MID, SH, SW } from '../layout';
import type { LegendsScene, Point } from '../LegendsScene';

/** Champions arriving, transforming, merging and falling back to their first form. */
export class Forms {
  constructor(private readonly scene: LegendsScene) {}

  private readonly painted = new Set<string>();
  banner(title: string, small: string, tint: number) {
    if (this.scene.skipping) return;
    const colour = `#${tint.toString(16).padStart(6, '0')}`;
    const a = this.scene.add
      .text(SW / 2, 322, title.toUpperCase(), {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#fff6e0',
        stroke: '#120a1c',
        strokeThickness: 7,
        // the canvas a text is drawn on ends at its letters: without room the glow is cut off
        padding: { x: 28, y: 20 },
        shadow: { color: colour, blur: 18, stroke: true, fill: true },
        resolution: this.scene.res,
      })
      .setOrigin(0.5)
      .setDepth(95)
      .setScale(1.35)
      .setAlpha(0);
    const b = this.scene.add
      .text(SW / 2, 362, small, {
        fontFamily: FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffe9b8',
        stroke: '#0a0614',
        strokeThickness: 5,
        resolution: this.scene.res,
      })
      .setOrigin(0.5)
      .setDepth(95)
      .setAlpha(0);
    this.scene.front(true);
    for (const t of [a, b]) {
      this.scene.props.add(t);
      this.scene.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 260 * this.scene.pace, ease: 'Back.easeOut' });
      this.scene.tweens.add({
        targets: t,
        alpha: 0,
        delay: 1300 * this.scene.pace,
        duration: 300 * this.scene.pace,
        onComplete: () => {
          this.scene.props.delete(t);
          t.destroy();
          if (t === b) this.scene.front(false);
        },
      });
    }
  }

  /* ------------------------------------------------------------------ choreography */
  /** A creature that came from no hand: the ground glows and cracks, and its card pushes up out of the splinters. */
  async hatch(a: LivingCard) {
    const tint = KITS[a.card]?.tint ?? TINT[CARD[a.card].allegiance],
      s = a.home.scale;
    lgCue('charge', 0.3);
    a.busy = true;
    Object.assign(a, { x: a.home.x, y: a.home.y, alpha: 0 });
    if (!this.scene.reduced) {
      Object.assign(a, { y: a.home.y + 16 * s, size: 0.2, lift: 0 });
      this.scene.fx.ring(a.foot, tint, 40, 120);
      this.scene.fx.rising(a.foot, tint, 8);
      await this.scene.wait(170);
      lgCue('cut', 0.5);
      this.scene.cinema.shards(a.chest, tint, 18);
      this.scene.fx.burst(a.chest, tint, 12, 70);
      a.alpha = 1;
      a.hit(1, tint);
      await this.scene.tw(a, { size: 1.12, y: a.home.y - 6 * s, lift: 0.35 }, 210, 'Back.easeOut');
      await this.scene.tw(a, { size: 1, y: a.home.y, lift: 0 }, 130, 'Cubic.easeIn');
      this.scene.motion.land(a, tint, 0.6);
    } else await this.scene.tw(a, { alpha: 1 }, 220);
    a.busy = false;
    await this.scene.wait(60);
  }
  /** A card is thrown from its player's hand and slams onto its slot. */
  async emerge(a: LivingCard) {
    const tint = TINT[CARD[a.card].allegiance],
      boss = BOSSES[a.card],
      big = !!boss || a.hero || CARD[a.card].cost >= 5,
      from = a.side === 0 ? { x: HAND.x, y: 610 } : { x: SW / 2, y: 20 };
    lgCue('summon');
    a.busy = true;
    a.raise(true);
    if (this.scene.reduced) {
      Object.assign(a, { alpha: 0 });
      await this.scene.tw(a, { alpha: 1 }, 260);
    } else {
      Object.assign(a, {
        x: from.x,
        y: from.y,
        size: 0.8,
        alpha: 1,
        lift: 1,
        yaw: a.side === 0 ? 0.5 : Math.PI,
        angle: a.side === 0 ? -8 : 10,
      });
      const hover = { x: a.home.x, y: a.home.y - (a.side === 0 ? 34 : -6) };
      await this.scene.tw(
        a,
        { x: hover.x, y: hover.y, size: big ? 1.75 : 1.45, yaw: 0, angle: 0, pitch: 0.2 },
        big ? 460 : 340,
        'Cubic.easeOut',
      );
      if (big) {
        this.scene.fx.bloom(a.chest, tint, 380, 420, 0.5);
        void this.scene.tw(a, { pop: 1.14 }, 160);
        await this.scene.wait(boss ? 380 : 150);
      }
      await this.scene.tw(a, { x: a.home.x, y: a.home.y, size: 0.97, lift: 0, pitch: 0, pop: 1 }, 130, 'Cubic.easeIn');
    }
    a.raise(false);
    this.scene.motion.land(a, tint, big ? 1.3 : 1);
    lgCue('slam', big ? 0.9 : 0.4);
    this.scene.shake(big ? 0.009 : 0.003, big ? 260 : 120);
    this.scene.fx.rising(a.foot, tint, big ? 22 : 10);
    if (a.hero) this.scene.fx.accent(a.card, 'ground', a.foot, 220 * a.home.scale, { ms: 700 });
    await this.scene.tw(a, { size: 1 }, 140, 'Back.easeOut');
    if (boss) {
      lgCue('boss');
      lgDuck(1200);
      this.scene.fx.art(boss.ground, a.foot, boss.size * 1.3 * a.home.scale, 900, { flat: 0.4, from: 0.3 });
      this.scene.shake(0.014, 460);
      a.hit(0.5, boss.tint);
      this.banner(CARD[a.card].name, 'ARRIVES', boss.tint);
      await this.scene.wait(760);
    }
    a.busy = false;
    await this.scene.wait(120);
  }
  /** A champion changes state: the table darkens, the old shape whites out, the new one performs its own arrival under the state's sigil. */
  /** the beast's Overdrive fusion art (spirit wrap closing in, crest behind the champion, flare at its feet); loaded on first use */
  private async fuseArt(hero: string, at: Point, scale: number, stage = 0) {
    const sp = ({ kai: 'dragon', ren: 'fox', sora: 'phoenix', vex: 'guardian' } as Record<string, string>)[hero];
    if (!sp || this.scene.skipping || this.scene.dead) return;
    const keys = (['wrap', 'crest', 'flare'] as const).map(
        k => [k, `lg-fuse-${sp}-${k}`, `${ASSET_BASE}art/fam/fuse_${sp}_${k}.webp`] as const,
      ),
      miss = keys.filter(([, k]) => !this.scene.textures.exists(k));
    if (miss.length)
      await new Promise<void>(res => {
        for (const [, k, url] of miss) this.scene.load.image(k, url);
        this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => res());
        this.scene.load.start();
      });
    if (this.scene.dead || this.scene.skipping) return;
    const pal = famPalette(hero as 'kai', stage),
      put = (k: string, x: number, y: number, w0: number, w1: number, ms: number, depth: number, oy = 0.5) => {
        const im = this.scene.add
          .image(x, y, grayKey(this.scene, k))
          .setOrigin(0.5, oy)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(depth)
          .setAlpha(0.9)
          .setTint(k.endsWith('crest') ? pal.accent : pal.edge);
        const f = (w: number) => (w * scale) / Math.max(1, im.width);
        im.setScale(f(w0));
        this.scene.props.add(im);
        void this.scene.tw(im, { scaleX: f(w1), scaleY: f(w1), alpha: 0 }, ms * this.scene.pace, 'Quad.easeOut').then(() => {
          this.scene.props.delete(im);
          im.destroy();
        });
      };
    put(keys[0][1], at.x, at.y, 340, 80, 520, 72);
    put(keys[1][1], at.x, at.y - 8, 190, 400, 900, 54);
    put(keys[2][1], at.x, at.y + 62 * scale, 150, 260, 700, 72, 0.96);
  }
  async transform(old: LivingCard, u: SnapUnit, kind: 'awaken' | 'fuse' | 'revert', after: Snap) {
    const def = CARD[u.def],
      stage = def.stage ?? 0,
      reveal = revealOf(def.hero!, stage),
      tint = KITS[u.def]?.tint ?? TINT[def.allegiance],
      form = kind === 'fuse' ? fusionIdOf(def.hero!) : formIdOf(def.hero!, stage);
    await this.scene.need(u.def, u.owner);
    if (this.scene.dead) return;
    old.busy = true;
    if (kind === 'revert' || this.scene.reduced) {
      const big = kind !== 'revert';
      lgDuck(600);
      lgCue(big ? 'awaken' : 'summon');
      old.hit(0.7, tint);
      if (big && form && !this.scene.skipping) {
        formReveal.show(form, 'band', true, 1100 * this.scene.pace);
        await this.scene.wait(1250);
      } else await this.scene.tw(old, { yaw: Math.PI / 2 }, 170, 'Quad.easeIn');
      const a = await this.scene.actor(u);
      if (!a) return;
      this.scene.dress(a, u);
      a.busy = true;
      a.hit(0.8, tint);
      if (!big) a.yaw = -Math.PI / 2;
      this.scene.motion.lift(after);
      await this.scene.tw(a, { yaw: 0 }, 260, 'Back.easeOut');
      a.busy = false;
      return;
    }
    this.scene.front(true);
    const mid = { x: SW / 2, y: MID + 6 },
      dim = this.scene.add.rectangle(SW / 2, SH / 2, SW + 80, SH + 80, 0x03020a, 0).setDepth(55);
    this.scene.props.add(dim);
    lgDuck(1800);
    lgCue(kind === 'fuse' ? 'fuse' : 'awaken');
    // the card leaves its slot, comes to the middle of the table and spins faster and faster under a pillar of light
    old.raise(true);
    old.depth(74);
    void this.scene.tw(dim, { fillAlpha: 0.8 }, 420);
    this.scene.fx.rising(old.foot, tint, 20);
    await this.scene.tw(old, { x: mid.x, y: mid.y, size: 1.95 / old.home.scale, lift: 1, pop: 1.08 }, 480, 'Cubic.easeInOut');
    const close = this.awakeStage({ x: mid.x, y: mid.y + 70, scale: 1 }, tint);
    lgCue('charge');
    for (let i = 0; i < 3; i++)
      this.scene.time.delayedCall(i * 170 * this.scene.pace, () => this.scene.fx.ring(mid, tint, 420 - i * 70, 420 - i * 70));
    const glow = this.scene.time.addEvent({
      delay: 60,
      loop: true,
      callback: () => old.active && old.hit(Math.min(0.85, Math.abs(old.yaw) / 11), tint),
    });
    await this.scene.tw(old, { yaw: Math.PI * 3, size: 1.6 / old.home.scale }, 760, 'Cubic.easeIn');
    glow.remove();
    this.scene.fx.bloom(mid, 0xffffff, 900, 420, 0.9);
    const first = !this.painted.has(u.def) && this.scene.ctl.settings.speed !== 'fast';
    this.painted.add(u.def);
    if (form && !this.scene.skipping) {
      formReveal.show(form, first ? 'full' : 'band', false, (first ? 1500 : 850) * this.scene.pace);
      await this.scene.wait(first ? 1420 : 780);
    }
    const a = await this.scene.actor(u);
    if (!a) {
      this.scene.front(false);
      return;
    }
    this.scene.dress(a, u);
    Object.assign(a, { busy: true, x: mid.x, y: mid.y, size: 1.6 / a.home.scale, lift: 1, yaw: -Math.PI, pop: 1 });
    a.raise(true);
    a.depth(74);
    a.hit(1, 0xffffff);
    lgCue('core');
    this.scene.shake(0.012, 440);
    this.scene.fx.burst(mid, tint, 40, 210);
    this.scene.motion.impact(mid, { x: 0, y: -1 }, tint, 2);
    this.scene.fx.art(reveal.burst, mid, 380, 800, { depth: 71 });
    if (kind === 'fuse') void this.fuseArt(def.hero!, mid, 1.5, stage);
    if (!form) this.banner(def.name, kind === 'fuse' ? 'OVERDRIVE' : 'AWAKENING', tint);
    // the new form turns to face the table and stands up out of its frame
    await this.scene.tw(a, { yaw: 0, size: 2.05 / a.home.scale, pop: 1.24, popY: 10 }, 460, 'Back.easeOut');
    await this.scene.wait(kind === 'fuse' ? 700 : 460);
    void close();
    await this.scene.tw(a, { x: a.home.x, y: a.home.y - 20, size: 1.5, pop: 1.12, popY: 4 }, 320, 'Cubic.easeInOut');
    void this.scene.tw(dim, { fillAlpha: 0 }, 300);
    await this.scene.tw(a, { y: a.home.y, size: 1, lift: 0, pop: 1, popY: 0 }, 130, 'Cubic.easeIn');
    a.raise(false);
    this.scene.motion.land(a, tint, 1.9);
    this.scene.fx.accent(u.def, 'ground', a.foot, 210 * a.home.scale, { ms: 700 });
    lgCue('slam');
    this.scene.shake(0.014, 380);
    this.scene.fx.wave(a.home, tint);
    this.scene.motion.lift(after);
    this.scene.front(false);
    await this.scene.wait(420);
    this.scene.props.delete(dim);
    dim.destroy();
    a.busy = false;
  }
  /** Awakening staging: letterbox bars, a light pillar and radiating rays around the champion; the returned closer fades them out. */
  private awakeStage(home: Point & { scale: number }, tint: number): () => Promise<void> {
    const parts: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image)[] = [],
      keep = <T extends Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image>(r: T) => {
        this.scene.props.add(r);
        parts.push(r);
        return r;
      };
    const top = keep(this.scene.add.rectangle(SW / 2, -70, SW, 140, 0x000000).setDepth(57)),
      bot = keep(this.scene.add.rectangle(SW / 2, SH + 70, SW, 140, 0x000000).setDepth(57));
    void this.scene.tw(top, { y: 46 }, 320, 'Cubic.easeOut');
    void this.scene.tw(bot, { y: SH - 46 }, 320, 'Cubic.easeOut');
    const cy = home.y - 70 * home.scale,
      pillar = keep(
        this.scene.add
          .image(home.x, cy, 'lg-pillar')
          .setTint(tint)
          .setAlpha(0)
          .setDepth(56)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.08, (SH * 1.4) / 8),
      );
    void this.scene.tw(pillar, { alpha: 0.85, scaleX: 1.15 }, 700, 'Quad.easeOut');
    for (let i = 0; i < 12; i++) {
      const ray = keep(
        this.scene.add
          .image(home.x, cy, 'lg-ray')
          .setTint(tint)
          .setAlpha(0)
          .setOrigin(0.5, 1)
          .setDepth(56)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation((i * Math.PI) / 6)
          .setScale(0.9, 0.25),
      );
      void this.scene.tw(
        ray,
        { alpha: i % 2 ? 0.3 : 0.5, scaleY: (640 * home.scale + 220) / 256, rotation: ray.rotation + (i % 2 ? 0.5 : -0.5) },
        1200,
        'Quad.easeOut',
      );
    }
    return async () => {
      await Promise.all([
        this.scene.tw(top, { y: -70 }, 280),
        this.scene.tw(bot, { y: SH + 70 }, 280),
        ...parts.slice(2).map(r => this.scene.tw(r, { alpha: 0 }, 320)),
      ]);
      for (const r of parts) {
        this.scene.props.delete(r);
        r.destroy();
      }
    };
  }
  /** The familiar spirals into its champion's chest. */
  async merge(beast: LivingCard, champion: LivingCard) {
    const from = { x: beast.x, y: beast.y },
      tint = TINT[CARD[beast.card].allegiance],
      o = { t: 0 };
    lgCue('cast');
    beast.busy = true;
    beast.raise(true);
    this.scene.fx.rising(beast.foot, tint, 16);
    await this.scene.tw(beast, { frame: 0, pop: 1.2, size: 1.1 }, 260);
    const trail = this.scene.fx.echoes(beast, beast, tint, 40);
    await this.scene.tw(
      o,
      {
        t: 1,
        onUpdate: () => {
          if (!beast.active) return;
          const c = champion.chest,
            k = o.t,
            turn = k * Math.PI * 3.4,
            r = (1 - k) * 90;
          Object.assign(beast, {
            x: from.x + (c.x - from.x) * k + Math.cos(turn) * r,
            y: from.y + (c.y - from.y) * k + Math.sin(turn) * r * 0.55,
            size: 1.1 * (1 - 0.75 * k),
            alpha: 1 - k * k * 0.8,
          });
          if (Math.floor(k * 30) % 3 === 0) this.scene.fx.burst({ x: beast.x, y: beast.y }, tint, 3, 18);
        },
      },
      760,
      'Cubic.easeIn',
    );
    trail.remove();
    champion.hit(0.9, tint);
    this.scene.fx.burst(champion.chest, tint, 28, 90);
    this.scene.actors.delete(beast.iid);
    beast.destroy();
  }
  /** The familiar re-forms out of its champion and goes back to the held card. */
  async reform(u: SnapUnit, champion: LivingCard | undefined) {
    const a = await this.scene.actor(u);
    if (!a) return;
    this.scene.dress(a, u);
    if (!champion) {
      await this.emerge(a);
      return;
    }
    const o = { t: 0 },
      from = champion.chest,
      to = a.home,
      tint = TINT[CARD[a.card].allegiance];
    lgCue('summon');
    Object.assign(a, { busy: true, frame: 0, size: 0.2, x: from.x, y: from.y });
    a.raise(true);
    this.scene.fx.ring(from, tint, 130, 130);
    await this.scene.tw(
      o,
      {
        t: 1,
        onUpdate: () => {
          if (!a.active) return;
          const k = o.t;
          Object.assign(a, {
            x: from.x + (to.x - from.x) * k,
            y: from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 70,
            size: 0.2 + 0.9 * k,
            alpha: 0.3 + 0.7 * k,
          });
        },
      },
      640,
      'Sine.easeInOut',
    );
    a.alpha = 1;
    a.hit(0.7, tint);
    await this.scene.tw(a, { frame: 1, size: 1 }, 180);
    this.scene.motion.land(a, tint);
    a.raise(false);
    a.busy = false;
  }
}
