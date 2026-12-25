/** The companion beside each hero (the approved B37 side-view sheets, recoloured per form): it hovers or trots behind its owner, darts out for an assist, merges into the hero for Overdrive and re-forms afterwards. Never a target and never a turn actor; it only shows what the engine decided. */
import { ASSET_BASE } from '../../app/assetBase';
import type { BattleScene } from './BattleScene';
import { MOMENT } from './sound';
import type { Pt } from './moves';
import type { HeroView } from './views';
import { famPalette } from '../../content/familiars';
import { grayKey } from '../../game/render/vexTint';
import type { BondStage } from '../../bonds/model';

export interface FamSheet {
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  px: number;
  py: number;
}
export const FAM_FRAMES = { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], windup: 8, strike: 9, recover: 10, hurt: 11 } as const;
/** the chosen growth stage is part of the key (P02), so a Stage I texture cached by an earlier battle is never shown as Stage II */
export const famKey = (art: string, form: number, stage: BondStage = 1) =>
  stage > 1 ? `tx-fam-${art}-s${stage}-f${form}` : `tx-fam-${art}-f${form}`;
export const famFxKey = (art: string, form: number, kind: 'shot' | 'burst' | 'sigil') => `tx-famfx-${art}-f${form}-${kind}`;
export const famFuseKey = (art: string, kind: 'wrap' | 'crest' | 'flare') => `tx-famfuse-${art}-${kind}`;
export const famUrl = (art: string, form: number) => `${ASSET_BASE}art/fam/${art}_f${form}.webp`;
/** drawn width of a 256 px frame, and how high above the floor each beast rides */
const SIZE: Record<string, number> = { dragon: 128, fox: 124, phoenix: 156, guardian: 128, orvath: 150 };
const HOVER: Record<string, number> = { dragon: 104, fox: 18, phoenix: 128, guardian: 86, orvath: 100 };

