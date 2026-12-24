/** The duel stage. It decides nothing: it plays the engine's ordered events with the real sprite sheets, and can be told to jump to the final picture at any moment. */
import { UI_FONT } from '../../ui/fonts';
import { famPalette } from '../../content/familiars';
import { grayKey } from '../../game/render/vexTint';
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { isPainted, revealOf } from '../../tactics/presentation/choreo';
import { accentLook, beatKeys, coreKey, type Beat } from '../../presentation/accents';
import { CARD } from '../content/cards';
import type { Clash, GameEvent, Side, Snap, SnapUnit } from '../core/types';
import { Actor, fxFrames, fxImages, mantleKeys, resetFamLooks, sheetsFor } from './Actor';
import { Cinema } from './cinema';
import { lgCue, lgDuck, lgStop } from './audio';
import type { DuelController, Stage } from './controller';
import { ALLEGIANCE_TINT as TINT, BOSSES, FAMILY_FX, KITS, SHOWPIECES, SHOWS } from './kits';
import { SH, SW, TEAM, cardAt, coreAt, coreHit, feetAt, fieldAt } from './layout';

const FONT = UI_FONT;
type Point = { x: number; y: number };
const MARK_TINT = { brand: 0xff4b2e, trace: 0x8fd8ff, oath: 0xb48cff, weight: 0xe0b24a } as const, MARK_NAME = { brand: 'ASH BRAND', trace: 'STAR TRACE', oath: 'OATH MARK', weight: 'GRAVITY WEIGHT' } as const;
/** the effect art a state draws: its blow, its arrival and its beast */
const stateFx = (def: string): string[] => { const c = CARD[def]; if (BOSSES[def]) return [BOSSES[def].fx, BOSSES[def].ground]; if (!c.hero || c.actor?.kind !== 'hero') return []; const r = revealOf(c.hero, c.stage ?? 0); return [...(KITS[def] ? [KITS[def].fx] : []), r.burst, r.ground, ...mantleKeys(def), ...accentFx(def)]; };
/** the hero's own Phase 03 elements for the beats a champion state plays (contact, heavy blow, cast, gathering, ground, finish) */
const accentFx = (def: string): string[] => { const c = CARD[def]; return c?.hero ? beatKeys(c.hero, [c.stage ?? 0]) : []; };

