/** B47 showpieces. Data says which cards get a sequence of their own; the class stages them with the scene's own timing, so skip, fast, instant and reduced effects keep working. Pictures only: nothing here changes a result. */
import { TITLE_FONT } from '../../ui/fonts';
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import type { GameEvent, Side } from '../core/types';
import type { LivingCard } from './LivingCard';
import { SHOWPIECES } from './kits';
import { lgCue, lgDuck } from './audio';
import type { LegendsScene } from './LegendsScene';
import { DRAW_AT, SH, SW, coreHit, deckAt, feetAt } from './layout';

type Point = { x: number; y: number };
export class Cinema {
  private readonly seen = new Set<string>();
  private loading: Promise<void> = Promise.resolve();
  constructor(private readonly sc: LegendsScene) {}
  private get calm() {
    return this.sc.reduced;
  }
  /** card illustrations used inside a sequence are loaded when first needed */
  load(cards: string[]): Promise<void> {
    this.loading = this.loading
      .then(async () => {
        const want = cards.filter(c => !this.sc.textures.exists(`lg-card-${c}`));
        if (!want.length || this.sc.gone) return;
        await new Promise<void>(res => {
          for (const c of want) this.sc.load.image(`lg-card-${c}`, `${ASSET_BASE}art/legends/cards/${c}.webp`);
          this.sc.load.once(Phaser.Loader.Events.COMPLETE, () => res());
          this.sc.load.start();
        });
      })
      .catch(() => undefined);
    return this.loading;
  }
  /** A slanted band crosses the table carrying the illustrations and the name. Long the first time, brief afterwards. */
  async cutin(cards: string[], title: string, tint: number) {
    if (this.sc.skipping) return;
    await this.load(cards);
    if (this.sc.skipping || this.sc.gone) return;
    const first = !this.seen.has(title);
    this.seen.add(title);
    lgDuck(first ? 1400 : 700);
    this.sc.front(true);
    const parts: Phaser.GameObjects.GameObject[] = [],
      keep = <T extends Phaser.GameObjects.GameObject>(o: T) => {
        parts.push(o);
        this.sc.props.add(o);
        return o;
      };
    const band = keep(this.sc.add.graphics().setDepth(91));
    const quad = (y: number, h: number, colour: number, a: number) => {
      band
        .fillStyle(colour, a)
        .fillPoints(
          [
            new Phaser.Math.Vector2(0, y + 34),
            new Phaser.Math.Vector2(SW, y - 34),
            new Phaser.Math.Vector2(SW, y - 34 + h),
            new Phaser.Math.Vector2(0, y + 34 + h),
          ],
          true,
        );
    };
    quad(224, 232, 0x07040f, 0.97);
    quad(220, 5, tint, 1);
    quad(456, 5, tint, 1);
    band.setAlpha(0);
    const art = cards
      .filter(c => this.sc.textures.exists(`lg-card-${c}`))
      .map((c, i) =>
        keep(
          this.sc.add
            .image(i ? SW + 200 : -200, 340, `lg-card-${c}`)
            .setDepth(92)
            .setDisplaySize(250, 250)
            .setAngle(i ? 3 : -3),
        ),
      );
    const name = keep(
      this.sc.add
        .text(SW / 2, 342, title.toUpperCase(), {
          fontFamily: TITLE_FONT.legends,
          fontSize: cards.length > 1 ? '38px' : '48px',
          fontStyle: 'bold italic',
          color: '#ffffff',
          stroke: `#${tint.toString(16).padStart(6, '0')}`,
          strokeThickness: 8,
          align: 'center',
          wordWrap: { width: cards.length > 1 ? 520 : 760 },
          resolution: this.sc.res,
        })
        .setOrigin(0.5)
        .setDepth(93)
        .setAlpha(0),
    );
    const places = art.length > 1 ? [250, SW - 250] : [330];
    if (art.length === 1) name.setX(800);
    void this.sc.tw(band, { alpha: 1 }, 140);
    await Promise.all([...art.map((a, i) => this.sc.tw(a, { x: places[i] }, 260, 'Cubic.easeOut')), this.sc.tw(name, { alpha: 1 }, 260)]);
    await this.sc.wait(first ? 640 : 220);
    await Promise.all(parts.map(p => this.sc.tw(p, { alpha: 0 }, 180)));
    for (const p of parts) {
      this.sc.props.delete(p);
      p.destroy();
    }
    this.sc.front(false);
  }
  /** the moves of a showpiece, thrown from the caster at its targets */
  async perform(card: string, from: Point, targets: LivingCard[], side: Side, tint: number) {
    const show = SHOWPIECES[card];
    if (!show || this.sc.skipping) return;
    const spots: Point[] = targets.length ? targets.map(a => a.chest) : [{ x: SW / 2, y: feetAt((side === 0 ? 1 : 0) as Side, 2).y - 40 }];
    for (const move of show.moves) {
      if (this.sc.skipping) return;
      if (move === 'charge') {
        lgCue('charge');
        for (let i = 0; i < (this.calm ? 6 : 22); i++) {
          const a = i * 2.4,
            p = this.sc.add
              .image(from.x + Math.cos(a) * 150, from.y + Math.sin(a) * 110, 'lg-orb')
              .setTint(tint)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(86)
              .setScale(0.7);
          this.sc.fx.fade(p, { x: from.x, y: from.y, scale: 0.15, alpha: { from: 1, to: 0.4 } }, 420 + (i % 4) * 50);
        }
        this.sc.fx.ring(from, tint, 190, 190);
        await this.sc.wait(440);
      } else if (move === 'flare') {
        lgCue(show.cue);
        for (const at of spots) {
          const g = this.sc.add.graphics().setPosition(at.x, at.y).setDepth(89).setBlendMode(Phaser.BlendModes.ADD);
          g.fillStyle(0xffffff, 1).fillCircle(0, 0, 14);
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2,
              len = k % 2 ? 60 : 130;
            g.lineStyle(k % 2 ? 3 : 6, tint, 0.95).lineBetween(0, 0, Math.cos(a) * len, Math.sin(a) * len);
          }
          g.setScale(0.3);
          this.sc.fx.fade(g, { scale: 1.25, alpha: 0, angle: 35 }, 520);
        }
        this.sc.shake(0.012, 300);
        await this.sc.wait(280);
      } else if (move === 'pillars') {
        for (const [i, at] of spots.entries()) {
          lgCue(show.cue, 0.8);
          for (const [colour, w] of [
            [tint, 120],
            [0xffffff, 34],
          ] as const) {
            const g = this.sc.add
              .image(at.x, 0, 'lg-pillar')
              .setOrigin(0.5, 0)
              .setTint(colour)
              .setDepth(88)
              .setBlendMode(Phaser.BlendModes.ADD);
            g.setDisplaySize(w, at.y + 40);
            this.sc.fx.fade(g, { alpha: 0, scaleX: g.scaleX * 0.4 }, 460);
          }
          this.sc.fx.burst({ x: at.x, y: at.y + 40 }, tint, 12, 70);
          if (i < spots.length - 1) await this.sc.wait(110);
        }
        this.sc.shake(0.01, 260);
        await this.sc.wait(260);
      } else if (move === 'cut') {
        lgCue('cut');
        const wide = card === 'vex_horizon' || card === 'sora_horizon_link';
        for (const at of wide ? [{ x: SW / 2, y: spots[0].y }] : spots) {
          const half = wide ? SW : 110,
            tilt = wide ? 0 : 70,
            g = this.sc.add.graphics().setPosition(at.x, at.y).setDepth(89).setBlendMode(Phaser.BlendModes.ADD);
          g.lineStyle(18, tint, 0.45).lineBetween(-half, tilt, half, -tilt).lineStyle(6, 0xffffff, 1).lineBetween(-half, tilt, half, -tilt);
          g.setScale(0.05, 1);
          void this.sc.tw(g, { scaleX: 1 }, 150, 'Cubic.easeOut').then(() => this.sc.fx.fade(g, { alpha: 0, scaleY: 2.6 }, 380));
        }
        await this.sc.wait(230);
        this.sc.shake(0.012, 260);
        await this.sc.wait(240);
      } else if (move === 'converge') {
        lgCue('charge', 0.8);
        for (const at of spots)
          for (let i = 0; i < (this.calm ? 4 : 9); i++) {
            const a = (i / 9) * Math.PI * 2,
              p = this.sc.add
                .image(at.x + Math.cos(a) * 170, at.y + Math.sin(a) * 130, 'lg-orb')
                .setTint(tint)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(87)
                .setScale(1.3);
            this.sc.fx.fade(p, { x: at.x, y: at.y, scale: 0.3, alpha: { from: 1, to: 0.5 } }, 460);
          }
        await this.sc.wait(450);
        for (const at of spots) {
          this.sc.fx.ring(at, tint, 170, 170);
          this.sc.fx.burst(at, tint, 16, 80);
        }
        lgCue(show.cue);
        await this.sc.wait(200);
      } else if (move === 'gravity') {
        lgCue('charge', 0.8);
        for (const at of spots) {
          const well = this.sc.add
            .ellipse(at.x, at.y + 30, 300, 120)
            .setStrokeStyle(5, tint, 0.9)
            .setDepth(86)
            .setBlendMode(Phaser.BlendModes.ADD);
          this.sc.fx.fade(well, { scaleX: 0.12, scaleY: 0.12, alpha: { from: 1, to: 0.2 } }, 520);
          for (let i = 0; i < (this.calm ? 5 : 14); i++) {
            const a = (i / 14) * Math.PI * 2,
              r = 120 + (i % 3) * 30,
              p = this.sc.add
                .image(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.45, 'lg-orb')
                .setTint(i % 2 ? 0xfff2c8 : tint)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(87)
                .setScale(0.8);
            const o = { t: 0 };
            this.sc.props.add(p);
            void this.sc
              .tw(
                o,
                {
                  t: 1,
                  onUpdate: () => {
                    const k = o.t,
                      aa = a + k * 2.6,
                      rr = r * (1 - k);
                    p.setPosition(at.x + Math.cos(aa) * rr, at.y + Math.sin(aa) * rr * 0.45).setScale(0.8 - 0.55 * k);
                  },
                },
                460 + (i % 4) * 25,
                'Cubic.easeIn',
              )
              .then(() => {
                this.sc.props.delete(p);
                p.destroy();
              });
          }
        }
        await this.sc.wait(480);
        lgCue(show.cue);
        for (const at of spots) {
          this.sc.fx.bloom(at, tint, 260, 420, 0.45);
          this.sc.fx.ring(at, 0xfff2c8, 90, 90);
          const crush = this.sc.add
            .ellipse(at.x, at.y + 50, 40, 16)
            .setStrokeStyle(6, tint, 1)
            .setDepth(60)
            .setBlendMode(Phaser.BlendModes.ADD);
          this.sc.fx.fade(crush, { scaleX: 6, scaleY: 6, alpha: 0 }, 520);
          this.sc.fx.burst({ x: at.x, y: at.y + 30 }, tint, 14, 90);
        }
        this.sc.shake(0.009, 260);
        await this.sc.wait(260);
      } else {
        lgCue('slam');
        for (const [i, at] of spots.entries()) {
          for (let k = 0; k < (this.calm ? 3 : 9); k++) {
            const x = at.x + ((k * 41) % 100) - 50,
              g = this.sc.add
                .triangle(x, at.y + 62, 0, 60, 9, 0, 18, 60, k % 2 ? 0xffffff : tint, 0.9)
                .setDepth(86)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setScale(1, 0.1);
            this.sc.fx.fade(g, { y: at.y - 30 - (k % 3) * 26, scaleY: 1.7, alpha: 0 }, 420 + k * 22);
          }
          if (i < spots.length - 1) await this.sc.wait(80);
        }
        this.sc.shake(0.013, 340);
        await this.sc.wait(320);
      }
    }
  }
  /** flat shards thrown out when something breaks */
  shards(at: Point, tint: number, n = 12) {
    if (this.sc.skipping) return;
    lgCue('crack', 0.9);
    for (let i = 0; i < (this.calm ? 5 : n); i++) {
      const a = (i / n) * Math.PI * 2 + 0.3,
        s = this.sc.add
          .triangle(at.x, at.y, 0, 14, 6, 0, 12, 18, tint, 0.95)
          .setDepth(89)
          .setAngle(i * 47);
      this.sc.fx.fade(
        s,
        { x: at.x + Math.cos(a) * (70 + (i % 3) * 26), y: at.y + Math.sin(a) * (54 + (i % 4) * 18) + 20, angle: i * 47 + 220, alpha: 0 },
        520,
      );
    }
  }
  /** A card leaves its deck, is held up, and goes to its hand; a burned one is held up and lost. The page draws the card itself, the scene the light around it. */
  async draw(e: Extract<GameEvent, { type: 'draw' | 'burn' }>, cause: { card: string; unit: number | null } | null) {
    if (this.sc.skipping) return;
    const from = deckAt(e.side),
      show = DRAW_AT[e.side],
      burned = e.type === 'burn',
      tone = e.side === 0 ? 0xffd98a : 0xb9a6ff,
      source = cause?.unit ? this.sc.actors.get(cause.unit) : null,
      ms = burned ? 900 : cause ? 820 : 520;
    if (source) {
      source.hit(0.5, tone);
      await this.sc.fx.bolt(source.chest, from, tone, 240);
      if (this.sc.skipping) return;
    }
    lgCue('draw');
    this.sc.fx.ring(from, tone, 130, 160);
    this.sc.ctl.fly({
      side: e.side,
      card: e.inst?.card ?? null,
      iid: e.inst?.iid ?? null,
      burned,
      cause: cause?.card ?? null,
      ms: ms * this.sc.pace,
    });
    if (!this.calm) this.sc.fx.streak(from, show, tone, 90, ms * 0.6);
    await this.sc.wait(ms * 0.4);
    this.sc.fx.rising({ x: show.x, y: show.y + 60 }, tone, cause ? 18 : 8);
    if (burned) {
      await this.sc.wait(ms * 0.2);
      if (this.sc.skipping) return;
      lgCue('burn');
      this.sc.fx.rising({ x: show.x, y: show.y + 40 }, 0xff6a2a, 24);
      this.sc.fx.number(show, 'BURNED', '#ff9a5a', 32);
      await this.sc.wait(ms * 0.4);
    } else await this.sc.wait(ms * 0.6);
  }
  /** a card's own picture travels or unfurls (relic to wearer, field onto the table) */
  async picture(card: string, from: Point, to: Point, size: [number, number], ms: number) {
    await this.load([card]);
    if (this.sc.skipping || !this.sc.textures.exists(`lg-card-${card}`)) return;
    const im = this.sc.add.image(from.x, from.y, `lg-card-${card}`).setDepth(89).setDisplaySize(size[0], size[0]).setAlpha(0.95);
    this.sc.props.add(im);
    await this.sc.tw(im, { x: to.x, y: to.y, displayWidth: size[1], displayHeight: size[1] }, ms, 'Cubic.easeInOut');
    await this.sc.tw(im, { alpha: 0 }, 200);
    this.sc.props.delete(im);
    im.destroy();
  }
  /** the end of the duel: the losing Core breaks, the victor's champion celebrates */
  async ending(winner: Side | null, actors: Iterable<LivingCard>) {
    if (this.sc.skipping) return;
    lgDuck(2200);
    for (const side of (winner === null ? [0, 1] : [winner === 0 ? 1 : 0]) as Side[]) {
      const at = coreHit(side);
      this.shards(at, side === 0 ? 0xffb84a : 0x8f7bff, 22);
      this.sc.fx.ring(at, 0xffffff, 220, 220);
      this.sc.fx.burst(at, 0xff5a3a, 26, 130);
    }
    this.sc.shake(0.014, 520);
    await this.sc.wait(420);
    if (winner !== null)
      for (const a of actors)
        if (a.side === winner && !a.dead) {
          this.sc.fx.rising(a.foot, 0xffe08a, 18);
          this.sc.motion.cheer(a);
        }
    this.sc.ctl.finale = true;
    this.sc.ctl.touch();
    if (this.sc.textures.exists('lg-orb'))
      for (let i = 0; i < (this.calm ? 6 : 30) && winner === 0; i++) {
        const p = this.sc.add
          .image((i * 197) % SW, SH + 10, 'lg-orb')
          .setTint(i % 2 ? 0xffd76a : 0x8fd8ff)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(94)
          .setScale(0.6);
        this.sc.fx.fade(p, { y: 80 + ((i * 53) % 300), alpha: 0 }, 1100 + (i % 5) * 150);
      }
    await this.sc.wait(1700);
  }
}
