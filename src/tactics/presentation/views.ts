/** Phaser views for Tactics actors. They only draw: every number they show was decided by the engine. Kai uses the real east-facing Rush sheets at native scale; foes use the Rush enemy / boss sheets mirrored to face the party. */
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { CONTOUR, ContourController, formKey } from '../../game/render/contourFilter';
import { FOE_ART, type FoeArt } from './foeArt';
import { CLIPS_USED, HERO_ART } from './heroArt';
import { portraitPath } from '../../characters/resolve';

export { CLIPS_USED, HERO_ART };
export const SW = 1280,
  SH = 720;
/** Internal render scale: the battle draws at SW*RES x SH*RES so a large window shows it 1:1 instead of upscaled and blurred. Logic and layout stay in SW x SH units; the camera carries the scale. */
export let RES = 1;
/** What the camera shows, in the same units: the SW x SH stage stays in the middle and the view grows past it to fill the window, between 4:3 and 22:9. */
export let VW = SW,
  VH = SH;
/** Sizes the view for a window; true when its shape changed. */
export function sizeView(w: number, h: number, dpr = 1): boolean {
  const ratio = Math.min(22 / 9, Math.max(4 / 3, w / h || SW / SH)),
    wide = Math.round(Math.max(SW, SH * ratio)),
    tall = Math.round(Math.max(SH, SW / ratio)),
    res = Math.min(2, Math.max(1, Math.round(((h * dpr) / tall) * 4) / 4)),
    changed = wide !== VW || tall !== VH || res !== RES;
  VW = wide;
  VH = tall;
  RES = res;
  return changed;
}
/** the left and right edges of the view in stage units */
export const viewLeft = () => (SW - VW) / 2;
export const viewRight = () => (SW + VW) / 2;
/** Objects with a scroll factor other than 1 sit this far off under the base zoom (the camera pivots on its own centre). */
export const PX = (x: number, sf = 0) => x + ((1 - sf) * (VW * RES - SW)) / 2;
export const PY = (y: number, sf = 0) => y + ((1 - sf) * (VH * RES - SH)) / 2;
export interface ClipInfo {
  frames: number;
  fps: number;
  loop: boolean;
  fw: number;
  fh: number;
  ox: number;
  oy: number;
  events: Record<string, number>;
}
export type ClipSet = Record<string, ClipInfo>;
export const heroSheetKey = (hero: string, form: number, clip: string) => `tx-h-${hero}${form}-${clip}`;
export const heroUrl = (hero: string, form: number, p: string) => `${ASSET_BASE}art/${HERO_ART[hero][form]}/east/${p}`;
export const portraitUrl = (hero: string, form: number) => `${ASSET_BASE}${portraitPath(hero, form, 'tactics')}`;

const ALIAS: [string, string[]][] = [
  ['BasicPunch', ['Strike']],
  ['Jab', ['Strike']],
  ['Hook', ['Strike']],
  ['Kick', ['Strike']],
  ['Lunge', ['RunStrike', 'Strike']],
  ['Beam', ['CastE']],
  ['Sphere', ['CastR', 'CastQ']],
  ['Uppercut', ['CastQ']],
  ['Slam', ['CastR']],
  ['Pound', ['CastR']],
  ['VCharge', ['CastQ']],
  ['VRelease', ['CastR']],
  ['Guard', ['TxGuard']],
  ['Riposte', ['Strike']],
  ['NovaCharge', ['CastR']],
  ['Dive', ['Fly', 'Dash']],
  ['Blink', ['Dash']],
  ['Cyclone', ['CastE']],
  ['Rampage', ['Strike']],
  ['Strike1', ['Strike']],
  ['Strike2', ['Strike']],
  ['Strike3', ['Strike']],
  ['Strike4', ['Strike']],
];
export function parseClips(raw: unknown): ClipSet {
  const m = raw as {
    frame_width: number;
    frame_height: number;
    origin_px: [number, number];
    animations: Record<
      string,
      {
        sheet: string;
        frames: number;
        fps: number;
        loop: boolean;
        events?: Record<string, number>;
        frame_width?: number;
        frame_height?: number;
        origin_px?: [number, number];
      }
    >;
  };
  const out: ClipSet = {};
  for (const [k, a] of Object.entries(m.animations)) {
    const fw = a.frame_width ?? m.frame_width,
      fh = a.frame_height ?? m.frame_height,
      o = a.origin_px ?? m.origin_px;
    out[k] = { frames: a.frames, fps: a.fps, loop: a.loop, fw, fh, ox: o[0] / fw, oy: o[1] / fh, events: a.events ?? {} };
    (out[k] as ClipInfo & { sheet?: string }).sheet = a.sheet;
  }
  /* heroes authored after the Kai rigs name their clips for Rush: the shared acts ask for the Kai names and take these */
  for (const [want, from] of ALIAS)
    if (!out[want]) {
      const src = from.map(n => out[n]).find(Boolean);
      if (src) out[want] = src;
    }
  return out;
}
export const clipSheet = (c: ClipInfo): string => (c as ClipInfo & { sheet: string }).sheet;