export class LegendsScene extends Phaser.Scene implements Stage {
  readonly actors = new Map<number, Actor>();
  private loading: Promise<void> = Promise.resolve();
  private readonly pending = new Set<() => void>();
  skipping = false;
  private dead = false;
  readonly cinema = new Cinema(this);
  private live = 0;
  private mote = 0;
  private fields!: Phaser.GameObjects.Graphics;
  private fieldSnap: Snap | null = null;
  private clock = 0;
  private wanted = 0;
  /** one-off staging pieces that must vanish if a sequence is skipped */ readonly props = new Set<Phaser.GameObjects.GameObject>();
  constructor(
    private readonly ctl: DuelController,
    private readonly preloadCards: string[],
  ) {
    super({ key: 'LegendsDuel' });
    resetFamLooks();
  }
  create() {
    // Phaser's ADD scales what is already there by its alpha. This canvas is see-through, so overlapping lights erased each other everywhere but on top of a figure.
    if (this.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) this.renderer.blendModes[Phaser.BlendModes.ADD].func = [1, 1, 0, 1];
    const g = this.make.graphics({}, false);
    for (let i = 0; i < 60; i++) {
      const k = i / 59;
      g.fillStyle(0xffffff, 0.75 * k * k).fillRect(24 * (1 - k), i * 2, 128 - 48 * (1 - k), 2);
    }
    g.generateTexture('lg-cone', 128, 120);
    g.destroy();
    if (!this.textures.exists('lg-glow')) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d')!,
        r = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      r.addColorStop(0.6, 'rgba(255,255,255,0.14)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = r;
      x.fillRect(0, 0, 256, 256);
      this.textures.addCanvas('lg-glow', c);
    }
    this.softBar('lg-pillar', 128, 8, 0);
    this.softBar('lg-ray', 32, 256, 1);
    const d = this.make.graphics({}, false);
    for (let r = 16; r > 0; r -= 2) d.fillStyle(0xffffff, 0.16).fillCircle(16, 16, r);
    d.fillStyle(0xffffff, 1).fillCircle(16, 16, 4);
    d.generateTexture('lg-orb', 32, 32);
    d.destroy();
    this.fields = this.add.graphics().setDepth(1).setBlendMode(Phaser.BlendModes.ADD);
    // P04: the table breathes: a soft light over its centre sigil between the rows (beneath every actor)
    const a0 = feetAt(0, 2),
      a1 = feetAt(1, 2);
    this.heart = this.add
      .image((a0.x + a1.x) / 2, (a0.y + a1.y) / 2 - 6, 'lg-glow')
      .setTint(0xffc46a)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(0.5)
      .setAlpha(0.1);
    this.heart.setDisplaySize(420 * a0.scale, 150 * a0.scale);
    const gone = () => {
      this.dead = true;
      this.flush();
      lgStop();
      this.ctl.detach(this);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, gone);
    this.events.once(Phaser.Scenes.Events.DESTROY, gone);
    void Promise.all(this.preloadCards.map(c => this.need(c, 0))).then(() => {
      if (!this.dead) this.ctl.attach(this);
    });
  }
  /** a column of light with soft sides; `fade` lets it thin out toward its far (top) end */
  private softBar(key: string, w: number, h: number, fade: number) {
    if (this.textures.exists(key)) return;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!,
      id = x.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5) / w - 0.5,
          core = Math.exp(-u * u * 160),
          a = (0.55 * Math.exp(-u * u * 22) * (1 - 4 * u * u) + 0.45 * core) * (1 - fade * (1 - (j + 0.5) / h) ** 0.8);
        id.data.set([255, 255, 255, Math.round(255 * Math.max(0, a))], (j * w + i) * 4);
      }
    x.putImageData(id, 0, 0);
    this.textures.addCanvas(key, c);
  }
  private heart?: Phaser.GameObjects.Image;
  update(_t: number, dt: number) {
    this.clock += dt;
    const still = this.ctl.settings.reduced;
    this.heart?.setAlpha(still ? 0.09 : 0.08 + 0.035 * Math.sin(this.clock / 1400));
    for (const a of this.actors.values()) a.update(dt, still);
    if (!still && (this.mote += dt) > 420) {
      this.mote = 0;
      this.fieldSnap?.players.forEach((p, i) => {
        if (!p.field || this.live > 60) return;
        const row = feetAt(i as Side, Math.floor(this.clock / 97) % 5),
          m = this.add
            .image(row.x + ((this.clock * 7) % 90) - 45, row.y + 40, 'lg-orb')
            .setTint(TINT[CARD[p.field.card].allegiance])
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(2)
            .setScale(0.22)
            .setAlpha(0.7);
        this.fade(m, { y: m.y - 90, alpha: 0 }, 1800);
      });
    }
    const f = this.fields.clear();
    this.fieldSnap?.players.forEach((p, i) => {
      if (p.field) {
        const at = fieldAt(i as Side),
          c = TINT[CARD[p.field.card].allegiance],
          w = 0.6 + (still ? 0 : 0.25 * Math.sin(this.clock / 600));
        f.lineStyle(2, c, w)
          .strokeEllipse(at.x, at.y + 4, 150 * at.scale, 62 * at.scale)
          .lineStyle(1, c, w * 0.6)
          .strokeEllipse(at.x, at.y + 4, 182 * at.scale, 78 * at.scale);
      }
      // a held slot keeps a turning ring while its familiar is inside the champion
      if (p.fused) {
        const at = cardAt(i as Side, p.fused.slot),
          c = TINT[CARD[p.fused.card].allegiance],
          t = still ? 0 : this.clock / 900;
        for (let k = 0; k < 3; k++) {
          f.lineStyle(2, c, 0.75).beginPath();
          f.arc(at.x, at.y, 34 * at.scale, t + k * 2.09, t + k * 2.09 + 1.3);
          f.strokePath();
        }
      }
    });
  }

  get gone() {
    return this.dead;
  }
  get reduced() {
    return this.ctl.settings.reduced;
  }
  /* ------------------------------------------------------------------ loading */
  /** Loads only what a revealed card needs, one request batch at a time. */
  private need(def: string, side: Side, extraFx: string[] = []): Promise<void> {
    this.loading = this.loading
      .then(async () => {
        if (this.dead) return;
        const sheets = (await sheetsFor(def, side)).filter(s => !this.textures.exists(s[0])),
          images = fxImages([...stateFx(def), ...extraFx]).filter(([k]) => !this.textures.exists(k));
        if (this.dead || (!sheets.length && !images.length)) return;
        await new Promise<void>(res => {
          for (const [key, url, w, h, end] of sheets) this.load.spritesheet(key, url, { frameWidth: w, frameHeight: h, endFrame: end });
          for (const [key, url] of images) this.load.image(key, url);
          this.load.once(Phaser.Loader.Events.COMPLETE, () => res());
          this.load.start();
        });
        for (const [key] of images) if (!isPainted(key.slice('lg-fx-'.length).split('#')[0])) this.keyOut(key);
      })
      .catch(e => {
        console.warn('[legends] hologram unavailable', def, e);
      });
    return this.loading;
  }
  /** Glow art is painted on black for additive drawing. Over a transparent canvas that black would show, so brightness becomes opacity. */
  private keyOut(key: string) {
    if (this.dead || !this.textures.exists(key)) return;
    const src = this.textures.get(key).getSourceImage() as HTMLImageElement,
      c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.drawImage(src, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height),
      p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.max(p[i], p[i + 1], p[i + 2]);
      if (!m) {
        p[i + 3] = 0;
        continue;
      }
      const k = 255 / m;
      p[i] *= k;
      p[i + 1] *= k;
      p[i + 2] *= k;
      p[i + 3] = (p[i + 3] * m) / 255;
    }
    g.putImageData(data, 0, 0);
    this.textures.remove(key);
    this.textures.addCanvas(key, c);
  }
  private async actor(u: { iid: number; def: string; owner: Side; slot: number }): Promise<Actor | null> {
    const same = (a?: Actor) => a && a.card === u.def && a.side === u.owner && a.slot === u.slot;
    const have = this.actors.get(u.iid);
    if (same(have)) return have!;
    await this.need(u.def, u.owner);
    if (this.dead) return null;
    const again = this.actors.get(u.iid);
    if (same(again)) return again!;
    again?.destroy();
    const a = new Actor(this, u.iid, u.def, u.owner, u.slot);
    this.actors.set(u.iid, a);
    return a;
  }
  private dress(a: Actor, u: SnapUnit) {
    a.exhausted = u.exhausted;
    a.barrier = !!u.keywords.barrier;
    a.ward = !!u.keywords.ward;
    a.guard = u.guard;
    a.brand = u.marks.brand ?? 0;
    a.trace = u.marks.trace ?? 0;
    a.oath = u.marks.oath ?? 0;
    a.weight = u.marks.weight ?? 0;
  }

  /* ------------------------------------------------------------------ timing */
  /** Normal is deliberately unhurried (wind-up, travel, contact hold, recovery all readable); Fast is about twice as quick; Instant never reaches the scene's timers. */
  private get pace() {
    return this.ctl.settings.speed === 'fast' ? 0.7 : 1.3;
  }
  /** bumped by every reset: a picture caught mid-flight by a rebuilt table (reload, reconnect) is dropped, never resumed onto actors that are gone */
  private gen = 0;
  private hold(start: (done: () => void) => void): Promise<void> {
    return new Promise(res => {
      if (this.skipping || this.dead) {
        res();
        return;
      }
      const g = this.gen,
        done = () => {
          if (this.pending.delete(done) && g === this.gen) res();
        };
      this.pending.add(done);
      start(done);
    });
  }
  wait(ms: number) {
    return this.hold(done => {
      this.time.delayedCall(ms * this.pace, done);
    });
  }
  tw(targets: object, props: Record<string, unknown>, ms: number, ease = 'Sine.easeInOut'): Promise<void> {
    if (this.skipping || this.dead) {
      for (const [k, v] of Object.entries(props)) if (typeof v === 'number') (targets as Record<string, unknown>)[k] = v;
      return Promise.resolve();
    }
    return this.hold(done => {
      this.tweens.add({ targets, ...props, duration: ms * this.pace, ease, onComplete: done, onStop: done });
    });
  }
  private flush() {
    for (const f of [...this.pending]) f();
  }
  private sweepProps() {
    for (const p of this.props) p.destroy();
    this.props.clear();
    this.fronts = 0;
    this.stand();
  }
  private fronts = 0;
  /** While a cut-in or title banner is up, the canvas stands above the table's HTML numbers, so they sit behind it. */
  front(on: boolean) {
    this.fronts = Math.max(0, this.fronts + (on ? 1 : -1));
    this.stand();
  }
  private stand() {
    this.game.canvas?.parentElement?.classList.toggle('front', this.fronts > 0);
  }
  skip() {
    this.skipping = true;
    lgStop();
    for (const t of this.tweens?.getTweens() ?? []) t.complete();
    this.flush();
    this.sweepProps();
  }

  /* ------------------------------------------------------------------ effects */
  fade(o: Phaser.GameObjects.GameObject, props: Record<string, unknown>, ms: number) {
    this.live++;
    this.tweens.add({
      targets: o,
      ...props,
      duration: ms * this.pace,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.live--;
        o.destroy();
      },
    });
  }
  number(at: Point, text: string, color: string, size = 34) {
    if (this.skipping) return;
    const t = this.add
      .text(at.x, at.y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#130a05', strokeThickness: 6 })
      .setOrigin(0.5)
      .setDepth(90)
      .setScale(1.5);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.fade(t, { y: at.y - 46, alpha: { from: 1, to: 0, delay: 480 } }, 980);
  }
  burst(at: Point, tint: number, n = 12, spread = 60) {
    if (this.skipping || this.live > 160) return;
    const count = this.ctl.settings.reduced ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + i,
        p = this.add
          .image(at.x, at.y, 'lg-orb')
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(85)
          .setScale(0.5 + (i % 3) * 0.2);
      this.fade(p, { x: at.x + Math.cos(a) * spread * (0.6 + (i % 4) / 6), y: at.y + Math.sin(a) * spread * 0.7, alpha: 0, scale: 0.1 }, 420 + (i % 3) * 90);
    }
  }
  ring(at: Point, tint: number, w = 90, h = 110) {
    if (this.skipping) return;
    const r = this.add.ellipse(at.x, at.y, w, h).setStrokeStyle(4, tint, 1).setDepth(86).setScale(0.4);
    this.fade(r, { scale: 1.35, alpha: 0 }, 460);
  }
  rising(at: Point, tint: number, n = 14) {
    if (this.skipping || this.live > 160) return;
    for (let i = 0; i < (this.ctl.settings.reduced ? 5 : n); i++) {
      const x = at.x + ((i * 37) % 80) - 40,
        p = this.add
          .image(x, at.y, 'lg-orb')
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(84)
          .setScale(0.28 + (i % 3) * 0.12);
      this.fade(p, { y: at.y - 70 - ((i * 23) % 80), alpha: 0 }, 520 + (i % 5) * 80);
    }
  }
  /** one piece of real effect art, `size` wide, playing its frames if it has them */
  private art(
    key: string,
    at: Point,
    size: number,
    ms: number,
    o: { depth?: number; flat?: number; from?: number; flip?: boolean; alpha?: number } = {},
  ): Phaser.GameObjects.Image | null {
    if (this.skipping || this.dead) return null;
    const frames = fxFrames(key).filter(k => this.textures.exists(k));
    if (!frames.length) return null;
    const im = this.add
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
        this.time.delayedCall((i * ms * this.pace) / (frames.length + 1), () => {
          if (im.active) im.setTexture(f);
        });
    });
    this.tweens.add({ targets: im, scaleX: s, scaleY: s * flat, duration: ms * this.pace * 0.5, ease: 'Cubic.easeOut' });
    this.fade(im, { alpha: { from: o.alpha ?? 1, to: 0, delay: ms * this.pace * 0.6 } }, ms * 0.4);
    return im;
  }
  /** a champion state's own element on a beat (Kai sparks, Ren claws, Sora shards, Vex cuts, Astra blades): the five families read apart even where staging is shared */
  accent(def: string, beat: Beat, at: Point, size: number, o: { flip?: boolean; ms?: number } = {}) {
    const c = CARD[def];
    if (!c?.hero || (beat === 'gather' && this.reduced)) return;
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
    if (this.skipping || this.reduced) return;
    const g = this.add.image(at.x, at.y, 'lg-glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(84).setAlpha(alpha);
    g.setDisplaySize(size, size * 0.8);
    this.fade(g, { scaleX: g.scaleX * 1.3, scaleY: g.scaleY * 1.3, alpha: 0 }, ms);
  }
  /** the struck body: lit from inside and pushed back by the weight of the blow (0..1) */
  react(who: Actor, weight: number, colour = 0xffffff) {
    if (this.skipping) return;
    const k = Math.max(0, Math.min(1, weight)),
      away = who.side === 0 ? -1 : 1,
      d = (8 + 20 * k) * who.home.scale,
      x0 = who.spr.x;
    who.hit(0.45 + 0.45 * k, colour);
    who.frame('hurt');
    if (who.hero) who.clip('Hurt', 1.2);
    void this.tw(who.spr, { x: x0 + away * d }, 60 + 30 * k, 'Quad.easeOut').then(() => this.tw(who.spr, { x: x0 }, 160 + 90 * k, 'Back.easeOut'));
  }
  private async bolt(from: Point, to: Point, tint: number, ms = 300) {
    if (this.skipping) return;
    const head = this.add.image(from.x, from.y, 'lg-orb').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(88).setScale(1.5);
    this.props.add(head);
    const trail = this.time.addEvent({
      delay: 22,
      loop: true,
      callback: () => {
        if (!head.active) return;
        const t = this.add.image(head.x, head.y, 'lg-orb').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(87);
        this.fade(t, { scale: 0.15, alpha: 0 }, 220);
      },
    });
    await this.tw(head, { x: to.x, y: to.y }, ms, 'Quad.easeIn');
    trail.remove();
    this.props.delete(head);
    head.destroy();
  }
  private beam(from: Point, to: Point, tint: number, width = 1) {
    if (this.skipping) return;
    const g = this.add.graphics().setDepth(88).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(26 * width, tint, 0.28)
      .lineBetween(from.x, from.y, to.x, to.y)
      .lineStyle(12 * width, tint, 0.8)
      .lineBetween(from.x, from.y, to.x, to.y)
      .lineStyle(4 * width, 0xffffff, 1)
      .lineBetween(from.x, from.y, to.x, to.y);
    this.fade(g, { alpha: 0 }, 420 * width);
  }
  shake(power = 0.006, ms = 200) {
    if (!this.ctl.settings.reduced && !this.skipping) this.cameras.main.shake(ms, power);
  }
  banner(title: string, small: string, tint: number) {
    if (this.skipping) return;
    const colour = `#${tint.toString(16).padStart(6, '0')}`;
    const a = this.add
      .text(SW / 2, 322, title.toUpperCase(), {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: 'bold italic',
        color: '#ffffff',
        stroke: colour,
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(95)
      .setScale(1.35)
      .setAlpha(0);
    const b = this.add
      .text(SW / 2, 362, small, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe9b8', stroke: '#0a0614', strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(95)
      .setAlpha(0);
    this.front(true);
    for (const t of [a, b]) {
      this.props.add(t);
      this.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 260 * this.pace, ease: 'Back.easeOut' });
      this.tweens.add({
        targets: t,
        alpha: 0,
        delay: 1300 * this.pace,
        duration: 300 * this.pace,
        onComplete: () => {
          this.props.delete(t);
          t.destroy();
          if (t === b) this.front(false);
        },
      });
    }
  }

  /* ------------------------------------------------------------------ choreography */
  private async emerge(a: Actor) {
    const at = a.home,
      c = cardAt(a.side, a.slot),
      tint = TINT[CARD[a.card].allegiance];
    lgCue('summon');
    a.rise = 0;
    a.busy = true;
    const light = this.add
      .image(c.x, c.y + 8, 'lg-cone')
      .setOrigin(0.5, 1)
      .setDisplaySize(130 * at.scale, 40)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(80)
      .setAlpha(0.95);
    this.ring({ x: c.x, y: c.y }, tint, 140 * at.scale, 54 * at.scale);
    await this.tw(light, { displayHeight: 210 * at.scale }, 260, 'Cubic.easeOut');
    this.rising({ x: at.x, y: at.y }, tint, 20);
    await this.tw(a, { rise: 1 }, 520, 'Cubic.easeOut');
    this.fade(light, { alpha: 0, displayWidth: 20 }, 380);
    a.idle();
    this.burst(a.chest, tint, 10, 48);
    const boss = BOSSES[a.card];
    if (boss) {
      lgCue('boss');
      lgDuck(1200);
      this.art(boss.ground, { x: at.x, y: at.y + 4 }, boss.size * 1.3 * at.scale, 900, { flat: 0.4, from: 0.3 });
      this.shake(0.014, 460);
      a.frame('windup');
      this.banner(CARD[a.card].name, 'ARRIVES', boss.tint);
      await this.wait(760);
      a.idle();
    }
    await this.wait(160);
  }
  /** A champion changes state: the table darkens, the old shape whites out, the new one performs its own arrival under the state's sigil. */
  /** the beast's Overdrive fusion art (spirit wrap closing in, crest behind the champion, flare at its feet); loaded on first use */
  private async fuseArt(hero: string, at: Point, scale: number, stage = 0) {
    const sp = ({ kai: 'dragon', ren: 'fox', sora: 'phoenix', vex: 'guardian' } as Record<string, string>)[hero];
    if (!sp || this.skipping || this.dead) return;
    const keys = (['wrap', 'crest', 'flare'] as const).map(k => [k, `lg-fuse-${sp}-${k}`, `${ASSET_BASE}art/fam/fuse_${sp}_${k}.webp`] as const),
      miss = keys.filter(([, k]) => !this.textures.exists(k));
    if (miss.length)
      await new Promise<void>(res => {
        for (const [, k, url] of miss) this.load.image(k, url);
        this.load.once(Phaser.Loader.Events.COMPLETE, () => res());
        this.load.start();
      });
    if (this.dead || this.skipping) return;
    const pal = famPalette(hero as 'kai', stage),
      put = (k: string, x: number, y: number, w0: number, w1: number, ms: number, depth: number, oy = 0.5) => {
        const im = this.add
          .image(x, y, grayKey(this, k))
          .setOrigin(0.5, oy)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(depth)
          .setAlpha(0.9)
          .setTint(k.endsWith('crest') ? pal.accent : pal.edge);
        const f = (w: number) => (w * scale) / Math.max(1, im.width);
        im.setScale(f(w0));
        this.props.add(im);
        void this.tw(im, { scaleX: f(w1), scaleY: f(w1), alpha: 0 }, ms * this.pace, 'Quad.easeOut').then(() => {
          this.props.delete(im);
          im.destroy();
        });
      };
    put(keys[0][1], at.x, at.y, 340, 80, 520, 72);
    put(keys[1][1], at.x, at.y - 8, 190, 400, 900, 54);
    put(keys[2][1], at.x, at.y + 62 * scale, 150, 260, 700, 72, 0.96);
  }
  private async transform(old: Actor, u: SnapUnit, kind: 'awaken' | 'fuse' | 'revert') {
    const def = CARD[u.def],
      reveal = revealOf(def.hero!, def.stage ?? 0),
      tint = TINT[def.allegiance],
      big = kind !== 'revert',
      home = old.home;
    await this.need(u.def, u.owner);
    if (this.dead) return;
    lgDuck(big ? 1800 : 600);
    lgCue(kind === 'fuse' ? 'fuse' : big ? 'awaken' : 'summon');
    const dim = this.add.rectangle(SW / 2, SH / 2, SW, SH, 0x03020a, 0).setDepth(55);
    this.props.add(dim);
    old.depth(true);
    old.busy = true;
    let stage: (() => Promise<void>) | null = null;
    if (big) {
      lgCue('summon');
      void this.tw(dim, { fillAlpha: 0.78 }, 300);
      stage = this.awakeStage(home, tint);
      this.art(reveal.ground, { x: home.x, y: home.y + 6 }, 250 * home.scale, 1500, { depth: 56, flat: 0.34, from: 0.2 });
      for (let i = 0; i < 5; i++) {
        this.ring({ x: home.x, y: home.y - 60 * home.scale }, tint, 300 - i * 50, 300 - i * 50);
        await this.wait(130);
      }
    }
    // the old body lights from inside in the new state's colour (its detail stays), then gives way
    const shell = [0.42, 0.22].map(a0 => {
      const sh = this.add
        .sprite(old.spr.x, old.spr.y, old.spr.texture.key, old.spr.frame.name)
        .setOrigin(old.spr.originX, old.spr.originY)
        .setFlipX(old.spr.flipX)
        .setScale(old.spr.scaleX, old.spr.scaleY)
        .setTint(tint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setDepth(70);
      sh.tintMode = Phaser.TintModes.ADD;
      this.props.add(sh);
      return { sh, a0 };
    });
    old.hit(0.6, tint);
    this.bloom(old.chest, tint, 220 * home.scale, 420, 0.3);
    await Promise.all(shell.map(({ sh, a0 }) => this.tw(sh, { alpha: a0 }, big ? 240 : 140)));
    const a = await this.actor(u);
    if (!a) return;
    this.dress(a, u);
    a.depth(true);
    a.busy = true;
    a.presence = kind === 'fuse' ? 0 : 1;
    this.rising({ x: a.x, y: a.y }, tint, big ? 64 : 14);
    if (big) {
      this.bloom(a.chest, tint, 460 * home.scale, 640, 0.32);
      a.hit(0.45, tint);
      this.accent(u.def, 'ground', { x: a.x, y: a.y + 4 }, 300 * home.scale, { ms: 900 });
      this.accent(u.def, 'finish', a.chest, 260 * home.scale, { ms: 800 });
      this.burst({ x: a.chest.x, y: a.chest.y }, tint, 44, 160);
      this.art(reveal.burst, { x: a.chest.x, y: a.chest.y }, 280 * home.scale, 800, { depth: 71 });
      this.shake(0.011, 420);
      lgCue('core');
      this.banner(def.name, kind === 'fuse' ? 'OVERDRIVE' : 'AWAKENING', tint);
    }
    for (const { sh } of shell)
      void this.tw(sh, { alpha: 0, scaleX: sh.scaleX * 1.25, scaleY: sh.scaleY * 1.25 }, 460).then(() => {
        this.props.delete(sh);
        sh.destroy();
      });
    if (kind === 'fuse') void this.tw(a, { presence: 1 }, 700, 'Back.easeOut');
    if (kind === 'fuse') void this.fuseArt(def.hero!, { x: a.chest.x, y: a.chest.y }, home.scale, def.stage ?? 0);
    if (big && a.has('Transform')) {
      const t = a.clip('Transform', 1.2);
      await this.wait(Math.min(1300, t.total));
    } else await this.wait(big ? 900 : 320);
    if (stage) await stage();
    await this.tw(dim, { fillAlpha: 0 }, 240);
    this.props.delete(dim);
    dim.destroy();
    a.idle();
    a.presence = 1;
    a.depth();
  }
  /** Awakening staging: letterbox bars, a light pillar and radiating rays around the champion; the returned closer fades them out. */
  private awakeStage(home: Point & { scale: number }, tint: number): () => Promise<void> {
    const parts: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image)[] = [],
      keep = <T extends Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image>(r: T) => {
        this.props.add(r);
        parts.push(r);
        return r;
      };
    const top = keep(this.add.rectangle(SW / 2, -70, SW, 140, 0x000000).setDepth(57)),
      bot = keep(this.add.rectangle(SW / 2, SH + 70, SW, 140, 0x000000).setDepth(57));
    void this.tw(top, { y: 46 }, 320, 'Cubic.easeOut');
    void this.tw(bot, { y: SH - 46 }, 320, 'Cubic.easeOut');
    const cy = home.y - 70 * home.scale,
      pillar = keep(
        this.add
          .image(home.x, cy, 'lg-pillar')
          .setTint(tint)
          .setAlpha(0)
          .setDepth(56)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.08, (SH * 1.4) / 8),
      );
    void this.tw(pillar, { alpha: 0.85, scaleX: 1.15 }, 700, 'Quad.easeOut');
    for (let i = 0; i < 12; i++) {
      const ray = keep(
        this.add
          .image(home.x, cy, 'lg-ray')
          .setTint(tint)
          .setAlpha(0)
          .setOrigin(0.5, 1)
          .setDepth(56)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation((i * Math.PI) / 6)
          .setScale(0.9, 0.25),
      );
      void this.tw(ray, { alpha: i % 2 ? 0.3 : 0.5, scaleY: (640 * home.scale + 220) / 256, rotation: ray.rotation + (i % 2 ? 0.5 : -0.5) }, 1200, 'Quad.easeOut');
    }
    return async () => {
      await Promise.all([this.tw(top, { y: -70 }, 280), this.tw(bot, { y: SH + 70 }, 280), ...parts.slice(2).map(r => this.tw(r, { alpha: 0 }, 320))]);
      for (const r of parts) {
        this.props.delete(r);
        r.destroy();
      }
    };
  }
  /** The familiar spirals into its champion's chest. */
  private async merge(beast: Actor, champion: Actor) {
    const from = { x: beast.x, y: beast.y },
      s0 = beast.spr.scaleX,
      tint = TINT[CARD[beast.card].allegiance],
      o = { t: 0 };
    lgCue('cast');
    beast.depth(true);
    beast.walk();
    await this.tw(
      o,
      {
        t: 1,
        onUpdate: () => {
          if (!beast.spr.active) return;
          const c = champion.chest,
            k = o.t,
            turn = k * Math.PI * 3.4,
            r = (1 - k) * 90;
          beast.place(from.x + (c.x - from.x) * k + Math.cos(turn) * r, from.y + (c.y - from.y) * k + Math.sin(turn) * r * 0.55);
          beast.spr.setScale(s0 * (1 - 0.75 * k)).setAlpha(1 - k * k * 0.8);
          if (Math.floor(k * 30) % 3 === 0) this.burst({ x: beast.x, y: beast.y }, tint, 3, 18);
        },
      },
      760,
      'Cubic.easeIn',
    );
    this.burst(champion.chest, tint, 28, 90);
    this.actors.delete(beast.iid);
    beast.destroy();
  }
  /** The familiar re-forms out of its champion and goes back to the held card. */
  private async reform(u: SnapUnit, champion: Actor | undefined) {
    const a = await this.actor(u);
    if (!a) return;
    this.dress(a, u);
    if (!champion) {
      await this.emerge(a);
      return;
    }
    const s = a.spr.scaleX,
      o = { t: 0 },
      from = champion.chest,
      to = a.rest,
      tint = TINT[CARD[a.card].allegiance];
    lgCue('summon');
    a.busy = true;
    a.depth(true);
    this.ring(from, tint, 130, 130);
    await this.tw(
      o,
      {
        t: 1,
        onUpdate: () => {
          if (!a.spr.active) return;
          const k = o.t;
          a.place(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 70);
          a.spr.setScale(s * (0.2 + 0.8 * k)).setAlpha(0.3 + 0.65 * k);
        },
      },
      640,
      'Sine.easeInOut',
    );
    a.spr.setScale(s).setAlpha(0.95);
    a.place(to.x, to.y);
    this.ring({ x: a.home.x, y: a.home.y }, tint, 110, 36);
    a.idle();
    a.depth();
  }
  /** One attacker's lane: approach (or take aim), strike with its real frames, show the result at the blow, return. */
  private async strike(a: Actor, target: Actor | null, lane: Clash, before: Snap) {
    const def = CARD[a.card],
      kit = KITS[a.card],
      tint = kit?.tint ?? TINT[def.allegiance],
      foeSide = (1 - a.side) as Side,
      dir = a.side === 0 ? 1 : -1;
    const unit = (id: number) => before.players.flatMap(p => p.units).find(u => u?.iid === id) ?? null;
    const hit = () => {
      if (kit) this.art(kit.fx, target ? target.chest : coreHit(foeSide), kit.size * (target ? target.home.scale : 1), 460, { flip: a.side === 1 });
      if (a.hero) {
        const at = target ? target.chest : coreHit(foeSide),
          big = def.kind === 'overdrive' || (def.stage ?? 0) >= 2;
        this.accent(a.card, 'contact', at, 150 * (target ? target.home.scale : 1), { flip: a.side === 1 });
        if (big) this.accent(a.card, 'heavy', at, 210 * (target ? target.home.scale : 1));
        if (target) this.accent(a.card, 'ground', { x: target.x, y: target.y + 4 }, 170 * target.home.scale);
      }
      const boss = BOSSES[a.card];
      if (boss) {
        const at = target ? target.chest : coreHit(foeSide);
        this.art(boss.fx, at, boss.size, 520, { flip: a.side === 1 });
        this.art(boss.ground, { x: at.x, y: at.y + 50 }, boss.size, 520, { flat: 0.4 });
        lgCue('slam');
        this.shake(0.012, 320);
      }
      if (target) {
        const t = unit(target.iid)!,
          back = unit(a.iid)!;
        const land = (who: Actor, u: SnapUnit, amount: number) => {
          if (amount <= 0) return;
          if (u.keywords.barrier) {
            this.number(who.chest, 'BARRIER', '#ffe08a', 24);
            this.ring(who.chest, 0xffd76a);
            this.cinema.shards(who.chest, 0xffd76a);
            who.barrier = false;
            return;
          }
          const full = amount + (u.marks.brand ? 1 : 0),
            soaked = Math.min(u.guard, full);
          if (soaked) this.number({ x: who.chest.x, y: who.chest.y + 18 }, `GUARD ${soaked}`, '#e4ecff', 22);
          if (full - soaked <= 0) {
            lgCue('ward');
            return;
          }
          const dealt = full - soaked,
            weight = dealt / Math.max(1, u.health);
          this.number({ x: who.chest.x, y: who.chest.y - 16 }, `-${dealt}`, '#ff8a6a', weight >= 1 ? 42 : 34);
          this.burst(who.chest, 0xff7a4a, 10 + Math.round(10 * Math.min(1, weight)));
          this.react(who, weight, weight >= 1 ? 0xffd070 : 0xffffff);
        };
        land(target, t, lane.toBlocker);
        land(a, back, lane.toAttacker);
        lgCue('hit');
        this.shake(0.005, 160);
      }
      if (lane.toCore > 0) {
        const core2 = coreHit(foeSide);
        if (target)
          void this.bolt(a.chest, core2, 0xff7a4a, 260).then(() => {
            this.number(core2, `-${lane.toCore}`, '#ff6a5a', 46);
            this.burst(core2, 0xff5a3a, 20, 90);
          });
        else {
          this.number({ x: core2.x + 30, y: core2.y }, `-${lane.toCore}`, '#ff6a5a', 46);
          this.burst(core2, tint, 22, 96);
          this.ring(core2, tint, 150, 150);
        }
        lgCue('core');
        this.shake(0.009, 280);
      }
    };
    a.depth(true);
    // where the blow is thrown from: beside the target, or stepping toward the enemy Core
    const aim = target ? target.chest : coreHit(foeSide),
      toward = Math.sign(aim.x - a.home.x) || dir;
    const spot = target
      ? { x: target.home.x - dir * 84 * target.home.scale, y: target.home.y + 6 - (a.rest.y < a.home.y ? a.home.y - a.rest.y : 0) }
      : { x: a.home.x + toward * 60, y: (a.home.y + feetAt(foeSide, 2).y) / 2 + 16 };
    // it always faces what it strikes: the sheet for that direction first, then the turn
    const stand = a.ranged ? a.x : spot.x;
    if (Math.abs(aim.x - stand) > 12) {
      const way = aim.x < stand ? 'west' : 'east';
      if (way !== a.facing && a.hero) await this.need(a.card, (way === 'east' ? 0 : 1) as Side);
      a.face(way);
    }
    if (BOSSES[a.card]) {
      lgCue('charge', 0.7);
      a.frame('windup');
      this.ring(a.chest, BOSSES[a.card].tint, 130, 130);
      await this.wait(280);
    }
    if (a.ranged) {
      lgCue('cast');
      if (a.hero) {
        const t = a.clip(a.has(kit.clip) ? kit.clip : 'Beam', 1.25);
        this.accent(a.card, 'gather', a.chest, 150 * a.home.scale);
        await this.wait(t.impact);
        this.accent(a.card, 'cast', { x: a.chest.x + dir * 30, y: a.chest.y }, 120 * a.home.scale, { flip: a.side === 1 });
        this.beam({ x: a.chest.x + dir * 30, y: a.chest.y }, aim, tint, CARD[a.card].kind === 'overdrive' ? 1.8 : 1);
      } else {
        a.frame('windup');
        this.ring(a.chest, tint, 60, 60);
        await this.wait(280);
        a.frame('strike');
        await this.bolt(a.chest, aim, tint, 300);
      }
      hit();
      await this.wait(420);
    } else {
      await this.leave(a, spot, 360);
      lgCue('swing');
      if (a.hero) {
        const t = a.clip(kit.clip, 1.05);
        await this.wait(t.impact);
        if (!target) this.beam(a.chest, aim, tint);
        hit();
        await this.wait(Math.max(260, t.total - t.impact));
      } else {
        a.frame('windup');
        await this.wait(230);
        a.frame('strike');
        if (!target) await this.bolt(a.chest, aim, tint, 240);
        else await this.tw(a.spr, { x: spot.x + dir * 22 }, 80);
        hit();
        await this.wait(330);
      }
    }
    target?.idle();
    if (Math.hypot(a.x - a.rest.x, a.y - a.rest.y) > 4) {
      if (Math.abs(a.rest.x - a.x) > 12) {
        const back = a.rest.x < a.x ? 'west' : 'east';
        if (a.hero && back !== a.facing) await this.need(a.card, (back === 'east' ? 0 : 1) as Side);
        a.face(back);
      }
      a.walk();
      await this.moveTo(a, a.rest, 340);
    }
    a.face(a.side === 0 ? 'east' : 'west');
    a.idle();
    a.place(a.rest.x, a.rest.y);
    a.depth();
  }
  private async leave(a: Actor, to: Point, ms: number) {
    a.walk();
    await this.moveTo(a, to, ms);
  }
  private moveTo(a: Actor, to: Point, ms: number) {
    const o = { x: a.x, y: a.y };
    return this.tw(
      o,
      {
        x: to.x,
        y: to.y,
        onUpdate: () => {
          if (a.spr.active) a.place(o.x, o.y);
        },
      },
      ms,
    ).then(() => {
      if (a.spr.active) a.place(to.x, to.y);
    });
  }
  private async fall(a: Actor) {
    lgCue('death');
    a.depth(true);
    if (!a.hero) {
      a.frame('hurt');
      await this.wait(180);
    }
    a.dead = true;
    if (a.hero) {
      const t = a.clip('Death', 1.3);
      await this.wait(Math.min(900, t.total));
    } else
      for (let i = 0; i < a.deathFrames(); i++) {
        a.deathFrame(i);
        await this.wait(a.deathFrames() > 6 ? 80 : 110);
      }
    // a table rebuilt mid-fall (state reload, reconnect) has already torn this actor down
    if (!a.spr.active) {
      if (this.actors.get(a.iid) === a) this.actors.delete(a.iid);
      return;
    }
    this.rising({ x: a.x, y: a.y - 10 }, TINT[CARD[a.card].allegiance], 24);
    await Promise.all([this.tw(a.spr, { alpha: 0 }, 420), this.tw(a, { rise: 0.05 }, 420)]);
    this.actors.delete(a.iid);
    a.destroy();
  }
  /** where a side's spell comes from: its matching champion if standing, otherwise its Core */
  private caster(side: Side, allegiance: string): { actor: Actor | null; at: Point } {
    const champ = [...this.actors.values()].find(a => a.side === side && a.hero && !a.dead && CARD[a.card].allegiance === allegiance) ?? null;
    return { actor: champ, at: champ ? champ.chest : { x: coreAt(side).x + 50, y: coreAt(side).y } };
  }
  private async technique(card: string, side: Side, targets: string[], before: Snap, boosted: boolean) {
    const def = CARD[card],
      tint = TINT[def.allegiance],
      from = this.caster(side, def.allegiance),
      show = SHOWS[card];
    const list = targets
      .filter(t => t.startsWith('u:'))
      .map(t => this.actors.get(Number(t.slice(2))))
      .filter((a): a is Actor => !!a);
    const piece = SHOWPIECES[card] && (!def.boost?.with || boosted) ? SHOWPIECES[card] : null,
      family = FAMILY_FX[def.allegiance];
    if (show || family) await this.need(from.actor?.card ?? `${def.allegiance}_champion`, side, [show?.fx ?? family]);
    if (card === 'ren_meteor' && list.length > 1) {
      const [mine, them] = list,
        u = before.players.flatMap(p => p.units).find(x => x?.iid === mine.iid)!;
      if (show) this.art(show.fx, them.chest, show.size, 700);
      await this.strike(mine, them, { attacker: mine.iid, blocker: them.iid, toBlocker: u.attack, toAttacker: 0, toCore: 0 }, before);
      return;
    }
    if (boosted) this.number({ x: from.at.x, y: from.at.y - 70 }, def.boost?.with ? 'LINKED' : 'AWAKENED', '#ffe08a', 24);
    const partner =
      boosted && def.boost?.with
        ? ([...this.actors.values()].find(a => a.side === side && a.hero && !a.dead && CARD[a.card].allegiance === def.boost!.with) ?? null)
        : null;
    if (piece) {
      await this.cinema.cutin(partner && from.actor ? [from.actor.card, partner.card] : [card], def.name, tint);
      if (partner) {
        this.ring(partner.chest, TINT[CARD[partner.card].allegiance], 150, 150);
        partner.clip('Sphere', 1.5);
        this.beam(partner.chest, from.at, TINT[CARD[partner.card].allegiance], 0.8);
      }
    }
    if (from.actor) {
      const t = from.actor.clip('Sphere', 1.5);
      lgCue('cast');
      this.accent(from.actor.card, 'gather', from.at, 170 * from.actor.home.scale);
      await this.wait(t.impact);
      this.accent(from.actor.card, 'cast', from.at, 130 * from.actor.home.scale, { flip: side === 1 });
    } else {
      lgCue('cast');
      this.ring(from.at, tint, 90, 90);
      await this.wait(220);
    }
    const harmful = def.effects?.some(e => e.op === 'damage' || e.op === 'defeat' || e.op === 'return' || e.op === 'consume');
    // area Techniques reach every unit on the side they strike
    const everyone = !list.length
      ? [...this.actors.values()].filter(a =>
          def.effects?.some(e => 'who' in e && ((e.who === 'enemies' && a.side !== side) || (e.who === 'allies' && a.side === side))),
        )
      : list;
    const row = { x: SW / 2, y: feetAt((side === 0 ? 1 : 0) as Side, 2).y };
    if (piece)
      await this.cinema.perform(
        card,
        from.at,
        everyone.filter(a => a.side !== side || !harmful),
        side,
        tint,
      );
    if (show?.mode === 'sweep') {
      const to = everyone[0]?.chest ?? row;
      const im = this.art(show.fx, from.at, show.size, 900, { flip: side === 1, from: 0.4 });
      if (im) await this.tw(im, { x: to.x, y: to.y }, 520, 'Cubic.easeIn');
    }
    if (show?.mode === 'ground') {
      this.art(show.fx, card === 'vex_domain' ? from.at : row, show.size * 2.4, 900, { flat: 0.42, from: 0.3 });
      this.shake(0.008, 300);
    }
    if (!everyone.length) {
      const at = { x: SW / 2, y: SH / 2 - 20 };
      await this.bolt(from.at, at, tint, 260);
      this.ring(at, tint, 220, 90);
      this.burst(at, tint, 18, 120);
    } else
      await Promise.all(
        everyone.map(async (a, i) => {
          if (show?.mode === 'fall') {
            const im = this.art(show.fx, { x: a.chest.x, y: a.chest.y - 190 }, show.size, 800, { from: 0.8 });
            if (im) await this.tw(im, { y: a.chest.y }, 360, 'Quad.easeIn');
          } else if (show?.mode === 'beam') {
            this.beam(from.at, a.chest, tint, 3);
            this.art(show.fx, a.chest, show.size, 560);
            this.shake(0.012, 420);
            await this.wait(220);
          } else if (card === 'kai_lance' || card === 'sora_lance') this.beam(from.at, a.chest, tint, 1.2);
          else if (show?.mode !== 'sweep') {
            if (i) await this.wait(i * 60);
            await this.bolt(from.at, a.chest, tint, 300);
          }
          if (show && (show.mode === 'target' || show.mode === 'sweep')) this.art(show.fx, a.chest, show.size * a.home.scale, 620);
          else if (!show && family && harmful && a.side !== side) this.art(family, a.chest, 120 * a.home.scale, 420);
          if (harmful && a.side !== side) {
            this.burst(a.chest, tint, 18, 70);
            this.shake(0.004, 140);
            if (from.actor) this.accent(from.actor.card, piece ? 'heavy' : 'contact', a.chest, (piece ? 190 : 150) * a.home.scale, { flip: side === 1 });
          } else {
            this.ring(a.chest, tint);
            this.rising({ x: a.x, y: a.y }, tint, 10);
          }
        }),
      );
    // Silver Echo says what it does: a silver afterimage steps out in front of the ally and holds there
    if (card === 'kai_echo' && list[0] && !this.skipping) {
      const a = list[0],
        dir = a.side === 0 ? 1 : -1,
        echo = this.add
          .sprite(a.spr.x, a.spr.y, a.spr.texture.key, a.spr.frame.name)
          .setOrigin(a.spr.originX, a.spr.originY)
          .setFlipX(a.spr.flipX)
          .setScale(a.spr.scaleX, a.spr.scaleY)
          .setTint(0xdfe8ff)
          .setTintMode(Phaser.TintModes.FILL)
          .setAlpha(0.75)
          .setDepth(72);
      this.props.add(echo);
      this.number({ x: a.chest.x, y: a.chest.y - 50 }, 'SILVER ECHO: GUARD 3', '#e8f0ff', 24);
      await this.tw(echo, { x: a.spr.x + dir * 36 }, 320, 'Back.easeOut');
      await this.wait(420);
      await this.tw(echo, { alpha: 0 }, 260);
      this.props.delete(echo);
      echo.destroy();
    }
    from.actor?.idle();
    partner?.idle();
    await this.wait(140);
  }

  /* ------------------------------------------------------------------ the event adapter */
  async show(e: GameEvent, before: Snap): Promise<void> {
    if (this.ctl.settings.speed === 'instant') {
      this.sync(e.snap);
      return;
    }
    Actor.tempo = this.pace;
    const turn = ++this.wanted;
    this.skipping = false;
    this.fieldSnap = e.type === 'fuse' ? before : e.snap;
    const find = (iid: number) => this.actors.get(iid) ?? null,
      unitIn = (iid: number) => e.snap.players.flatMap(p => p.units).find(u => u?.iid === iid) ?? null;
    switch (e.type) {
      case 'start':
        await this.wait(350);
        break;
      case 'round':
        lgCue('round');
        for (const a of this.actors.values()) {
          a.exhausted = false;
        }
        await this.wait(650);
        break;
      case 'draw':
        await this.cinema.draw(e.side, false);
        break;
      case 'burn':
        await this.cinema.draw(e.side, true);
        break;
      case 'play': {
        const was = before.players[e.side],
          now = e.snap.players[e.side],
          spent = was.energy + was.reserve - now.energy - now.reserve;
        if (spent > 0) {
          lgCue('draw', 0.6);
          const at = { x: coreAt(e.side).x + 250, y: coreAt(e.side).y + (e.side === 0 ? -34 : 34) };
          this.number(at, `-${spent} ENERGY`, '#9fe0ff', 22);
          this.rising(at, 0x6fc0ff, 8);
          await this.wait(160);
        }
        break;
      }
      case 'bank':
      case 'reserve': {
        const at = { x: coreAt(e.side).x + 250, y: coreAt(e.side).y };
        lgCue('ward', 0.4);
        this.number(at, `+${e.amount} RESERVE`, '#ffd98a', 20);
        this.rising(at, 0xffc860, 8);
        await this.wait(220);
        break;
      }
      case 'summon': {
        const u = e.snap.players[e.side].units[e.slot];
        if (!u) break;
        const a = await this.actor(u);
        if (!a) break;
        this.dress(a, u);
        await this.emerge(a);
        break;
      }
      case 'equip': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('equip');
        await this.cinema.picture(e.card, { x: coreAt(e.side).x + 130, y: SH / 2 }, a.chest, [150, 36], 420);
        this.ring(a.chest, 0xffe3a0);
        this.rising({ x: a.x, y: a.y }, 0xffe3a0);
        await this.wait(260);
        break;
      }
      case 'field': {
        const at = fieldAt(e.side),
          tint = TINT[CARD[e.card].allegiance],
          old = before.players[e.side].field;
        if (old) {
          this.cinema.shards(at, TINT[CARD[old.card].allegiance], 16);
          await this.wait(220);
        }
        lgCue('field');
        this.ring(at, tint, 240, 100);
        this.rising(at, tint, 26);
        await this.cinema.picture(e.card, { x: at.x + 90, y: at.y - 60 }, at, [220, 60], 560);
        break;
      }
      case 'cast': {
        const from = this.caster(e.side, CARD[e.card].allegiance);
        lgCue('cast', 0.7);
        this.ring(from.at, TINT[CARD[e.card].allegiance], 80, 80);
        await this.wait(420);
        break;
      }
      case 'resolve':
        await this.technique(e.card, e.side, e.targets, before, e.boosted);
        break;
      case 'countered':
      case 'fizzle': {
        const at = { x: SW / 2, y: SH / 2 - 10 };
        this.cinema.shards(at, e.type === 'fizzle' && e.reason === 'ward' ? 0x6fd8ff : 0xffd98a, 14);
        this.ring(at, 0xffd98a, 200, 120);
        this.number(at, e.type === 'countered' ? 'COUNTERED' : e.reason === 'ward' ? 'WARDED' : 'NO TARGET', '#ffe08a', 40);
        await this.wait(620);
        break;
      }
      case 'awaken':
      case 'revert': {
        const a = find(e.unit),
          u = unitIn(e.unit);
        if (a && u) await this.transform(a, u, e.type);
        break;
      }
      case 'fuse': {
        const champion = find(e.unit),
          beast = find(e.beast),
          u = unitIn(e.unit);
        if (!champion || !u) break;
        await this.need(u.def, u.owner);
        if (beast) await this.merge(beast, champion);
        this.fieldSnap = e.snap;
        await this.transform(champion, u, 'fuse');
        break;
      }
      case 'reform': {
        const u = e.snap.players[e.side].units[e.slot];
        if (u) await this.reform(u, this.actors.get(e.champion));
        await this.wait(180);
        break;
      }
      case 'fusionLost': {
        const at = feetAt(e.side, e.slot);
        lgCue('death', 0.7);
        this.rising(at, TINT[CARD[e.card].allegiance], 22);
        this.number({ x: at.x, y: at.y - 40 }, 'FAMILIAR LOST', '#ffb0a0', 24);
        await this.wait(480);
        break;
      }
      case 'attack':
      case 'block': {
        const ids = e.type === 'attack' ? e.attackers : e.blocks.map(p => p[1]);
        lgCue(e.type === 'block' ? 'guard' : 'swing', 0.6);
        if (e.type === 'block')
          for (const id of ids) {
            const a = find(id);
            if (a) this.number({ x: a.chest.x, y: a.chest.y - 30 }, 'BLOCK', '#bfe8ff', 24);
          }
        await Promise.all(
          ids.map(async id => {
            const a = find(id);
            if (!a) return;
            this.ring({ x: a.home.x, y: a.home.y }, TEAM[a.side], 120 * a.home.scale, 36 * a.home.scale);
            await this.moveTo(a, { x: a.rest.x, y: a.rest.y + (a.side === 0 ? -14 : 14) }, 220);
          }),
        );
        await this.wait(220);
        break;
      }
      case 'clash':
        for (const lane of e.lanes) {
          const a = find(lane.attacker),
            t = lane.blocker === null ? null : find(lane.blocker);
          if (a && (t || lane.toCore > 0)) await this.strike(a, t, lane, before);
          else if (a) await this.moveTo(a, a.rest, 200);
        }
        for (const x of this.actors.values())
          if (!x.dead) {
            x.place(x.rest.x, x.rest.y);
            x.depth();
          }
        break;
      case 'damage': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('hit');
        const u = unitIn(e.unit) ?? before.players.flatMap(p => p.units).find(x => x?.iid === e.unit);
        this.number(a.chest, `-${e.amount}`, '#ff8a6a');
        this.burst(a.chest, 0xff7a4a);
        this.react(a, e.amount / Math.max(1, (u?.health ?? 0) + e.amount));
        await this.wait(340);
        a.idle();
        break;
      }
      case 'core': {
        if (e.combat) break;
        const at = coreHit(e.side);
        lgCue('core');
        await this.bolt({ x: coreAt((1 - e.side) as Side).x + 50, y: coreAt((1 - e.side) as Side).y }, at, 0xff6a3a, 320);
        this.number(at, `-${e.amount}`, '#ff6a5a', 46);
        this.burst(at, 0xff5a3a, 20, 90);
        this.shake();
        await this.wait(300);
        break;
      }
      case 'barrier': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('ward');
        a.barrier = false;
        this.cinema.shards(a.chest, 0xffd76a);
        this.ring(a.chest, 0xffd76a, 120, 150);
        this.number(a.chest, 'BARRIER', '#ffe08a', 24);
        await this.wait(340);
        break;
      }
      case 'prevent': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('ward');
        this.ring(a.chest, 0xdfe8ff, 120, 140);
        this.number(a.chest, `GUARD ${e.amount}`, '#e4ecff', 24);
        await this.wait(340);
        break;
      }
      case 'guard': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward', 0.7);
        a.guard += e.amount;
        this.ring(a.chest, 0xdfe8ff, 110, 140);
        this.number({ x: a.chest.x, y: a.chest.y - 20 }, `GUARD ${e.amount}`, '#e4ecff', 22);
        await this.wait(300);
        break;
      }
      case 'mark': {
        const a = find(e.unit);
        if (!a) break;
        a[e.mark] = e.n;
        this.burst(a.chest, MARK_TINT[e.mark], 14, 55);
        this.number(a.chest, `${MARK_NAME[e.mark]} ${e.n}`, `#${MARK_TINT[e.mark].toString(16).padStart(6, '0')}`, 22);
        await this.wait(300);
        break;
      }
      case 'consume': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('hit');
        a[e.mark] = 0;
        this.ring(a.chest, MARK_TINT[e.mark], 150, 150);
        this.burst(a.chest, MARK_TINT[e.mark], 24, 90);
        await this.wait(280);
        break;
      }
      case 'exhaust': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward');
        a.exhausted = true;
        this.number(a.chest, 'LOCKED', '#c8d4ff', 24);
        await this.wait(320);
        break;
      }
      case 'heal': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('heal');
        this.rising({ x: a.x, y: a.y }, 0x7dffb0, 16);
        this.number(a.chest, `+${e.amount}`, '#8dffb4');
        await this.wait(380);
        break;
      }
      case 'buff': {
        const a = find(e.unit);
        if (!a) break;
        this.rising({ x: a.x, y: a.y }, 0xffd76a, 10);
        this.number(a.chest, `+${e.atk}/+${e.hp}`, '#ffe08a', 26);
        await this.wait(300);
        break;
      }
      case 'keyword': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward', 0.7);
        if (e.keyword === 'barrier') a.barrier = true;
        if (e.keyword === 'ward') a.ward = true;
        this.ring(a.chest, e.keyword === 'breach' ? 0xff8a4a : e.keyword === 'ward' ? 0x6fd8ff : 0xffd76a, 110, 140);
        this.number({ x: a.chest.x, y: a.chest.y - 20 }, e.keyword.toUpperCase(), '#d8f4ff', 22);
        await this.wait(320);
        break;
      }
      case 'trigger': {
        const a = e.unit === null ? null : find(e.unit);
        if (a) {
          this.ring({ x: a.home.x, y: a.home.y }, 0xffffff, 100, 30);
          await this.wait(150);
        }
        break;
      }
      case 'death': {
        const a = find(e.unit);
        if (a) await this.fall(a);
        break;
      }
      case 'return': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('cast');
        this.rising({ x: a.x, y: a.y }, 0xb59bff, 18);
        a.busy = true;
        await this.tw(a, { rise: 0.02 }, 420);
        this.actors.delete(a.iid);
        a.destroy();
        break;
      }
      case 'outcome':
        lgCue(e.outcome.winner === 0 ? 'win' : 'lose');
        await this.cinema.ending(e.outcome.winner, this.actors.values());
        break;
      default:
        break;
    }
    if (turn === this.wanted)
      for (const p of e.snap.players)
        for (const u of p.units) {
          if (!u) continue;
          const a = this.actors.get(u.iid);
          if (a && a.card === u.def) this.dress(a, u);
        }
  }
  /** Jumps straight to a position: used on attach, skip, instant speed and after every batch. */
  sync(snap: Snap) {
    this.fieldSnap = snap;
    const want = new Map(
      snap.players
        .flatMap(p => p.units)
        .filter((u): u is SnapUnit => !!u)
        .map(u => [u.iid, u]),
    );
    for (const [id, a] of this.actors) {
      const u = want.get(id);
      if (!u || u.def !== a.card || u.slot !== a.slot || u.owner !== a.side) {
        this.actors.delete(id);
        a.destroy();
      }
    }
    for (const u of want.values())
      void this.actor(u).then(a => {
        if (!a || this.dead) return;
        const now = this.fieldSnap?.players[u.owner].units[u.slot];
        if (!now || now.iid !== u.iid || now.def !== a.card) {
          if (this.actors.get(a.iid) === a) this.actors.delete(a.iid);
          a.destroy();
          return;
        }
        this.dress(a, now);
        a.rise = 1;
        a.presence = 1;
        a.dead = false;
        a.spr.setAlpha(0.95);
        a.place(a.rest.x, a.rest.y);
        a.depth();
        if (a.busy) a.idle();
      });
  }
  reset(snap: Snap) {
    this.gen++;
    this.skipping = false;
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.flush();
    this.sweepProps();
    for (const a of this.actors.values()) a.destroy();
    this.actors.clear();
    this.sync(snap);
  }
}
