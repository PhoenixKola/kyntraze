/** The living battlefield: a painted arena whose platform is the board, its carved tiles and light, units, effects and damage numbers. It owns no rules; React tells it what is on the board, and a Playback of core events drives combat. */
import { Replay } from './scene/Replay';
import { Growth } from './scene/Growth';
import { BoardArt } from './scene/BoardArt';
import { Plates } from './scene/Plates';
import { BASE_URL, formCol } from './scene/shared';
import Phaser from 'phaser';
import type { BEvent, BattleResult } from '../core/battle/shared';
import { UNIT, SUMMONS } from '../content/units';
import { foeUrl, famSheetKey, withGrowth, type ArtTables } from './art';
import { viewerLooks } from '../../bonds/cosmetic';
import { FAM_OF, FORM_COUNT, type FamId, type HeroId } from '../content/forms';
import type { ArenaId } from '../save/save';
import { Actor, DT, type ViewUnit } from './Actor';
import { FxLayer, type FxCtx } from './fx';
import { Playback } from './playback';
import { IdleBook } from './idle';
import { Projection, type Insets } from './project';
import { statsOf } from '../core/match';
import { formReveal } from '../../ui/revealStore';
import { ARENA_LOOK, FLOOR_ART, LAMPS, SCENE_ART, boardArt } from './arenaArt';
import { TEX, makeBoardTextures } from './boardTex';

/** how long the winners hop before they stand and breathe again, in ticks */
const CHEER = 80;
export interface Marks {
  selected: number;
  legal: readonly number[];
  illegal: readonly number[];
  hover: number;
  /** a relic is in hand: `legal` are the units that can wear it */ equip?: boolean;
  cursor: number /** how far the unit in hand or chosen can reach from a cell */;
  range?: { cell: number; r: number } | null;
}
/** a unit in the player's hand: where the pointer is (CSS pixels on the stage), hidden while it is over the interface */
export interface Held {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  gear?: readonly string[];
  x: number;
  y: number;
  hidden: boolean;
}
export interface SceneOpts {
  reducedEffects: boolean;
  reducedMotion: boolean;
  speed: 1 | 1.5 | 2 /** a shared fight that must keep the server's clock */;
  online?: boolean;
}
export class ConvScene extends Phaser.Scene {
  readonly replay = new Replay(this);
  readonly growth = new Growth(this);
  readonly boardArt = new BoardArt(this);
  readonly plates = new Plates(this);
  proj!: Projection;
  dpr = 1;
  cssW = 1;
  cssH = 1;
  actors = new Map<number, Actor>();
  marks: Marks = { selected: -1, legal: [], illegal: [], hover: -1, cursor: -1 };
  board!: Phaser.GameObjects.Graphics;
  lit!: Phaser.GameObjects.Graphics;
  fx!: FxLayer;
  private back!: Phaser.GameObjects.Image;
  private bg!: Phaser.GameObjects.Image;
  private floor!: Phaser.GameObjects.Image;
  private tiles!: Phaser.GameObjects.Image;
  private dusk!: Phaser.GameObjects.Rectangle;
  private vig!: Phaser.GameObjects.Image;
  lamps: Phaser.GameObjects.Image[] = [];
  /** the camera glides between the planning and the battle framing; 0 planning .. 1 battle light */ private cam: {
    from: Insets;
    to: Insets;
    k: number;
  } | null = null;
  private mood = 0;
  /** light running outward over the tiles from a cell, in sim ticks */ waves: {
    cell: number;
    t0: number;
    col: number;
    reach: number;
    a: number;
  }[] = [];
  heldUid = -1;
  private guest: Actor | null = null;
  private ghost!: Phaser.GameObjects.Sprite;
  freeze = 0;
  private closeUp: { x: number; y: number; ms: number } | null = null;
  /** weight on a blow: real ms left in which the whole board runs slower, and how slow */ private heavy = { ms: 0, rate: 1, gap: 0 };
  revealUntil = -1;
  holds = 0;
  motes: Phaser.GameObjects.Graphics | null = null;
  texts: Phaser.GameObjects.Text[] = [];
  labels: { t: Phaser.GameObjects.Text; t0: number; dur: number; uid: number; rise: number; agg?: string; sum?: number }[] = [];
  sprFx: {
    img: Phaser.GameObjects.Image;
    t0: number;
    dur: number;
    uid: number;
    part: 'feet' | 'chest' | 'head';
    w0: number;
    w1: number;
    dy0: number;
    dy1: number;
    a: number;
    spin: number;
    rot0: number;
    flat?: number;
  }[] = [];
  arena: ArenaId;
  private arenaWant: ArenaId;
  clock = 0;
  pb: Playback | null = null;
  base = 0;
  /** ticks since the last blow of a finished battle: the world keeps breathing behind the result */
  private rest = 0;
  readonly idles = new IdleBook(this);
  opts: SceneOpts = { reducedEffects: false, reducedMotion: false, speed: 1 };
  private onDone: ((r: BattleResult) => void) | null = null;
  private ready = false;
  private pending: (() => void)[] = [];
  /** QA/inspection: number of live effects, actors and the playback state */
  stats() {
    return {
      actors: this.actors.size,
      sprFx: this.sprFx.length,
      labels: this.labels.length,
      fx: this.fx?.count ?? 0,
      playing: !!this.pb && !this.pb.finished,
      t: this.pb?.t ?? 0,
      ready: this.ready,
    };
  }
  readonly art: ArtTables;
  private readonly famUrl: (foe: string, form: number) => string;
  constructor(
    art: ArtTables,
    private readonly defs: string[],
    arena: ArenaId = 'aether',
  ) {
    super('conv');
    this.arena = this.arenaWant = arena;
    const g = withGrowth(art, viewerLooks(Object.values(FAM_OF)));
    this.art = g.art;
    this.famUrl = g.famUrl;
  } // P02: viewer-local growth looks, read once per match