export interface PlayOpts {
  fps?: number;
  stopAt?: number;
  events?: Record<number, () => void>;
  loop?: boolean;
}
export class HeroView {
  readonly spr: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Ellipse;
  readonly shield: Phaser.GameObjects.Image | null;
  form = 0;
  ko = false;
  /** ground line while leaving the floor (the shadow stays on it) */ airY: number | null = null;
  /** a heavy technique's follow-through not yet played */ owesRecovery = false;
  /** the form's living contour: eased strength, flow clock, a decaying surge used by the reveal, and a spotlight that lifts the hero over the stage dim */
  private edge: ContourController | null = null;
  private edgePower = 0;
  private edgeTime = 0;
  boost = 0;
  spotlight = false;
  surging = false;
  /** a form whose contour is already catching before the body changes */ igniting: number | null = null;
  /** presentation-only props that live while a status does (copies, stance plates), keyed by status id */ readonly props = new Map<
    string,
    Phaser.GameObjects.GameObject[]
  >();
  constructor(
    private readonly scene: Phaser.Scene,
    readonly id: string,
    readonly hero: string,
    readonly clips: ClipSet[],
    public bx: number,
    public by: number,
    shieldKey: string,
    readonly speed: () => number,
    form = 0,
  ) {
    this.form = form;
    this.shadow = scene.add.ellipse(bx, by + 4, 120, 26, 0x000000, 0.38).setDepth(2);
    this.spr = scene.add.sprite(bx, by, heroSheetKey(hero, form, 'Idle'), 0).setDepth(10 + by / 1000);
    this.shield = scene.textures.exists(shieldKey)
      ? scene.add
          .image(bx + 46, by - 80, shieldKey)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0)
          .setScale(0.46)
          .setDepth(12)
      : null;
    this.clips.forEach((_, f) => this.build(f));
    this.idle();
    if ((scene.game.renderer as { type?: number }).type === Phaser.WEBGL) {
      this.spr.enableFilters();
      const f = this.spr.filters!.internal as unknown as { camera: unknown; add: (c: unknown) => void };
      this.edge = new ContourController(f.camera);
      f.add(this.edge);
      (this.edge as unknown as { active: boolean }).active = false;
    }
  }
  /** Rush's contour shader traces the live silhouette in the form's colours; it breathes at rest and flares while `boost` is up. */
  updateEdge(dt: number, reduced: boolean) {
    const c = this.edge;
    if (!c) return;
    const key =
        (this.igniting !== null ? formKey(this.hero, this.igniting) : formKey(this.hero, this.form)) ?? (this.surging ? 'surge' : null),
      on = !!key && !this.ko;
    this.boost = Math.max(0, this.boost - dt / 900);
    const breathe = 0.94 + 0.12 * Math.sin(this.edgeTime * 2.3),
      target = on ? (key === 'surge' ? 0.7 : 1) * breathe * (reduced ? 0.65 : 1) + this.boost * 0.45 : 0;
    this.edgePower += (target - this.edgePower) * Math.min(1, dt * (on ? 0.012 : 0.02));
    this.edgeTime += (dt / 1000) * (1 + this.boost * 1.8);
    if (key) c.pal = CONTOUR[key];
    c.time = this.edgeTime;
    c.power = this.edgePower;
    c.jagAdd = reduced ? 0 : this.boost * 0.5;
    c.sparkAdd = reduced ? 0 : 0.15 + this.boost * 0.6;
    (c as unknown as { active: boolean }).active = this.edgePower > 0.03;
  }
  private build(form: number) {
    for (const [name, c] of Object.entries(this.clips[form])) {
      const key = `${heroSheetKey(this.hero, form, name)}`,
        ak = `${key}-a`;
      if (!this.scene.textures.exists(key) || this.scene.anims.exists(ak)) continue;
      this.scene.anims.create({
        key: ak,
        frames: this.scene.anims.generateFrameNumbers(key, { start: 0, end: c.frames - 1 }),
        frameRate: c.fps,
        repeat: c.loop ? -1 : 0,
      });
    }
  }
  has(clip: string) {
    return this.scene.textures.exists(heroSheetKey(this.hero, this.form, clip));
  }
  /** the frame a blow lands on: the sheet's own impact / release marker, else just before the middle */
  contact(clip: string): number {
    const c = this.info(clip);
    return c.events.impact ?? c.events.release ?? c.events.contact ?? c.events.fire ?? Math.max(1, Math.floor(c.frames * 0.45));
  }
  /** the key and frame of what is on screen now (summoned copies mirror it) */
  frameNow() {
    return { key: this.spr.texture.key, frame: this.spr.frame.name, ox: this.spr.originX, oy: this.spr.originY };
  }
  info(clip: string): ClipInfo {
    return this.clips[this.form][clip] ?? this.clips[this.form].Idle;
  }
  place(x: number, y: number) {
    this.spr.setPosition(x, y).setDepth(10 + y / 1000);
    this.shadow.setPosition(x, y + 4);
    this.shield?.setPosition(x + 46, y - 80);
  }
  get x() {
    return this.spr.x;
  }
  get y() {
    return this.spr.y;
  }
  get chest() {
    return { x: this.spr.x + 10, y: this.spr.y - 78 };
  }
  /** Plays one real clip; resolves when it finishes (or at `stopAt`). Frame callbacks fire once each. */
  play(clip: string, o: PlayOpts = {}): Promise<void> {
    return new Promise(res => {
      const name = this.has(clip) && this.clips[this.form][clip] ? clip : 'Idle',
        ci = this.clips[this.form][name],
        key = heroSheetKey(this.hero, this.form, name),
        ak = `${key}-a`;
      if (!this.scene.textures.exists(key)) {
        res();
        return;
      }
      const fired = new Set<number>();
      let done = false;
      if (name === 'TxRecover') this.owesRecovery = false;
      // a stop frame past the clip's end (a fallback clip shorter than the asked one) stops on its last frame instead of never
      const stopAt = o.stopAt === undefined ? undefined : Math.min(o.stopAt, Math.max(0, ci.frames - 1));
      const finish = () => {
        if (done) return;
        done = true;
        this.spr.off('animationupdate', upd);
        this.spr.off('animationcomplete', fin);
        this.spr.off('animationrepeat', fin);
        res();
      };
      const upd = (_a: unknown, f: { index: number }) => {
        const i = f.index - 1;
        const cb = o.events?.[i];
        if (cb && !fired.has(i)) {
          fired.add(i);
          cb();
        }
        if (stopAt !== undefined && i >= stopAt) finish();
      };
      const fin = () => finish();
      this.spr.off('animationupdate').off('animationcomplete').off('animationrepeat');
      this.spr.setTexture(key, 0).setOrigin(ci.ox, ci.oy);
      if (o.loop || ci.loop) {
        this.spr.play({ key: ak, frameRate: o.fps ?? ci.fps, repeat: -1 }, true);
        this.spr.on('animationupdate', upd);
        if (o.loop) res();
        else this.spr.once('animationrepeat', fin);
        return;
      }
      this.spr.on('animationupdate', upd);
      this.spr.once('animationcomplete', fin);
      // clips keep step with the tweens around them at every battle pace
      this.spr.play({ key: ak, frameRate: ((o.fps ?? ci.fps) * 1.44) / this.speed() }, true);
    });
  }
  idle() {
    if (this.ko) return;
    this.spr.off('animationupdate').off('animationcomplete');
    void this.play(this.has('TxIdle') ? 'TxIdle' : 'Idle', { loop: true });
  }
  setForm(f: number) {
    this.form = f;
    this.idle();
  }
  setShield(on: boolean) {
    if (this.shield) this.scene.tweens.add({ targets: this.shield, alpha: on ? 0.38 : 0, duration: 180 });
  }
  destroy() {
    this.spr.destroy();
    this.shadow.destroy();
    this.shield?.destroy();
    for (const l of this.props.values()) l.forEach(o => o.destroy());
    this.props.clear();
  }
}

