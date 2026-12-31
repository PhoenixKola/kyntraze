/** The duel stage. It decides nothing: it plays the engine's ordered events with the living cards, and can be told to jump to the final picture at any moment. */
import { TableFx } from './table/TableFx';
import { CardMotion } from './table/CardMotion';
import { Forms } from './table/Forms';
import { Attacks } from './table/Attacks';
import type { GameEvent, Side, Snap, SnapUnit } from '../core/types';
import { Beats } from './table/Beats';
import Phaser from 'phaser';
import { isPainted, revealOf } from '../../tactics/presentation/choreo';
import { beatKeys } from '../../presentation/accents';
import { CARD } from '../content/cards';
import { formReveal, warmForms } from '../../ui/revealStore';
import { type CardQuad, LivingCard, cardImages, resetLooks } from './LivingCard';
import { Cinema } from './cinema';
import { lgStop } from './audio';
import type { DuelController, Stage } from './controller';
import { ALLEGIANCE_TINT as TINT, BOSSES, KITS, fxImages } from './kits';
import { MID, SH, SW, cardAt, feetAt, fieldAt } from './layout';
export type Point = { x: number; y: number };
/** the effect art a state draws: its blow and its arrival */
const stateFx = (def: string): string[] => {
  const c = CARD[def];
  if (BOSSES[def]) return [BOSSES[def].fx, BOSSES[def].ground];
  if (!c.hero || c.actor?.kind !== 'hero') return KITS[def] ? [KITS[def].fx] : [];
  const r = revealOf(c.hero, c.stage ?? 0);
  return [...(KITS[def] ? [KITS[def].fx] : []), r.burst, r.ground, ...accentFx(def)];
};
/** the hero's own Phase 03 elements for the beats a champion state plays (contact, heavy blow, cast, gathering, ground, finish) */
const accentFx = (def: string): string[] => {
  const c = CARD[def];
  return c?.hero ? beatKeys(c.hero, [c.stage ?? 0]) : [];
};