  preload() {
    this.loadArena(this.arenaWant);
    this.load.image('cv-tiles', boardArt('tiles'));
    this.load.spritesheet(TEX.relics, boardArt('relics'), { frameWidth: 48, frameHeight: 48 });
    const heroes = new Set(this.defs.map(d => UNIT[d].hero).filter(Boolean) as string[]),
      foes = new Set([...(this.defs.map(d => UNIT[d].foe).filter(Boolean) as string[]), ...Object.values(SUMMONS).map(x => x.foe!)]);
    for (const h of heroes)
      for (const set of this.art.forms[h])
        for (const c of Object.values(set))
          this.load.spritesheet(c!.key, c!.url, { frameWidth: c!.fw, frameHeight: c!.fh, endFrame: c!.frames - 1 });
    for (const f of foes) {
      const a = this.art.foes[f];
      this.load.spritesheet(`cv-foe-${f}`, f.startsWith('fam-') ? this.famUrl(f, 0) : foeUrl(f), {
        frameWidth: a.fw,
        frameHeight: a.fh,
        endFrame: a.count - 1,
      });
    }
    for (const f of foes)
      if (f.startsWith('fam-')) {
        const fam = f.slice(4) as FamId,
          hero = (Object.keys(FAM_OF) as HeroId[]).find(h => FAM_OF[h] === fam)!,
          a = this.art.foes[f];
        for (let st = 1; st < FORM_COUNT[hero]; st++)
          this.load.spritesheet(famSheetKey(f, st), this.famUrl(f, st), { frameWidth: a.fw, frameHeight: a.fh, endFrame: a.count - 1 });
        for (const kind of ['wrap', 'crest', 'flare'])
          this.load.image(`cv-fuse-${fam}-${kind}`, BASE_URL(`art/fam/fuse_${fam}_${kind}.webp`));
      }
  }
  create() {
    makeBoardTextures(this);
    const key = `cv-b-${this.arena}`,
      add = Phaser.BlendModes.ADD;
    this.back = this.add.image(0, 0, `${key}-back`).setDepth(0);
    this.bg = this.add.image(0, 0, key).setDepth(0.2).setOrigin(0.5, SCENE_ART.cy);
    this.dusk = this.add.rectangle(0, 0, 10, 10, 0x070414, 0).setDepth(0.6).setOrigin(0);
    this.vig = this.add.image(0, 0, TEX.vig).setDepth(0.7);
    this.floor = this.add.image(0, 0, `${key}-floor`).setDepth(0.8).setOrigin(0.5, FLOOR_ART.cy);
    this.tiles = this.add.image(0, 0, 'cv-tiles').setDepth(0.9).setOrigin(0.5, FLOOR_ART.cy);
    this.board = this.add.graphics().setDepth(1);
    this.lit = this.add.graphics().setDepth(1.1).setBlendMode(add);
    this.fx = new FxLayer(this);
    this.motes = this.add.graphics().setDepth(45).setBlendMode(add);
    this.lamps = LAMPS.map(() => this.add.image(0, 0, TEX.soft).setDepth(1.5).setBlendMode(add).setTint(ARENA_LOOK[this.arena].lamp));
    this.ghost = this.add.sprite(0, 0, 'cv-tiles').setDepth(9).setVisible(false);
    this.ready = true;
    this.layout();
    for (const f of this.pending) f();
    this.pending = [];
  }
  /* ---------------------------------------------------------------------------- API (React side) */
  /** calls back once the board and every figure can be drawn; returns the way to stop waiting */
  onReady(f: () => void) {
    this.whenReady(f);
    return () => {
      this.pending = this.pending.filter(x => x !== f);
    };
  }
  /** how much of the art has arrived, 0..1 */
  loaded() {
    return this.ready ? 1 : (this.load?.progress ?? 0);
  }
  private whenReady(f: () => void) {
    if (this.ready) f();
    else this.pending.push(f);
  }
  setView(cssW: number, cssH: number, dpr: number, insets: Insets, flip: boolean) {
    const to = { top: insets.top * dpr, bottom: insets.bottom * dpr, left: insets.left * dpr, right: insets.right * dpr },
      glide =
        !!this.proj &&
        this.ready &&
        !this.opts.reducedMotion &&
        cssW === this.cssW &&
        cssH === this.cssH &&
        dpr === this.dpr &&
        flip === this.proj.flip;
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    if (glide) {
      this.cam = { from: this.proj.insets, to, k: 0 };
      return;
    }
    this.cam = null;
    this.proj = new Projection({ w: cssW * dpr, h: cssH * dpr }, to, flip);
    this.whenReady(() => this.layout());
  }
  private loadArena(id: ArenaId) {
    for (const part of ['', '-floor', '-back'])
      if (!this.textures.exists(`cv-b-${id}${part}`)) this.load.image(`cv-b-${id}${part}`, boardArt(`${id}${part}`));
  }
  /** swaps the cosmetic arena; its pictures are fetched only when first chosen */
  setArena(id: ArenaId) {
    this.arenaWant = id;
    this.whenReady(() => {
      const key = `cv-b-${id}`,
        all = [key, `${key}-floor`, `${key}-back`],
        apply = () => {
          if (this.arenaWant !== id || !all.every(k => this.textures.exists(k))) return;
          this.arena = id;
          this.bg.setTexture(key);
          this.floor.setTexture(all[1]);
          this.back.setTexture(all[2]);
          for (const l of this.lamps) l.setTint(ARENA_LOOK[id].lamp);
          this.layout();
        };
      if (all.every(k => this.textures.exists(k))) {
        apply();
        return;
      }
      for (const k of all) this.load.once(`filecomplete-image-${k}`, apply);
      this.loadArena(id);
      if (!this.load.isLoading()) this.load.start();
    });
  }
  setOptions(o: SceneOpts) {
    this.opts = o;
    if (this.pb) this.pb.speed = o.speed;
  }
  setMarks(m: Marks) {
    this.marks = m;
  }
  /** puts a unit in the player's hand (null lets go); one from the bench has no place on the board yet, so it gets a body of its own */
  setHeld(h: Held | null) {
    this.whenReady(() => {
      const cur = this.actors.get(this.heldUid);
      if (!h) {
        if (cur) this.glide(cur);
        if (cur) cur.held = null;
        if (this.guest) this.guest.released = this.clock;
        this.heldUid = -1;
        return;
      }
      let a = this.actors.get(h.uid);
      if (!a) {
        if (this.guest && this.guest.u.uid !== h.uid) {
          this.guest.destroy();
          this.guest = null;
        }
        if (!this.guest) {
          const st = statsOf(h.def, h.rank);
          this.guest = new Actor(
            this,
            { uid: h.uid, def: h.def, rank: h.rank, side: 0, cell: 0, gear: h.gear },
            this.art,
            st.hp,
            st.hp,
            0,
            this.idles,
          );
        }
        a = this.guest;
        a.released = -1;
      }
      if (cur && cur !== a) cur.held = null;
      this.heldUid = h.uid;
      const x = h.x * this.dpr,
        y = h.y * this.dpr,
        was = a.held;
      a.held = { x, y, tilt: was ? Math.max(-0.3, Math.min(0.3, was.tilt + ((x - was.x) * 0.006) / this.dpr)) : 0, hidden: h.hidden };
    });
  }
  /** lets a body settle from where it is drawn now to where its cell is */
  private glide(a: Actor, cell = a.cell) {
    if (this.opts.reducedMotion || !this.proj || !a.spr.visible) {
      a.off = { x: 0, y: 0 };
      return;
    }
    const c = this.proj.cell(cell);
    a.off = { x: a.spr.x - c.x, y: a.spr.y - c.y };
    a.landing = true;
  }
  setHover(uid: number | null) {
    for (const a of this.actors.values()) a.hover = a.u.uid === uid;
  }
  /** the units shown while planning or arranging; existing actors are kept so their idle loops do not restart */
  setUnits(units: ViewUnit[], opts: { selected?: number | null; dim?: number } = {}) {
    this.whenReady(() => {
      const keep = new Set(units.map(u => u.uid));
      for (const [id, a] of this.actors)
        if (!keep.has(id)) {
          a.destroy();
          this.actors.delete(id);
        }
      for (const u of units) {
        let a = this.actors.get(u.uid);
        const st = statsOf(u.def, u.rank);
        if (!a && this.guest?.u.uid === u.uid) {
          a = this.guest;
          this.guest = null;
          this.actors.set(u.uid, a);
          a.held = null;
          this.glide(a, u.cell);
          a.cell = u.cell;
        }
        if (!a || a.u.rank !== u.rank || a.u.def !== u.def || (a.u.gear ?? []).join() !== (u.gear ?? []).join()) {
          a?.destroy();
          a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy, this.idles);
          this.actors.set(u.uid, a);
        } else {
          if (a.cell !== u.cell && !this.pb) this.glide(a, u.cell);
          a.u.cell = u.cell;
          a.preview = null;
        }
        if (a.def.familiar) a.famStage = u.stage ?? 0;
        else {
          a.stage = u.stage ?? 0;
          if (a.def.hero) this.growth.warmAccents(a.def.hero, [a.stage, a.stage + 1]);
        }
        a.xform = null;
        a.odUntil = a.odFrom = -1;
        if (a.def.hero) a.glowCol = formCol(a.def.hero, a.stage);
        a.fly = null;
        a.away = false;
        a.res = 0;
        a.bond = 0;
        a.cell = u.cell;
        a.pose = { kind: 'idle' };
        a.travel = null;
        a.swing = null;
        a.flashAt = -1e9;
        a.hp = a.max;
        a.alive = true;
        a.shield = 0;
        a.dim = opts.dim ?? 1;
        a.face = u.side === 0 ? 1 : -1;
        a.selected = opts.selected === u.uid;
        a.raised = a.selected ? 1 : 0;
      }
    });
  }
  clearUnits() {
    this.cheer = null;
    this.waves = [];
    this.freeze = 0;
    formReveal.clear();
    this.whenReady(() => {
      for (const a of this.actors.values()) a.destroy();
      this.actors.clear();
      this.fx.clear();
      this.sprFx.forEach(f => f.img.destroy());
      this.sprFx = [];
      this.pb = null;
      for (const l of this.labels) l.t.destroy();
      this.labels = [];
    });
  }
  /** screen position of a unit's feet in CSS pixels (for DOM overlays) */
  feet(uid: number): { x: number; y: number } | null {
    const a = this.actors.get(uid);
    if (!a || !this.proj) return null;
    const L = a.logical(this.clock),
      P = this.proj.at(L.x, L.y);
    return { x: P.x / this.dpr, y: P.y / this.dpr };
  }
  /** start playing a fought round; the roster given is what stands on the board at tick 0 */
  play(result: BattleResult, units: ViewUnit[], onDone: (r: BattleResult) => void) {
    this.whenReady(() => {
      this.clearUnits();
      this.holds = 0;
      this.revealUntil = -1;
      this.guest?.destroy();
      this.guest = null;
      this.heldUid = -1;
      this.fx.clear();
      this.actors.forEach(a => a.destroy());
      this.actors.clear();
      for (const u of units) {
        const st = statsOf(u.def, u.rank),
          a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy, this.idles);
        a.dim = u.side === 1 ? 0 : 1;
        this.actors.set(u.uid, a);
      }
      this.growth.warmForBattle(result, units);
      this.plates.markPairs();
      this.sprFx.forEach(f => f.img.destroy());
      this.sprFx = [];
      this.pb = new Playback(result);
      this.pb.speed = this.opts.speed;
      this.base = this.clock;
      this.rest = 0;
      for (const a of this.actors.values()) a.epoch = this.base;
      this.onDone = onDone;
    });
  }
  pause(on: boolean) {
    if (this.pb) this.pb.paused = on;
  }
  get paused() {
    return !!this.pb?.paused;
  }
  step() {
    if (this.pb) {
      this.pb.paused = true;
      this.consume(this.pb.step());
    }
  }
  skip() {
    this.freeze = 0;
    this.heavy.ms = 0;
    formReveal.clear();
    if (this.pb) this.consume(this.pb.settle());
  }
  /** join a battle already under way: catch up to `tick` without waiting */
  seek(tick: number) {
    if (this.pb) this.consume(this.pb.seek(tick));
  }
  setSpeed(s: 1 | 1.5 | 2) {
    this.opts = { ...this.opts, speed: s };
    if (this.pb) this.pb.speed = s;
  }
  private cheer: { side: 0 | 1; t0: number } | null = null;
  celebrate(side: 0 | 1 | null) {
    this.cheer = side === null ? null : { side, t0: this.now() };
  }
  get playing() {
    return !!this.pb && !this.pb.finished;
  }

  /* ---------------------------------------------------------------------------- layout */
  private layout() {
    if (!this.proj) return;
    const W = this.cssW * this.dpr,
      H = this.cssH * this.dpr,
      p = this.proj;
    this.back.setPosition(W / 2, H / 2).setScale(Math.max(W / this.back.width, H / this.back.height) * 1.02);
    this.dusk.setSize(W, H);
    this.vig.setPosition(W / 2, H / 2).setDisplaySize(W * 1.25, H * 1.35);
    this.bg.setPosition(p.cx, p.cy).setScale(p.cw / SCENE_ART.cw);
    for (const f of [this.floor, this.tiles]) f.setPosition(p.cx, p.cy).setScale(p.cw / FLOOR_ART.cw);
  }
  anchor: FxCtx['anchor'] = (uid, part) => {
    const a = this.actors.get(uid);
    if (!a || !this.proj) return null;
    const L = a.logical(this.now()),
      P = this.proj.at(L.x, L.y),
      cw = this.proj.cw,
      tall = a.tall * a.grow(this.now()),
      ht = (part === 'feet' ? 0 : part === 'chest' ? 0.5 * tall : tall) * cw * (P.s / cw);
    return { x: P.x, y: P.y - ht, s: P.s, h: ht };
  };
  private cellAt: FxCtx['cell'] = id => {
    if (!this.proj) return null;
    const c = this.proj.cell(id),
      L = this.proj.cw;
    return { x: c.x, y: c.y, s: L };
  };
  private now() {
    return this.pb ? this.base + this.pb.t + this.rest : this.clock;
  }

  /* ---------------------------------------------------------------------------- events */
  /** a blow that matters lands in slow motion; small ones keep a gap so a busy fight never stutters */
  weigh(ms: number, rate: number, shake: number) {
    if (this.opts.reducedMotion || !this.pb || this.pb.paused || (rate > 0.15 && this.heavy.ms > 0) || (ms < 200 && this.heavy.gap > 0))
      return;
    this.heavy = { ms, rate, gap: 900 };
    if (shake) this.cameras.main.shake(Math.min(260, ms), shake);
  }
  /** a trait has gained a step: light runs out from everyone who carries it */
  kindle(uids: number[], col: number) {
    this.whenReady(() => {
      const T = this.now();
      for (const uid of uids) {
        const a = this.actors.get(uid);
        if (!a) continue;
        a.flashAt = T;
        this.fx.ring(T, 16, uid, col, 1.1, 5);
        if (this.opts.reducedEffects || this.opts.reducedMotion) continue;
        this.fx.ring(T + 4, 18, uid, col, 1.5, 3);
        this.fx.burst(T, 16, uid, col, 12, 1.3);
        if (this.waves.length < 16) this.waves.push({ cell: a.cell, t0: T, col, reach: 1, a: 0.9 });
      }
    });
  }
  /** the blow that ends the round: the camera leans in on it for a moment */
  lean(uid: number) {
    const at = this.anchor(uid, 'chest');
    if (at && !this.opts.reducedMotion && !this.pb?.paused) this.closeUp = { x: at.x, y: at.y, ms: 0 };
  }
  private drawCloseUp(ms: number) {
    const s = this.closeUp;
    if (!s) return;
    s.ms += ms;
    const ease = (k: number) => k * k * (3 - 2 * k),
      k = s.ms < 180 ? ease(s.ms / 180) : s.ms < 700 ? 1 : ease(Math.max(0, 1 - (s.ms - 700) / 420)),
      zoom = 1 + 0.22 * k,
      cam = this.cameras.main,
      room = 1 - 1 / zoom;
    // never past the edge of the painted world
    cam.setZoom(zoom).setScroll((s.x - cam.width / 2) * room, (s.y - cam.height / 2) * room);
    if (s.ms > 1120) this.closeUp = null;
  }
  private consume(evs: BEvent[]) {
    for (const e of evs) this.replay.apply(e);
  }

  /* ---------------------------------------------------------------------------- frame */
  update(_: number, deltaMs: number) {
    if (!this.proj || !this.ready) return;
    const real = Math.min(100, deltaMs),
      h = this.heavy;
    h.gap -= real;
    const dt = h.ms > 0 && !this.pb?.paused ? real * h.rate : real;
    h.ms -= real;
    this.drawCloseUp(real);
    this.clock += dt / 1000 / DT;
    if (this.cam) {
      const c = this.cam,
        e = (k: number) => k * k * (3 - 2 * k);
      c.k = Math.min(1, c.k + dt / 620);
      const q = e(c.k),
        mix = (n: keyof Insets) => c.from[n] + (c.to[n] - c.from[n]) * q;
      this.proj = new Projection(
        this.proj.size,
        { top: mix('top'), bottom: mix('bottom'), left: mix('left'), right: mix('right') },
        this.proj.flip,
      );
      this.layout();
      if (c.k >= 1) this.cam = null;
    }
    this.mood += ((this.pb ? 1 : 0) - this.mood) * (this.opts.reducedMotion ? 1 : 1 - Math.exp(-dt / 260));
    this.dusk.setFillStyle(0x070414, 0.1 + 0.26 * this.mood);
    this.vig.setAlpha(0.6 + 0.3 * this.mood);
    this.tiles.setAlpha(1 - 0.5 * this.mood);
    if (!this.pb) this.arrange(dt);
    if (this.freeze > 0) {
      if (!this.pb?.paused) this.freeze -= dt;
    } else if (this.pb?.finished && !this.onDone) this.rest += dt / 1000 / DT;
    else if (this.pb) {
      const evs = this.pb.advance(dt);
      for (const a of this.actors.values()) this.replay.settle(a, this.base + this.pb.t);
      this.consume(evs);
      if (this.pb.finished && this.onDone) {
        const f = this.onDone,
          r = this.pb.result;
        this.onDone = null;
        f(r);
      }
    }
    const T = this.now(),
      reduced = this.opts.reducedMotion;
    for (const a of this.actors.values()) {
      this.replay.settle(a, T);
      // the far side drops in over the battle's first 450 ms of sim time (9 ticks), so a seek or replay draws it the same
      if (this.pb && a.u.side === 1 && a.dim < 1) {
        a.dim = Math.min(1, (T - this.base) / 9);
        a.raised = (1 - a.dim) * 5;
      } else if (!this.pb) a.raised = a.selected ? 1.0 + (reduced ? 0 : 0.35 * Math.sin(T * 0.3)) : a.hover ? 0.5 : 0;
      if (this.cheer && a.alive && a.u.side === this.cheer.side)
        a.raised = reduced ? 0 : Math.abs(Math.sin((T - this.cheer.t0) * 0.32)) * 2.2 * Math.max(0, 1 - (T - this.cheer.t0) / CHEER);
      a.draw(T, this.proj, this.dpr, this.opts.reducedEffects || reduced);
    }
    this.idles.work();
    this.plates.placeBars(dt, T);
    this.drawSprFx(T);
    this.boardArt.drawBoard(T);
    this.fx.update(T, { anchor: this.anchor, cell: this.cellAt, dpr: this.dpr, reduced: this.opts.reducedEffects });
    this.boardArt.drawAmbient(T);
    this.plates.drawLabels(T);
  }
  /** planning motion on the real clock: bodies settle into cells, the unit in hand leans, the unit it would swap with shows where it would go */
  private arrange(dt: number) {
    const p = this.proj,
      hand = this.actors.get(this.heldUid) ?? (this.heldUid >= 0 ? this.guest : null),
      at = this.marks.hover,
      ok = !!hand && !hand.held?.hidden && at >= 0 && (this.marks.legal.includes(at) || at === hand.cell),
      q = Math.exp(-dt / 55),
      calm = this.opts.reducedMotion;
    if (this.guest && this.guest.released >= 0 && this.clock - this.guest.released > 5) {
      this.guest.destroy();
      this.guest = null;
    }
    if (this.guest) this.guest.draw(this.clock, p, this.dpr, true);
    for (const a of this.actors.values()) {
      if (a.held) a.held.tilt *= Math.exp(-dt / 90);
      if (a.off.x || a.off.y) {
        a.off.x *= q;
        a.off.y *= q;
        if (Math.hypot(a.off.x, a.off.y) < 1.5 * this.dpr) {
          a.off = { x: 0, y: 0 };
          if (a.landing && a.u.side === 0)
            this.waves.push({ cell: a.cell, t0: this.clock, col: ARENA_LOOK[this.arena].tile, reach: 1, a: 0.5 });
          a.landing = false;
        }
      }
      const swap = ok && a !== hand && a.u.side === 0 && a.cell === at,
        home = this.actors.has(this.heldUid) ? hand!.cell : -1;
      if (swap && home >= 0 && !a.preview) a.preview = { cell: home, k: 0 };
      if (a.preview) {
        a.preview.k = Math.max(0, Math.min(1, a.preview.k + (swap ? 1 : -1) * (calm ? 1 : dt / 170)));
        if (!swap && a.preview.k <= 0) a.preview = null;
      }
      if (a.u.side === 0) {
        const want = swap && home < 0 ? 0.45 : 1;
        if (this.heldUid >= 0 || a.dim < 1) a.dim += (want - a.dim) * (1 - q);
      }
    }
    if ((ok && hand && at !== hand.cell) || (ok && hand === this.guest)) {
      const c = p.cell(at),
        h = hand!.spr,
        k = c.s / 1.1 / p.cell(Math.max(0, hand!.cell)).s;
      this.ghost
        .setTexture(h.texture.key, h.frame.name)
        .setOrigin(h.originX, h.originY)
        .setFlipX(h.flipX)
        .setScale(h.scaleX * k, h.scaleY * k)
        .setPosition(c.x, c.y)
        .setAlpha(0.42)
        .setVisible(true);
    } else this.ghost.setVisible(false);
  }
  private drawSprFx(T: number) {
    for (let i = this.sprFx.length - 1; i >= 0; i--) {
      const f = this.sprFx[i],
        k = (T - f.t0) / f.dur;
      if (k >= 1) {
        f.img.destroy();
        this.sprFx.splice(i, 1);
        continue;
      }
      const A = this.anchor(f.uid, f.part);
      if (!A || k < 0) {
        f.img.setVisible(false);
        continue;
      }
      const e = 1 - (1 - k) ** 3,
        w = (f.w0 + (f.w1 - f.w0) * e) * A.s,
        dy = (f.dy0 + (f.dy1 - f.dy0) * e) * A.s;
      f.img
        .setVisible(true)
        .setPosition(A.x, A.y + dy)
        .setScale(w / f.img.width, (w / f.img.width) * (f.flat ?? 1))
        .setAlpha(f.a * Math.min(1, k * 8) * (1 - k) ** 1.2)
        .setRotation(f.spin * k * (this.opts.reducedMotion ? 0 : 1))
        .setOrigin(0.5, f.part === 'feet' ? (f.flat && f.flat < 1 ? 0.5 : 0.96) : 0.5);
    }
  }
  /** the world is only rebuilt by React remount; this releases everything on teardown */
  shutdown() {
    formReveal.clear();
    this.guest?.destroy();
    this.guest = null;
    for (const a of this.actors.values()) a.destroy();
    this.actors.clear();
    this.fx?.clear();
    this.sprFx.forEach(f => f.img.destroy());
    this.sprFx = [];
    this.labels = [];
    this.pb = null;
    this.onDone = null;
  }
}