export const enemyKey = (art: string) => `tx-foe-${art}`;
export const foeSheet = (art: string) => `art/tactics/foe/${art}.webp`;
export type FoeState = 'idle' | 'walk' | 'windup' | 'strike' | 'hurt' | 'death';
/** A foe is still until something happens: it breathes (or hovers) at rest, and shows its own wind-up, strike, hurt and death frames. The walk cycle plays only while it travels. */
export class EnemyView {
  readonly spr: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Ellipse;
  shownHp: number;
  shownBrk = 1;
  baseScale: number;
  ko = false;
  state: FoeState = 'idle';
  readonly cfg: FoeArt;
  /** a broken foe slumps in its hurt frame until it recovers */ exposed = false;
  private hurtLeft = 0;
  private breath: number;
  private readonly ox: number;
  /** drawn faint (an illusion, or a foe that has phased out) */ ghostly = 1;
  /** 0 = standing, 1 = dug in up to its back; the part below the floor is cut away */ depth = 0;
  private digTo = 0;
  private digMs = 1;
  /** contact response: a spring knock-back carried by the origin (so travel and tilt tweens stay free), and an additive glow that keeps the body's detail. `tint` is the foe's own standing tint, restored after a glow. */
  private jx = 0;
  private jv = 0;
  private glow = 0;
  private glowC = 0xffffff;
  private glowing = false;
  tint: number | null = null;
  constructor(
    scene: Phaser.Scene,
    readonly id: string,
    readonly art: string,
    readonly boss: boolean,
    public bx: number,
    public by: number,
    hp: number,
    readonly speed: () => number,
    scale = 1,
  ) {
    const base = FOE_ART[art];
    this.cfg = { ...base, w: Math.min(260, Math.round(base.w * 1.2 * scale)), hpTop: Math.round(base.hpTop * scale) };
    this.shownHp = hp;
    this.baseScale = base.scale * scale;
    this.breath = (bx % 97) / 15;
    this.ox = 1 - base.ox; // the art faces right: mirrored, the pivot mirrors with it
    this.shadow = scene.add.ellipse(bx, by + 4, this.cfg.w * 1.5, 28, 0x000000, base.hover ? 0.28 : 0.4).setDepth(2);
    this.spr = scene.add
      .sprite(bx, by, enemyKey(art), base.frames.idle)
      .setOrigin(this.ox, base.oy)
      .setScale(this.baseScale)
      .setFlipX(true)
      .setDepth(10 + by / 1000);
    const ak = `${enemyKey(art)}-walk`;
    if (!scene.anims.exists(ak))
      scene.anims.create({ key: ak, frames: base.frames.walk.map(frame => ({ key: enemyKey(art), frame })), frameRate: 9, repeat: -1 });
  }
  get x() {
    return this.spr.x;
  }
  get y() {
    return this.spr.y;
  }
  get center() {
    return { x: this.spr.x, y: this.spr.y - this.cfg.hpTop * 0.5 };
  }
  place(x: number, y: number) {
    this.spr.setPosition(x, y).setDepth(10 + y / 1000);
    this.shadow.setPosition(x, y + 4);
  }
  private show(frame: number, state: FoeState) {
    this.spr.anims.stop();
    this.spr.setFrame(frame);
    this.state = state;
    if (state !== 'idle') this.spr.setScale(this.baseScale).setOrigin(this.ox, this.cfg.oy);
  }
  rest() {
    if (this.ko) return;
    this.hurtLeft = 0;
    this.show(this.exposed ? this.cfg.frames.hurt : this.cfg.frames.idle, 'idle');
  }
  walk() {
    if (this.ko) return;
    this.show(this.cfg.frames.idle, 'walk');
    this.spr.play(`${enemyKey(this.art)}-walk`, true);
  }
  /** `variant` picks the pose of a boss's second or third attack where its sheet has one */
  windup(variant = 1) {
    const f = this.cfg.frames;
    this.show((variant === 3 ? f.windup3 : variant === 2 ? f.windup2 : f.windup) ?? f.windup, 'windup');
  }
  strike(variant = 1) {
    const f = this.cfg.frames;
    this.show((variant === 3 ? f.strike3 : variant === 2 ? f.strike2 : f.strike) ?? f.strike, 'strike');
  }
  recover() {
    this.show(this.cfg.frames.recover ?? this.cfg.frames.idle, 'strike');
  }
  roar() {
    this.show(this.cfg.frames.roar ?? this.cfg.frames.windup, 'windup');
  }
  /** a flinch; an attack pose is only broken by `force` (a perfect parry) */
  hurt(ms = 300, force = false) {
    if (this.ko || (!force && (this.state === 'windup' || this.state === 'strike'))) return;
    this.show(this.cfg.frames.hurt, 'hurt');
    this.hurtLeft = ms;
  }
  sink(down: boolean, ms: number) {
    this.digTo = down ? 1 : 0;
    this.digMs = Math.max(1, ms);
  }
  private dig(dt: number) {
    if (this.depth === this.digTo) return;
    const step = dt / this.digMs;
    this.depth = this.digTo > this.depth ? Math.min(1, this.depth + step) : Math.max(0, this.depth - step);
    if (this.depth > 0) this.spr.setCrop(0, 0, this.cfg.fw, this.cfg.fh * (this.cfg.oy - 0.7 * this.depth * this.cfg.oy));
    else this.spr.setCrop();
  }
  deathFrame(i: number) {
    const d = this.cfg.frames.death;
    this.show(d[Math.min(i, d.length - 1)], 'death');
  }
  /** A blow lands: `k` 0..1.6 is its weight (0 = absorbed), `dir` +1 pushes away from the party. Heavy bodies give less; an attack pose holds its frame but still rocks. */
  react(k: number, dir = 1, glow = 0xffffff) {
    if (this.ko && k <= 0) return;
    const give = this.boss ? 0.45 : this.cfg.w > 120 ? 0.7 : 1;
    this.jv += dir * 1100 * k * give;
    this.glow = Math.min(1, Math.max(this.glow, 0.45 + 0.4 * Math.min(1, k)));
    this.glowC = glow;
    if (k > 0.2) this.hurt(150 + 110 * Math.min(1.4, k));
  }
  restTint() {
    this.glow = 0;
    this.glowing = false;
    this.spr.tintMode = Phaser.TintModes.MULTIPLY;
    if (this.tint !== null) this.spr.setTint(this.tint);
    else this.spr.clearTint();
  }
  /** a glow without a knock (a death, a shield ping) */
  shine(level: number, glow = 0xffffff) {
    this.glow = Math.max(this.glow, level);
    this.glowC = glow;
  }
  private contact(dt: number) {
    const s = dt / 1000;
    this.jv += (-260 * this.jx - 26 * this.jv) * s;
    this.jx += this.jv * s;
    if (Math.abs(this.jx) < 0.05 && Math.abs(this.jv) < 1) {
      this.jx = 0;
      this.jv = 0;
    }
    this.glow = Math.max(0, this.glow - dt / 130);
    if (this.glow > 0) {
      const k = this.glow * 0.4,
        c = this.glowC,
        ch = (v: number) => Math.round(v * k);
      this.spr.tintMode = Phaser.TintModes.ADD;
      this.spr.setTint((ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255));
      this.glowing = true;
    } else if (this.glowing) {
      this.glowing = false;
      this.spr.tintMode = Phaser.TintModes.MULTIPLY;
      if (this.tint !== null) this.spr.setTint(this.tint);
      else this.spr.clearTint();
    }
  }
  update(dt: number, still: boolean) {
    this.spr.setAlpha(this.ko ? this.spr.alpha : this.ghostly);
    if (!still) this.contact(dt);
    this.dig(dt);
    const down = 0.7 * this.depth * this.cfg.oy;
    const lift = this.cfg.hover && this.state === 'idle' && !this.ko ? (this.boss ? 0.016 : 0.03) * (1 + Math.sin(this.breath)) : 0;
    this.spr.setOrigin(this.ox - this.jx / (this.cfg.fw * this.spr.scaleX), this.cfg.oy + lift - down);
    if (this.state === 'hurt') {
      this.hurtLeft -= dt;
      if (this.hurtLeft <= 0) this.rest();
      return;
    }
    if (this.state !== 'idle' || this.ko || still) return;
    this.breath += dt / (this.cfg.hover ? 520 : this.boss ? 900 : 640);
    const w = Math.sin(this.breath);
    if (!this.cfg.hover) this.spr.setScale(this.baseScale * (1 - 0.006 * w), this.baseScale * (1 + (this.boss ? 0.012 : 0.022) * w));
  }
  destroy() {
    this.spr.destroy();
    this.shadow.destroy();
  }
}