export class FamiliarView {
  readonly spr: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private t: number;
  private hurtLeft = 0;
  /** follow: beside its owner · busy: on an assist or a merge flight · merged: gone into the hero */
  mode: 'follow' | 'busy' | 'merged' = 'follow';
  private form = -1;
  constructor(
    private readonly sc: BattleScene,
    private readonly owner: HeroView,
    readonly art: string,
    private readonly sheet: FamSheet,
    /** P02: the viewer's chosen growth look (cosmetic only) */ readonly stage: BondStage = 1,
  ) {
    this.t = (owner.bx % 89) / 7;
    const h = this.home();
    this.shadow = sc.add.ellipse(h.x, owner.by + 8, 50, 11, 0x000000, 0.24).setDepth(2.5);
    this.spr = sc.add
      .sprite(h.x, h.y, famKey(art, owner.form, stage), 0)
      .setOrigin(sheet.px / sheet.fw, sheet.py / sheet.fh)
      .setScale(SIZE[art] / sheet.fw);
    this.skin();
  }
  private fuseTex(kind: 'wrap' | 'crest' | 'flare') {
    return grayKey(this.sc, famFuseKey(this.art, kind));
  }
  private fuseTint(kind: 'wrap' | 'crest' | 'flare') {
    const hero = ({ dragon: 'kai', fox: 'ren', phoenix: 'sora', guardian: 'vex', orvath: 'astra' } as const)[this.art as 'dragon'],
      p = famPalette(hero, this.owner.form);
    return kind === 'crest' ? p.accent : p.edge;
  }
  private skin() {
    if (this.form === this.owner.form) return;
    this.form = this.owner.form;
    this.spr.setTexture(famKey(this.art, this.form, this.stage), 0);
  }
  home(): Pt {
    return { x: this.owner.spr.x - 84, y: this.owner.by - HOVER[this.art] };
  }
  update(dt: number, still: boolean) {
    this.skin();
    const gone = this.owner.ko || this.mode === 'merged';
    this.spr.setVisible(!gone);
    this.shadow.setVisible(!gone);
    if (gone || still) return;
    this.t += dt / 1000;
    this.hurtLeft -= dt;
    this.shadow.setPosition(this.spr.x, this.owner.by + 8);
    if (this.mode !== 'follow') {
      this.spr.setDepth(39);
      return;
    }
    const h = this.home(),
      bob = Math.sin(this.t * 2.6) * (this.art === 'fox' ? 1 : 6),
      k = Math.min(1, dt * 0.007),
      dx = h.x - this.spr.x,
      moving = Math.abs(dx) > 14;
    this.spr.x += dx * k;
    this.spr.y += (h.y + bob - this.spr.y) * k;
    this.spr.setDepth(9.4 + this.owner.by / 1000).setAlpha(1);
    this.spr.setFrame(
      this.hurtLeft > 0
        ? FAM_FRAMES.hurt
        : moving
          ? FAM_FRAMES.move[Math.floor(this.t * 11) % 4]
          : FAM_FRAMES.idle[Math.floor(this.t * 6) % 4],
    );
  }
  flinch() {
    if (this.mode === 'follow') this.hurtLeft = 360;
  }
  /** winds up and darts to the target; resolves on contact */
  async dart(to: Pt) {
    if (this.mode === 'merged' || this.owner.ko) return;
    this.mode = 'busy';
    this.skin();
    this.sc.say(MOMENT.assist);
    this.spr.setFrame(FAM_FRAMES.windup);
    void this.sc.fx.pulse('tf/fx_perfect', this.spr.x + 24, this.spr.y, { w0: 20, w1: 80, ms: 180 });
    await this.sc.wait(110);
    const dest = { x: to.x - 100, y: to.y - 6 };
    this.spr.setFrame(FAM_FRAMES.move[1]);
    await this.sc.tw(this.spr, { x: dest.x, y: dest.y }, 190, 'Cubic.easeIn');
    this.spr.setFrame(FAM_FRAMES.strike);
    this.sc.fx.blip(famFxKey(this.art, this.form, 'shot'), to.x - 20, to.y, { w: 170, ox: 0.8 }, 240);
  }
  /** one contact of the assist */
  impact(to: Pt, n: number) {
    this.sc.say(MOMENT.assistHit, 0.7);
    void this.sc.fx.pulse(famFxKey(this.art, this.form, 'burst'), to.x + ((n * 37) % 40) - 20, to.y + ((n * 23) % 36) - 18, {
      w0: 50,
      w1: 130,
      ms: 260,
    });
  }
  async back() {
    if (this.mode !== 'busy') return;
    this.spr.setFrame(FAM_FRAMES.recover);
    await this.sc.wait(90);
    const h = this.home();
    this.spr.setFrame(FAM_FRAMES.move[0]);
    await this.sc.tw(this.spr, { x: h.x, y: h.y }, 220, 'Sine.easeInOut');
    if (this.mode === 'busy') this.mode = 'follow';
  }
  /** spirals into the owner's chest and is gone */
  async merge(ms: number) {
    this.mode = 'busy';
    this.skin();
    this.sc.say(MOMENT.merge);
    const from = { x: this.spr.x, y: this.spr.y },
      s0 = this.spr.scaleX;
    this.spr.setFrame(FAM_FRAMES.move[2]);
    await this.sc.fx.each({ t: 0 }, { t: 1 }, ms, 'Cubic.easeIn', t => {
      const c = this.owner.chest,
        a = t * Math.PI * 3.4,
        r = (1 - t) * 120;
      this.spr
        .setPosition(from.x + (c.x - from.x) * t + Math.cos(a) * r, from.y + (c.y - from.y) * t + Math.sin(a) * r * 0.55)
        .setScale(s0 * (1 - 0.75 * t))
        .setAlpha(1 - t * t * 0.8);
      if (Math.floor(t * 40) % 3 === 0)
        this.sc.fx.blip(famFxKey(this.art, this.form, 'burst'), this.spr.x, this.spr.y, { w: 40, a: 0.7 }, 180);
    });
    this.mode = 'merged';
    this.spr.setScale(s0).setAlpha(1);
    const c = this.owner.chest;
    void this.sc.fx.pulse(this.fuseTex('wrap'), c.x, c.y, { w0: 260, w1: 60, ms: 420, a: 0.9, tint: this.fuseTint('wrap'), depth: 10 });
    void this.sc.fx.pulse(this.fuseTex('crest'), c.x, c.y - 6, {
      w0: 150,
      w1: 330,
      ms: 800,
      a: 0.8,
      tint: this.fuseTint('crest'),
      depth: 5,
    });
    void this.sc.fx.pulse(this.fuseTex('flare'), c.x, this.owner.by + 6, {
      w0: 130,
      w1: 230,
      ms: 650,
      a: 0.85,
      oy: 0.96,
      tint: this.fuseTint('flare'),
      depth: 10,
    });
  }
  /** re-forms out of the owner and returns to its place */
  async reform() {
    if (this.owner.ko) {
      this.mode = 'follow';
      return;
    }
    this.mode = 'busy';
    this.skin();
    this.sc.say(MOMENT.reform);
    const c = this.owner.chest,
      h = this.home(),
      s = SIZE[this.art] / this.sheet.fw;
    void this.sc.fx.pulse(this.fuseTex('flare'), c.x, this.owner.by + 6, {
      w0: 110,
      w1: 190,
      ms: 560,
      a: 0.8,
      oy: 0.96,
      tint: this.fuseTint('flare'),
      depth: 10,
    });
    this.spr
      .setPosition(c.x, c.y)
      .setScale(s * 0.2)
      .setAlpha(0)
      .setFrame(FAM_FRAMES.idle[0])
      .setVisible(true);
    this.sc.fx.blip(famFxKey(this.art, this.form, 'sigil'), c.x, this.owner.by + 4, { w: 190, a: 0.9, depth: 5 }, 700);
    await this.sc.tw(this.spr, { x: h.x, y: h.y, scaleX: s, scaleY: s, alpha: 1 }, 620, 'Back.easeOut');
    this.mode = 'follow';
  }
  destroy() {
    this.spr.destroy();
    this.shadow.destroy();
  }
}