export class LegendsScene extends Phaser.Scene implements Stage {
  readonly fx = new TableFx(this);
  readonly motion = new CardMotion(this);
  readonly forms = new Forms(this);
  readonly attacks = new Attacks(this);
  private readonly beats = new Beats(this);
  readonly actors = new Map<number, LivingCard>();
  private loading: Promise<void> = Promise.resolve();
  private readonly pending = new Set<() => void>();
  skipping = false;
  dead = false;
  readonly cinema = new Cinema(this);
  live = 0;
  private fields!: Phaser.GameObjects.Graphics;
  fieldSnap: Snap | null = null;
  private clock = 0;
  /** one-off staging pieces that must vanish if a sequence is skipped */ readonly props = new Set<{ destroy(): void }>();
  /** figures that have stepped out of their cards */ readonly quads = new Set<CardQuad>();
  private point: Point | null = null;
  /** told whenever a side's champion stands awakened, so the table can take its colours */ onTable:
    | ((up: [string | null, string | null]) => void)
    | null = null;
  /** canvas pixels per stage unit */ res = 1;
  constructor(
    readonly ctl: DuelController,
    private readonly preloadCards: string[],
  ) {
    super({ key: 'LegendsDuel' });
    resetLooks();
  }
  create() {
    // Phaser's ADD scales what is already there by its alpha. This canvas is see-through, so overlapping lights erased each other everywhere but on top of a figure.
    if (this.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) this.renderer.blendModes[Phaser.BlendModes.ADD].func = [1, 1, 0, 1];
    this.res = this.scale.width / SW;
    this.cameras.main.setZoom(this.res).centerOn(SW / 2, SH / 2);
    const paint = (key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) return;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d')!);
      this.textures.addCanvas(key, c);
    };
    paint('lg-blank', 128, 128, x => {
      const r = x.createRadialGradient(64, 50, 4, 64, 64, 90);
      r.addColorStop(0, '#6a5cb0');
      r.addColorStop(1, '#0c0a1e');
      x.fillStyle = r;
      x.fillRect(0, 0, 128, 128);
    });
    // a comet: thin and clear at its tail, round and bright at its head
    paint('lg-streak', 256, 64, x => {
      const id = x.createImageData(256, 64);
      for (let j = 0; j < 64; j++)
        for (let i = 0; i < 256; i++) {
          const k = (i + 0.5) / 256,
            half = 3 + 25 * k ** 1.4,
            v = (j - 31.5) / half,
            end = Math.min(1, (1 - k) * 9);
          id.data.set([255, 255, 255, Math.round(255 * k ** 1.3 * end * Math.exp(-v * v * 2.6))], (j * 256 + i) * 4);
        }
      x.putImageData(id, 0, 0);
    });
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
    const a0 = feetAt(0, 2);
    this.heart = this.add
      .image(SW / 2, MID, 'lg-glow')
      .setTint(0xffc46a)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(0.5)
      .setAlpha(0.1);
    this.heart.setDisplaySize(420 * a0.scale, 150 * a0.scale);
    const track = (e: PointerEvent) => {
      const r = this.game.canvas?.getBoundingClientRect();
      this.point =
        r?.width && e.pointerType !== 'touch'
          ? { x: ((e.clientX - r.left) / r.width) * SW, y: ((e.clientY - r.top) / r.height) * SH }
          : null;
    };
    window.addEventListener('pointermove', track, { passive: true });
    const gone = () => {
      window.removeEventListener('pointermove', track);
      formReveal.clear();
      this.dead = true;
      this.flush();
      lgStop();
      this.ctl.detach(this);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, gone);
    this.events.once(Phaser.Scenes.Events.DESTROY, gone);
    for (const c of this.preloadCards) if (CARD[c].kind === 'champion') warmForms(CARD[c].hero!, true);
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
    for (const a of this.actors.values()) {
      a.update(dt, still, this.point);
      this.follow(a);
    }
    for (const q of this.quads) {
      q.clock += dt;
      q.life = still ? 0 : 1;
      q.draw();
    }
    if (!still && (this.fx.mote += dt) > 420) {
      this.fx.mote = 0;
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
        this.fx.fade(m, { y: m.y - 90, alpha: 0 }, 1800);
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

  private readonly followed = new Map<number, { key: string; el: HTMLElement }>();
  /** the numbers printed under a unit stay with its card, and wait out of sight while it is away from its place */
  private follow(a: LivingCard) {
    const dx = a.x - a.home.x,
      dy = a.y - a.home.y,
      here = !a.dead && a.gone === 0 && a.alpha > 0.9 && a.frame === 1 && a.size < 1.3 && Math.abs(a.yaw) < 0.9 && Math.hypot(dx, dy) < 34,
      key = here ? `${Math.round(dx * 2) / 2},${Math.round(dy * 2) / 2}` : 'away';
    const was = this.followed.get(a.iid);
    if (was?.key === key && was.el.isConnected) return;
    const el = this.game.canvas?.closest('.lg-stage')?.querySelector<HTMLElement>(`[data-iid="${a.iid}"]`);
    if (!el) return;
    this.followed.set(a.iid, { key, el });
    el.classList.toggle('away', !here);
    if (here) {
      el.style.setProperty('--mx', String(dx));
      el.style.setProperty('--my', String(dy));
    }
  }

  get gone() {
    return this.dead;
  }
  get reduced() {
    return this.ctl.settings.reduced;
  }
  /* ------------------------------------------------------------------ loading */
  /** Loads only what a revealed card needs, one request batch at a time. */
  need(def: string, side: Side, extraFx: string[] = []): Promise<void> {
    this.loading = this.loading
      .then(async () => {
        if (this.dead) return;
        const cards = cardImages(def, side).filter(([k]) => !this.textures.exists(k)),
          images = fxImages([...stateFx(def), ...extraFx]).filter(([k]) => !this.textures.exists(k));
        if (!cards.length && !images.length) return;
        await new Promise<void>(res => {
          for (const [key, url] of [...cards, ...images]) this.load.image(key, url);
          this.load.once(Phaser.Loader.Events.COMPLETE, () => res());
          this.load.start();
        });
        for (const [key] of images) if (!isPainted(key.slice('lg-fx-'.length).split('#')[0])) this.keyOut(key);
      })
      .catch(e => {
        console.warn('[legends] card art unavailable', def, e);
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
  async actor(u: { iid: number; def: string; owner: Side; slot: number }): Promise<LivingCard | null> {
    const same = (a?: LivingCard) => a && a.card === u.def && a.side === u.owner && a.slot === u.slot;
    const have = this.actors.get(u.iid);
    if (same(have)) return have!;
    await this.need(u.def, u.owner);
    if (this.dead) return null;
    const again = this.actors.get(u.iid);
    if (same(again)) return again!;
    again?.destroy();
    const a = new LivingCard(this, u.iid, u.def, u.owner, u.slot);
    this.actors.set(u.iid, a);
    this.followed.delete(u.iid);
    return a;
  }
  dress(a: LivingCard, u: SnapUnit) {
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
  get pace() {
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
    this.quads.clear();
    this.fronts = 0;
    this.stand();
  }
  private fronts = 0;
  /** While a cut-in or title banner is up, the canvas stands above the table's HTML numbers, so they sit behind it. */
  front(on: boolean) {
    this.fronts = Math.max(0, this.fronts + (on ? 1 : -1));
    this.stand();
  }
  /** while blows are thrown the page clears its arrows and outlines off the table */
  fighting(on: boolean) {
    this.game.canvas?.closest('.lg-stage')?.classList.toggle('fight', on);
  }
  private stand() {
    this.game.canvas?.parentElement?.classList.toggle('front', this.fronts > 0);
  }
  skip() {
    this.skipping = true;
    lgStop();
    formReveal.clear();
    for (const t of this.tweens?.getTweens() ?? []) t.complete();
    this.flush();
    this.sweepProps();
  }
  shake(power = 0.006, ms = 200) {
    if (!this.ctl.settings.reduced && !this.skipping) this.cameras.main.shake(ms, power);
  }
  /** Jumps straight to a position: used on attach, skip, instant speed and after every batch. */
  show(e: GameEvent, before: Snap): Promise<void> {
    return this.beats.show(e, before);
  }
  sync(snap: Snap) {
    this.fieldSnap = snap;
    this.fighting(false);
    this.motion.lift(snap);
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
        a.settle();
        const f = this.motion.stance(a, this.fieldSnap);
        a.y += f.y;
        a.size = f.size;
        a.lift = f.lift;
        a.busy = f.lift > 0;
      });
  }
  reset(snap: Snap) {
    this.gen++;
    this.skipping = false;
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.flush();
    this.sweepProps();
    formReveal.clear();
    for (const a of this.actors.values()) a.destroy();
    this.actors.clear();
    this.sync(snap);
  }
}
