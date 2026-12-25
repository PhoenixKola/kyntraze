/** The living battlefield: a painted arena whose platform is the board, its carved tiles and light, units, effects and damage numbers. It owns no rules; React tells it what is on the board, and a Playback of core events drives combat. */
import { UI_FONT } from '../../ui/fonts';
import Phaser from 'phaser';
import type { BEvent, BattleResult } from '../core/battle';
import { UNIT, SUMMONS, defOf, type Family } from '../content/units';
import { artBase, foeUrl, famSheetKey, withGrowth, type ArtTables } from './art';
import { viewerLooks } from '../../bonds/cosmetic';
import { ARRIVE_TICKS, FAM_OF, FORM_ABILITY, FORM_COUNT, HERO_FORMS, OVERDRIVE, type FamId, type HeroId } from '../content/forms';
import { famPalette } from '../../content/familiars';
import { lightKey } from '../../game/render/vexTint';
import { cvSfx } from './audio';
import type { ArenaId } from '../save/save';
import { Actor, DT, type ViewUnit } from './Actor';
import { FxLayer, type FxCtx } from './fx';
import { Playback } from './playback';
import { Projection, type Insets } from './project';
import { statsOf } from '../core/match';
import { distance, neighbors } from '../core/hex';
import { formReveal, warmForms, type RevealMode } from '../../ui/revealStore';
import { formIdOf, fusionIdOf, type PaintedId } from '../../presentation/forms/forms';
import { ARENA_LOOK, FLOOR_ART, LAMPS, SCENE_ART, boardArt } from './arenaArt';
import { TEX, makeBoardTextures } from './boardTex';
import { accentLook, beatKeys, coreKey, coreUrl, type Beat } from '../../presentation/accents';

export interface Marks {
  selected: number;
  legal: readonly number[];
  illegal: readonly number[];
  hover: number;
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
export const BASE_URL = (p: string) => `${artBase}${p}`;
const TINT: Record<Family, number> = {
  strike: 0xffe2a0,
  spin: 0xff5a3c,
  dash: 0xb56bff,
  bolt: 0x6fd8ff,
  volley: 0xffe08a,
  burst: 0xffa23c,
  shield: 0xffe08a,
  heal: 0x9dffb4,
  root: 0x7fe6ff,
  knock: 0xffa23c,
  summon: 0xb48cff,
  energize: 0xd8ffb0,
  expose: 0xff6a8a,
  zone: 0xff8a3c,
  brand: 0xff7a2e,
};
const HERO_COL: Record<string, number> = { kai: 0xffb347, ren: 0xff5a3c, sora: 0x7fd8ff, vex: 0xb56bff, astra: 0xe0b24a };
const FORM_COL: Record<string, number[]> = {
  kai: [0x6fd8ff, 0xffb347, 0xffd12a, 0xdfe8f2],
  ren: [0xff6a3a, 0xff3a2a, 0xc8793a],
  sora: [0x35c2ff, 0x5a8cff, 0xf6c8e2],
  vex: [0x8a7be8, 0xa06af0, 0x8a929e],
  astra: [0xe0b24a, 0x7fe0d6, 0xffc94a],
};
/** a recruit without its own colours wears its companion's registry palette */
const heroCol = (h: string) => HERO_COL[h] ?? famPalette(h, 0).accent,
  formCol = (h: string, f: number) => FORM_COL[h]?.[f] ?? HERO_COL[h] ?? famPalette(h, f).accent;
const STATUS: Record<string, number> = {
  root: 0x7fe6ff,
  slow: 0x6fa8ff,
  stun: 0xc9a5ff,
  expose: 0xff6a8a,
  mark: 0xb56bff,
  brand: 0xff7a2e,
};
const BOLT = (id: string): number => TINT[defOf(id).ability.family === 'bolt' ? 'bolt' : 'volley'];

type Pt = { x: number; y: number };
type LooseG = Phaser.GameObjects.Graphics & {
  fillPoints(p: Pt[], close?: boolean): LooseG;
  strokePoints(p: Pt[], close?: boolean): LooseG;
};
export class ConvScene extends Phaser.Scene {
  private proj!: Projection;
  private dpr = 1;
  private cssW = 1;
  private cssH = 1;
  private actors = new Map<number, Actor>();
  private marks: Marks = { selected: -1, legal: [], illegal: [], hover: -1, cursor: -1 };
  private board!: Phaser.GameObjects.Graphics;
  private lit!: Phaser.GameObjects.Graphics;
  private fx!: FxLayer;
  private back!: Phaser.GameObjects.Image;
  private bg!: Phaser.GameObjects.Image;
  private floor!: Phaser.GameObjects.Image;
  private tiles!: Phaser.GameObjects.Image;
  private dusk!: Phaser.GameObjects.Rectangle;
  private vig!: Phaser.GameObjects.Image;
  private lamps: Phaser.GameObjects.Image[] = [];
  /** the camera glides between the planning and the battle framing; 0 planning .. 1 battle light */ private cam: {
    from: Insets;
    to: Insets;
    k: number;
  } | null = null;
  private mood = 0;
  /** light running outward over the tiles from a cell, in sim ticks */ private waves: {
    cell: number;
    t0: number;
    col: number;
    reach: number;
    a: number;
  }[] = [];
  private heldUid = -1;
  private guest: Actor | null = null;
  private ghost!: Phaser.GameObjects.Sprite;
  private freeze = 0;
  private revealUntil = -1;
  private holds = 0;
  private motes: Phaser.GameObjects.Graphics | null = null;
  private texts: Phaser.GameObjects.Text[] = [];
  private labels: { t: Phaser.GameObjects.Text; t0: number; dur: number; uid: number; rise: number; agg?: string; sum?: number }[] = [];
  private sprFx: {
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
  private arena: ArenaId;
  private arenaWant: ArenaId;
  private clock = 0;
  private pb: Playback | null = null;
  private base = 0;
  private opts: SceneOpts = { reducedEffects: false, reducedMotion: false, speed: 1 };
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
  private readonly art: ArtTables;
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
          this.guest = new Actor(this, { uid: h.uid, def: h.def, rank: h.rank, side: 0, cell: 0, gear: h.gear }, this.art, st.hp, st.hp, 0);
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
          a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy);
          this.actors.set(u.uid, a);
        } else {
          if (a.cell !== u.cell && !this.pb) this.glide(a, u.cell);
          a.u.cell = u.cell;
          a.preview = null;
        }
        if (a.def.familiar) a.famStage = u.stage ?? 0;
        else {
          a.stage = u.stage ?? 0;
          if (a.def.hero) this.warmAccents(a.def.hero, [a.stage, a.stage + 1]);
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
          a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy);
        a.dim = u.side === 1 ? 0 : 1;
        this.actors.set(u.uid, a);
      }
      this.warmForBattle(result, units);
      this.markPairs();
      this.sprFx.forEach(f => f.img.destroy());
      this.sprFx = [];
      this.pb = new Playback(result);
      this.pb.speed = this.opts.speed;
      this.base = this.clock;
      for (const a of this.actors.values()) a.epoch = this.base;
      this.onDone = onDone;
    });
  }
  private markPairs() {
    for (const f of this.actors.values()) {
      if (!f.def.familiar) continue;
      f.paired = [...this.actors.values()].some(
        h => h.def.hero && h.u.side === f.u.side && `fam-${FAM_OF[h.def.hero as HeroId]}` === f.def.foe,
      );
    }
  }
  /** the familiar matched to a hero on its side */
  private famOf(h: Actor): Actor | undefined {
    if (!h.def.hero) return undefined;
    const key = `fam-${FAM_OF[h.def.hero as HeroId]}`;
    for (const f of this.actors.values()) if (f.def.familiar && f.u.side === h.u.side && f.def.foe === key) return f;
    return undefined;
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
  private anchor: FxCtx['anchor'] = (uid, part) => {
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
    return this.pb ? this.base + this.pb.t : this.clock;
  }

  /* ---------------------------------------------------------------------------- events */
  private consume(evs: BEvent[]) {
    for (const e of evs) this.apply(e);
  }
  private text(msg: string, uid: number, color: string, t0: number, dur = 18, size = 1, rise = 1, agg?: string, sum?: number, suffix = '') {
    if (agg) {
      const l = this.labels.find(x => x.uid === uid && x.agg === agg && t0 - x.t0 < 10 && t0 >= x.t0);
      if (l) {
        l.sum = (l.sum ?? 0) + (sum ?? 0);
        l.t.setText(`${l.sum}${suffix}`);
        l.t0 = t0;
        return;
      }
    }
    let tx = this.texts.pop();
    if (!tx) tx = this.add.text(0, 0, '', { fontFamily: UI_FONT, fontStyle: '800' }).setOrigin(0.5).setDepth(60);
    tx.setText(msg + suffix)
      .setColor(color)
      .setFontSize(Math.round(Math.max(14, Math.min(26, (this.proj.cw / this.dpr) * 0.165)) * size * this.dpr))
      .setStroke('#05060c', Math.round(4 * this.dpr))
      .setVisible(true)
      .setAlpha(1);
    this.labels.push({ t: tx, t0, dur, uid, rise, agg, sum });
  }
  private apply(e: BEvent) {
    const T = this.base + e.tick,
      a = this.actors.get(e.actor),
      tg = this.actors.get(e.target),
      ev = this.pb!.result.events,
      reduced = this.opts.reducedEffects;
    const faceTo = (x: Actor | undefined, y: Actor | undefined) => {
      if (!x || !y) return;
      const ax = x.logical(T).x,
        bx = y.logical(T).x;
      if (Math.abs(ax - bx) > 0.05) x.face = bx >= ax ? 1 : -1;
    };
    switch (e.kind) {
      case 'spawn':
        if (a) {
          a.hp = e.hp;
          a.energy = e.energy;
        }
        break;
      case 'move':
        if (a) {
          a.cell = e.from;
          a.setPose({ kind: 'move', t0: T, dur: e.dur, from: e.from, to: e.to });
          const f = this.faceCells(e.from, e.to);
          if (f) a.face = f;
        }
        break;
      case 'attack':
        if (a) {
          faceTo(a, tg);
          a.setPose({ kind: 'attack', t0: T, dur: e.dur });
          a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: false };
          if (tg && a.range() > 1 && !reduced) {
            this.fx.bolt(T + e.dur * 0.5, e.dur * 0.5, a.u.uid, tg.u.uid, BOLT(a.def.id), 0.9);
          }
        }
        break;
      case 'cast':
        if (a) {
          faceTo(a, tg);
          const ab = FORM_ABILITY[e.ability] ?? a.def.ability;
          a.setPose({ kind: 'cast', t0: T, dur: e.dur });
          a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: true };
          a.energy = 0;
          if (a.def.hero) this.text(ab.name.toUpperCase(), a.u.uid, '#ffe9b0', T, 26, 0.72, 1);
          const at = e.tick + e.dur,
            fam = ab.family,
            hits = ev.filter(x => x.tick === at && x.actor === e.actor && (x.kind === 'hit' || x.kind === 'heal' || x.kind === 'shield')),
            c = TINT[fam],
            t1 = this.base + at;
          const first = hits[0] ? hits[0].target : e.target;
          if (a.def.hero && !reduced) {
            const h = a.def.hero;
            this.accent(h, a.stage, 'gather', e.actor, T, Math.max(6, e.dur), 'chest', 1.8, 0.5, 0.8);
            this.accent(h, a.stage, 'cast', e.actor, t1 - 1, 8, 'chest', 0.6, 1.1);
            if (first !== e.actor && fam !== 'heal' && fam !== 'shield' && fam !== 'energize')
              this.accent(h, a.stage, 'ground', first, t1, 14, 'feet', 0.8, 1.9, 0.85);
          }
          if (!reduced)
            switch (fam) {
              case 'strike':
              case 'knock':
              case 'burst':
                for (const h of hits) this.fx.shock(t1, 10, h.target, c, h.target === first ? 1.1 : 0.7);
                break;
              case 'spin':
                this.fx.cyclone(t1 - 2, 14, e.actor, c);
                break;
              case 'bolt':
                this.fx.beam(t1, 9, e.actor, e.target, c);
                break;
              case 'volley':
                hits.forEach((h, i) => this.fx.bolt(t1 - 2 + i, 5, e.actor, h.target, c, 1.1));
                break;
              case 'root':
                this.fx.swirl(t1 - 2, 16, first, c, 0.8);
                break;
              case 'expose':
                this.fx.rift(t1 - 4, 18, first, c);
                break;
              case 'summon':
                this.fx.halo(t1, 16, e.actor, c);
                break;
              case 'energize':
                for (const h of ev.filter(x => x.tick === at && x.actor === e.actor && x.kind === 'energy'))
                  this.fx.ring(t1, 14, h.target, c, 0.7, 3, 'chest');
                break;
              case 'heal':
                for (const h of hits) this.fx.rise(t1, 24, h.target, c);
                break;
              case 'brand':
                this.fx.rift(t1 - 2, 16, first, c);
                break;
              case 'dash':
              case 'shield':
              case 'zone':
                break;
            }
        }
        break;
      case 'hit':
        if (tg) {
          if (e.hp < tg.hp) tg.lose(T, tg.hp);
          tg.hp = e.hp;
          tg.energy = e.energy;
          tg.shield = Math.max(0, tg.shield - e.absorbed);
          {
            const A = a && this.anchor(a.u.uid, 'chest'),
              B = this.anchor(tg.u.uid, 'chest'),
              dir: 1 | -1 = A && B && A.x > B.x ? -1 : 1,
              weight = (e.amount / Math.max(1, tg.max)) * 4;
            tg.struck(
              T,
              e.amount > 0 ? Math.min(1, 0.25 + weight) : 0.1,
              dir,
              e.absorbed > 0 && e.amount === 0 ? 0xffe08a : e.ability ? 0xffe0b0 : 0xffffff,
            );
          }
          if (a?.def.hero && !reduced)
            this.accent(
              a.def.hero,
              a.stage,
              e.ability ? 'heavy' : 'contact',
              tg.u.uid,
              T,
              e.ability ? 12 : 8,
              'chest',
              e.ability ? 0.7 : 0.55,
              e.ability ? 1.5 : 1.0,
            );
          const arc = a?.def.type === 'arcane';
          if (e.ability) this.text(String(e.amount), tg.u.uid, '#ffd27a', T, 22, 1.3);
          else if (e.amount > 0) this.text(String(e.amount), tg.u.uid, arc ? '#d9b8ff' : '#fff4e0', T, 18, 0.74, 1, 'b', e.amount);
          if (!reduced) {
            this.fx.burst(T, 8, tg.u.uid, arc ? 0xb48cff : 0xffe2a0, e.ability ? 10 : 6, e.ability ? 1.3 : 0.9);
          }
          if (tg.alive && !tg.acting(T) && e.hp > 0) tg.setPose({ kind: 'hurt', t0: T });
        }
        break;
      case 'miss':
        if (a) this.text('MISS', e.actor, '#9fb0c4', T, 14, 0.62);
        break;
      case 'heal':
        if (tg) {
          tg.hp = e.hp;
          this.text(`+${e.amount}`, tg.u.uid, '#9dffb4', T, 22, 0.8, 1, 'h', e.amount);
        }
        break;
      case 'shield':
        if (tg) {
          if (e.amount >= 0) {
            tg.shield += e.amount;
            this.fx.dome(T, 22, tg.u.uid, 0xffe08a);
          } else tg.shield = Math.max(0, tg.shield + e.amount);
        }
        break;
      case 'stun':
        if (tg) {
          tg.stunUntil = T + e.dur;
          tg.status.stun = T + e.dur;
        }
        break;
      case 'status':
        if (tg) {
          const st = STATUS[e.ability];
          if (e.ability === 'brand' && !reduced) {
            this.fx.shock(T + e.dur, 12, tg.u.uid, TINT.brand, 1.5);
            this.fx.burst(T + e.dur, 10, tg.u.uid, 0xffd2a0, 12, 1.5);
          }
          if (st) {
            tg.status[e.ability] = T + e.dur;
            if (e.ability === 'stun') tg.stunUntil = T + e.dur;
            if (!reduced) this.fx.ring(T, 12, tg.u.uid, st, 0.6, 3, 'chest');
          }
        }
        break;
      case 'energy':
        if (tg) tg.energy = e.energy;
        break;
      case 'dash':
        if (a) {
          faceTo(a, tg);
          a.cell = e.from;
          a.setPose({ kind: 'move', t0: T, dur: 3, from: e.from, to: e.to });
          if (!reduced) this.fx.burst(T, 8, a.u.uid, TINT.dash, 6, 1.1);
        }
        break;
      case 'knock':
        if (tg) {
          tg.cell = e.from;
          tg.setPose({ kind: 'move', t0: T, dur: 4, from: e.from, to: e.to });
          if (!reduced) this.fx.ring(T, 10, tg.u.uid, TINT.knock, 0.6, 3);
        }
        break;
      case 'zone':
        if (!reduced || true) this.fx.zone(T, e.dur, e.cell, e.amount, a ? TINT.zone : TINT.zone);
        break;
      case 'summon':
        {
          const own = this.actors.get(e.target),
            d = defOf(e.ability);
          if (own && !this.actors.has(e.actor)) {
            const u: ViewUnit = { uid: e.actor, def: d.id, rank: 1, side: own.u.side, cell: e.cell },
              n = new Actor(this, u, this.art, e.hp, e.amount, d.energy);
            n.dim = 1;
            n.face = own.face;
            n.born = T;
            n.epoch = this.base;
            this.actors.set(e.actor, n);
            this.fx.halo(T, 14, e.actor, TINT.summon);
          }
        }
        break;
      case 'expire':
        if (a) {
          a.alive = false;
          a.hp = 0;
          a.setPose({ kind: 'dead', t0: T });
          if (!reduced) this.fx.burst(T, 10, a.u.uid, TINT.summon, 6, 1);
        }
        break;
      case 'interrupt':
        if (a && a.alive) {
          a.setPose({ kind: 'idle' });
          a.swing = null;
        }
        break;
      case 'form':
        if (a) this.onForm(a, e, T);
        break;
      case 'charge':
        if (a) {
          a.res = e.amount;
          const f = this.actors.get(e.target);
          if (f) {
            const was = f.bond;
            f.bond = e.dur;
            a.bond = e.dur;
            f.paired = true;
            if (f.bond >= 100 && was < 100 && !reduced) {
              this.fx.ring(T, 14, f.u.uid, heroCol(a.def.hero!), 0.8, 3, 'chest');
              this.wave(f, T, 1, heroCol(a.def.hero!), 0.6);
            }
          }
        }
        break;
      case 'merge':
        if (a && tg) this.onMerge(a, tg, e, T);
        break;
      case 'reform':
        if (a) this.onReform(a, e, T);
        break;
      case 'death':
        if (a) {
          a.alive = false;
          a.odUntil = -1;
          a.hp = 0;
          a.setPose({ kind: 'dead', t0: T });
          this.fx.burst(T, 14, a.u.uid, 0xffffff, 10, 1.6);
        }
        break;
      case 'end':
        break;
    }
  }
  /** a hero crosses a form threshold: the core already changed its stats; this shows the awakening on the same tick */
  private onForm(a: Actor, e: BEvent, T: number) {
    const h = a.def.hero as HeroId,
      to = e.amount,
      instant = e.dur === 0,
      reduced = this.opts.reducedEffects;
    a.stage = to;
    a.max = e.to;
    a.hp = e.hp;
    a.famStage = Math.min(to, FORM_COUNT[h] - 1);
    a.glowCol = formCol(h, to);
    const f = this.famOf(a);
    if (f) f.famStage = a.famStage;
    if (instant) return;
    a.xform = { t0: T, dur: e.dur };
    a.setPose({ kind: 'idle' });
    const col = formCol(h, to);
    a.glowCol = col;
    this.wave(a, T, 3, col, 0.9);
    if (!(a.u.side === 0 && this.reveal(a, formIdOf(h, HERO_FORMS[h][to].stage), T, 'slim', 1050)))
      this.text(HERO_FORMS[h][to].name.toUpperCase(), a.u.uid, '#ffffff', T, 40, 0.95, 1);
    if (this.live(T)) cvSfx('transform');
    if (!reduced) {
      this.fx.halo(T, 18, a.u.uid, col);
      this.fx.ring(T + 2, 16, a.u.uid, col, 1.1, 4);
      this.fx.burst(T, 14, a.u.uid, col, 14, 1.4);
      this.fx.rise(T, 22, a.u.uid, col);
      this.accent(h, to, 'ground', a.u.uid, T, 22, 'feet', 1.0, 2.4);
      this.accent(h, to, 'finish', a.u.uid, T + 3, 18, 'chest', 0.8, 1.9, 0.8);
    }
    a.flashAt = T;
  }
  private wave(a: Actor, t0: number, reach: number, col: number, power: number) {
    if (this.waves.length < 16) this.waves.push({ cell: a.cell, t0, col, reach, a: power });
  }
  /** the painting of a form of one of the player's heroes; an awakening never cuts off a fusion or another painting still on screen */
  private reveal(who: Actor, id: PaintedId | null, T: number, mode: RevealMode, ms: number, first = false): boolean {
    if (!id || !this.live(T) || (!first && this.clock < this.revealUntil)) return false;
    this.revealUntil = this.clock + ms / 50 + 6;
    const host = this.game.canvas.closest<HTMLElement>('.cv-stage');
    if (host) host.dataset.band = this.proj.cell(who.cell).y < this.proj.cy ? 'low' : 'high';
    formReveal.show(id, mode, this.opts.reducedMotion || this.opts.reducedEffects, ms);
    return true;
  }
  private sprite(
    kind: 'wrap' | 'crest' | 'flare',
    fam: FamId,
    hero: HeroId,
    stage: number,
    o: {
      uid: number;
      t0: number;
      dur: number;
      part?: 'feet' | 'chest' | 'head';
      w0: number;
      w1: number;
      dy0?: number;
      dy1?: number;
      a?: number;
      spin?: number;
    },
  ) {
    const base = `cv-fuse-${fam}-${kind}`;
    if (!this.textures.exists(base) || this.sprFx.length > 24) return;
    const pal = famPalette(hero, stage);
    const img = this.add
      .image(0, 0, lightKey(this, base))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(kind === 'crest' ? pal.accent : pal.edge)
      .setDepth(kind === 'flare' ? 9.6 : 41)
      .setVisible(false);
    this.sprFx.push({
      img,
      t0: o.t0,
      dur: o.dur,
      uid: o.uid,
      part: o.part ?? 'chest',
      w0: o.w0,
      w1: o.w1,
      dy0: o.dy0 ?? 0,
      dy1: o.dy1 ?? 0,
      a: o.a ?? 0.9,
      spin: o.spin ?? 0,
      rot0: 0,
    });
  }
  /** the familiar flies into its hero and the Overdrive begins; each species has its own cinematic, and the rest of the board keeps fighting */
  private onMerge(f: Actor, h: Actor, e: BEvent, T: number) {
    const hero = h.def.hero as HeroId,
      fam = FAM_OF[hero],
      reduced = this.opts.reducedEffects,
      stage = h.stage,
      col = heroCol(hero),
      pal = famPalette(hero, stage);
    f.fly = { t0: T, dur: ARRIVE_TICKS, from: f.cell, to: h.cell, out: false };
    f.bond = 0;
    h.bond = 0;
    h.odUntil = T + e.dur;
    h.odFrom = T + ARRIVE_TICKS;
    h.glowCol = col;
    h.flashAt = T;
    if (this.live(T)) cvSfx('overdrive');
    const at = T + ARRIVE_TICKS,
      solo = !this.opts.online;
    this.wave(h, at, 5, col, 1);
    if (h.u.side === 0 && this.reveal(h, fusionIdOf(hero), T, solo ? 'band' : 'slim', 1150, true)) {
      if (solo && this.holds++ < 3) this.freeze = 1000;
    } else this.text(OVERDRIVE[hero].name.toUpperCase(), h.u.uid, '#ffe9b0', at, 50, 1.05, 1);
    if (reduced) return;
    this.fx.tether(T, ARRIVE_TICKS + 4, f.u.uid, h.u.uid, pal.accent, 1.4);
    const W = { dragon: [2.6, 1.0], fox: [2.4, 0.9], phoenix: [2.8, 1.1], guardian: [2.2, 0.8] }[fam as 'dragon'] ?? [2.4, 1.0];
    this.sprite('wrap', fam, hero, stage, {
      uid: h.u.uid,
      t0: at,
      dur: 14,
      w0: W[0],
      w1: 0.7,
      a: 0.9,
      spin: fam === 'fox' ? 5 : fam === 'dragon' ? 3 : 0,
    });
    this.sprite(
      'crest',
      fam,
      hero,
      stage,
      fam === 'phoenix'
        ? { uid: h.u.uid, t0: at, dur: 22, part: 'head', w0: 0.8, w1: 3.2, dy0: 0.2, dy1: -0.9 }
        : fam === 'dragon'
          ? { uid: h.u.uid, t0: at - 2, dur: 24, part: 'head', w0: 1.2, w1: 2.8, dy0: -1.6, dy1: 0.2 }
          : { uid: h.u.uid, t0: at, dur: 20, w0: 1.0, w1: 2.4 },
    );
    this.sprite('flare', fam, hero, stage, { uid: h.u.uid, t0: at, dur: 16, part: 'feet', w0: 1.0, w1: 2.4, a: 0.85 });
    switch (fam) {
      case 'dragon':
        this.fx.shock(at, 14, h.u.uid, pal.edge, 1.7);
        this.fx.halo(at, 22, h.u.uid, col);
        break;
      case 'fox':
        this.fx.tails(at - 2, 28, h.u.uid, pal.accent);
        this.fx.cyclone(at, 16, h.u.uid, col);
        break;
      case 'phoenix':
        this.fx.plume(at, 30, h.u.uid, pal.accent);
        this.fx.rise(at, 26, h.u.uid, pal.edge);
        break;
      case 'guardian':
        this.fx.rune(at - 4, 26, h.u.uid, pal.accent);
        this.fx.rift(at, 18, h.u.uid, col);
        break;
    }
    this.fx.burst(at, 12, h.u.uid, pal.edge, 14, 1.6);
  }
  private onReform(f: Actor, e: BEvent, T: number) {
    const h = this.actors.get(e.target),
      reduced = this.opts.reducedEffects;
    if (e.ability === 'absent') {
      f.away = true;
      f.fly = null;
      this.text('STAYS OUT', h?.u.uid ?? f.u.uid, '#c9d6ee', T, 36, 0.8);
      return;
    }
    const from = h?.cell ?? e.cell;
    f.away = false;
    f.cell = e.cell;
    f.fly = { t0: T, dur: ARRIVE_TICKS, from, to: e.cell, out: true };
    if (h && h.alive) h.odUntil = Math.min(h.odUntil, T);
    if (this.live(T)) cvSfx('call');
    if (!reduced) {
      this.fx.halo(T, 16, f.u.uid, h ? heroCol(h.def.hero!) : 0xffffff);
      this.fx.ring(T, 14, f.u.uid, 0xffffff, 0.8, 3);
    }
    if (e.ability === 'eject') this.text('EJECTED', f.u.uid, '#ffc2b0', T, 28, 0.8);
  }
  /** each hero line's own Phase 03 elements, fetched for exactly the heroes and forms on the board (and the next form each may reach);
   *  a battle also warms every form its own log awakens to before playback reaches it. Small files; playback never waits on them. */
  private readonly warmed = new Set<string>();
  private warmAccents(hero: string, stages: number[]) {
    const max = (FORM_COUNT[hero as HeroId] ?? 1) - 1,
      want = beatKeys(
        hero,
        stages.filter(s => s >= 0 && s <= max),
      ).filter(k => !this.warmed.has(k));
    if (!want.length) return;
    for (const k of want) {
      this.warmed.add(k);
      if (!this.textures.exists(`cv-${k}`)) this.load.image(`cv-${k}`, BASE_URL(coreUrl(k)));
    }
    if (!this.load.isLoading()) this.load.start();
  }
  private warmForBattle(result: BattleResult, units: ViewUnit[]) {
    for (const u of units) {
      const h = UNIT[u.def].hero;
      if (h && !UNIT[u.def].familiar) this.warmAccents(h, [u.stage ?? 0]);
    }
    for (const e of result.events)
      if (e.kind === 'form') {
        const u = units.find(x => x.uid === e.actor),
          h = u && UNIT[u.def].hero;
        if (h) this.warmAccents(h, [e.amount]);
        if (h && u.side === 0) warmForms(h, true);
      }
  }
  /** a hero line's own element on a beat, riding a unit (Kai sparks, Ren claws, Sora shards, Vex cuts, Astra blades) */
  private accent(
    hero: string,
    stage: number,
    beat: Beat,
    uid: number,
    t0: number,
    dur: number,
    part: 'feet' | 'chest' | 'head',
    w0: number,
    w1: number,
    a = 0.9,
  ) {
    if (this.opts.reducedEffects || this.sprFx.length > 40) return;
    const l = accentLook(hero, beat),
      ck = l && coreKey(hero, stage, l.name);
    if (!l || !ck) return;
    const key = `cv-${ck}`;
    if (!this.textures.exists(key)) return;
    const img = this.add
      .image(0, 0, key)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(l.flat ? 9.6 : 41)
      .setVisible(false);
    this.sprFx.push({
      img,
      t0,
      dur,
      uid,
      part: l.flat ? 'feet' : part,
      w0,
      w1,
      dy0: 0,
      dy1: 0,
      a,
      spin: 0,
      rot0: 0,
      flat: l.flat ? 0.5 : 1,
    });
  }
  private faceCells(a: number, b: number): 1 | -1 | 0 {
    const cA = this.proj.cell(a),
      cB = this.proj.cell(b);
    return Math.abs(cA.x - cB.x) < 0.5 ? 0 : cB.x > cA.x ? 1 : -1;
  }

  /* ---------------------------------------------------------------------------- frame */
  update(_: number, deltaMs: number) {
    if (!this.proj || !this.ready) return;
    const dt = Math.min(100, deltaMs);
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
    } else if (this.pb) {
      const evs = this.pb.advance(dt);
      for (const a of this.actors.values()) this.settle(a, this.base + this.pb.t);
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
      this.settle(a, T);
      // the far side drops in over the battle's first 450 ms of sim time (9 ticks), so a seek or replay draws it the same
      if (this.pb && a.u.side === 1 && a.dim < 1) {
        a.dim = Math.min(1, (T - this.base) / 9);
        a.raised = (1 - a.dim) * 5;
      } else if (!this.pb) a.raised = a.selected ? 1.0 + (reduced ? 0 : 0.35 * Math.sin(T * 0.3)) : a.hover ? 0.5 : 0;
      if (this.cheer && a.alive && a.u.side === this.cheer.side)
        a.raised = reduced ? 0 : Math.abs(Math.sin((T - this.cheer.t0) * 0.32)) * 2.2;
      a.draw(T, this.proj, this.dpr, this.opts.reducedEffects || reduced);
    }
    this.placeBars(dt, T);
    this.drawSprFx(T);
    this.drawBoard(T);
    this.fx.update(T, { anchor: this.anchor, cell: this.cellAt, dpr: this.dpr, reduced: this.opts.reducedEffects });
    this.drawAmbient(T);
    this.drawLabels(T);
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
  /** health bars never cover each other: from the front row back, each takes the nearest free height, and eases there */
  private placeBars(dt: number, T: number) {
    const list = [...this.actors.values()].filter(a => a.bar).sort((a, b) => b.bar!.y - a.bar!.y || a.u.uid - b.u.uid),
      gap = 3 * this.dpr,
      top = this.proj.insets.top + gap,
      put: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const a of list) {
      const b = a.bar!,
        half = b.w / 2 + b.bh * 1.6,
        x0 = b.x - half,
        x1 = b.x + half,
        near = put.filter(q => q.x0 < x1 && x0 < q.x1),
        free = (y: number) => y >= top && !near.some(q => y < q.y1 + gap && q.y0 < y + b.h + gap);
      let y = Math.max(top, b.y);
      if (!free(y)) {
        let best = Infinity;
        for (const q of near)
          for (const c of [q.y0 - b.h - gap * 1.01, q.y1 + gap * 1.01])
            if (free(c) && Math.abs(c - b.y) < best) {
              best = Math.abs(c - b.y);
              y = c;
            }
      }
      put.push({ x0, x1, y0: y, y1: y + b.h });
      const want = y - b.y;
      a.barDy = Math.abs(want - a.barDy) > this.proj.cw * 2 ? want : a.barDy + (want - a.barDy) * (1 - Math.exp(-dt / 70));
    }
    for (const a of this.actors.values()) a.drawBar(T, this.dpr);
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
  /** an event the clock reached just now, not one a seek or reconnect is catching up on: only these make a sound */
  private live(T: number) {
    return !this.pb || this.base + this.pb.t - T < 8;
  }
  private settle(a: Actor, T: number) {
    const tr = a.travel;
    if (tr && T >= tr.t0 + tr.dur) {
      a.cell = tr.to;
      a.travel = null;
      if (a.pose.kind === 'move') a.setPose({ kind: 'idle' });
    }
  }
  private drawLabels(T: number) {
    const slot = new Map<number, number>(),
      order = new Map<unknown, number>();
    for (const l of this.labels) {
      const k = (T - l.t0) / l.dur;
      if (k < 0 || k >= 1) continue;
      const n = slot.get(l.uid) ?? 0;
      order.set(l, n);
      slot.set(l.uid, n + 1);
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i],
        k = (T - l.t0) / l.dur;
      if (k >= 1) {
        l.t.setVisible(false);
        this.texts.push(l.t);
        this.labels.splice(i, 1);
        continue;
      }
      const A = this.anchor(l.uid, 'head');
      if (!A) {
        l.t.setVisible(false);
        continue;
      }
      if (k < 0) {
        l.t.setVisible(false);
        continue;
      }
      const cw = this.proj.cw,
        n = Math.min(3, order.get(l) ?? 0),
        rise = this.opts.reducedMotion ? 0 : (1 - (1 - k) ** 2) * cw * 0.42 * l.rise,
        side = l.agg ? ((((l.uid * 7 + Math.round(l.t0) * 3) % 10) / 10 - 0.5) * 0.7 + (n % 2 ? 0.2 : -0.2)) * cw : 0,
        pop = this.opts.reducedMotion ? 1 : 1 + 0.45 * Math.max(0, 1 - k * 7);
      l.t
        .setVisible(true)
        .setScale(pop)
        .setPosition(A.x + side, (l.agg ? A.y + A.h * 0.3 : A.y - cw * 0.34 - n * cw * 0.2) - rise)
        .setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
    // P04: names and status words from neighbouring units no longer print on top of each other: in the order they appeared, a later word steps up
    // until it clears the earlier ones (damage numbers keep their place). Positions follow sim time, so replay and seek lay them out the same.
    const words = this.labels.filter(l => !l.agg && l.t.visible).sort((p, q) => p.t0 - q.t0 || p.uid - q.uid),
      placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const l of words) {
      const w = l.t.width,
        h = l.t.height,
        x0 = l.t.x - w / 2,
        x1 = l.t.x + w / 2;
      let y = l.t.y;
      for (let n = 0; n < 8; n++) {
        const hit = placed.find(b => x0 < b.x1 && b.x0 < x1 && y - h / 2 < b.y1 && b.y0 < y + h / 2);
        if (!hit) break;
        y = hit.y0 - h / 2 - 2 * this.dpr;
      }
      l.t.setY(y);
      placed.push({ x0, x1, y0: y - h / 2, y1: y + h / 2 });
    }
  }
  private drawAmbient(T: number) {
    const W = this.cssW * this.dpr,
      H = this.cssH * this.dpr,
      reduced = this.opts.reducedMotion;
    this.lamps.forEach((l, i) => {
      const [x, y, r] = LAMPS[i],
        f = reduced ? 1 : 1 + 0.07 * Math.sin(T * 0.45 + i * 1.9) + 0.04 * Math.sin(T * 1.3 + i);
      l.setPosition(this.proj.cx + x * this.proj.cw, this.proj.cy + y * this.proj.cw)
        .setDisplaySize(this.proj.cw * r * 3.2 * f, this.proj.cw * r * 3.2 * f)
        .setAlpha(0.34 * f);
    });
    const m = this.motes!;
    m.clear();
    if (this.opts.reducedEffects || reduced) return;
    if (this.arena === 'aether') this.ambientAether(m, T, W, H);
    else this.ambientArena(m, T, W, H);
  }
  private ambientAether(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    for (let i = 0; i < 26; i++) {
      const ph = (i * 0.6180339) % 1,
        kk = (T * 0.0035 + ph) % 1,
        x = ((ph * 977) % 1) * W + Math.sin(T * 0.01 + i) * 16 * this.dpr,
        y = H * 0.9 - kk * H * 0.7;
      m.fillStyle(i % 3 === 0 ? 0x7fe6ff : 0xffd98a, 0.35 * Math.sin(kk * Math.PI)).fillCircle(x, y, (1 + (i % 3) * 0.7) * this.dpr);
    }
  }
  private ambientArena(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    const d = this.dpr,
      a = this.arena,
      top = this.proj.insets.top;
    if (a === 'gloam') {
      for (let i = 0; i < 22; i++) {
        const ph = (i * 0.618) % 1,
          k = (T * 0.0026 + ph) % 1,
          x = (k * 1.1 - 0.05) * W,
          y = top + (((ph * 613) % 1) * 0.7 + 0.05) * (H - top) + Math.sin(T * 0.02 + i) * 8 * d;
        m.fillStyle(i % 4 ? 0x59f0e0 : 0x9fc8ff, 0.4 * Math.sin(k * Math.PI)).fillCircle(x, y, (1.2 + (i % 3) * 0.8) * d);
      }
      for (let i = 0; i < 3; i++) {
        const ang = T * 0.006 * (i % 2 ? -1 : 1) + i * 2.1,
          x = W * (0.5 + 0.34 * Math.cos(ang)),
          y = top + (H - top) * 0.2 + Math.sin(ang) * (H - top) * 0.06;
        m.fillStyle(0x59f0e0, 0.1).fillCircle(x, y, 26 * d);
        m.fillStyle(0xe8ffff, 0.55).fillCircle(x, y, 3 * d);
      }
    } else if (a === 'ashen') {
      for (let i = 0; i < 34; i++) {
        const ph = (i * 0.754) % 1,
          k = (T * 0.0032 * (0.7 + (i % 3) * 0.25) + ph) % 1,
          x = ((ph * 811) % 1) * W + Math.sin(T * 0.012 + i) * 22 * d,
          y = top * 0.4 + k * (H * 0.95);
        m.fillStyle(i % 5 === 0 ? 0xff9a4a : 0xc8bdb4, 0.5 * Math.sin(k * Math.PI)).fillRect(
          x,
          y,
          (1.4 + (i % 3)) * d,
          (1.4 + (i % 2)) * d,
        );
      }
      for (let i = 0; i < 10; i++) {
        const ph = (i * 0.37) % 1,
          k = (T * 0.005 + ph) % 1,
          x = ((ph * 523) % 1) * W,
          y = H * 0.95 - k * H * 0.6;
        m.fillStyle(0xff7a2e, 0.7 * Math.sin(k * Math.PI)).fillCircle(x, y, 1.6 * d);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const k = (T * 0.0045 + i / 3) % 1,
          cx = W / 2,
          cy = H * 0.72,
          r = (0.15 + k * 0.62) * W * 0.5;
        m.lineStyle(2 * d, i % 2 ? 0xc9a5ff : 0xe6f0ff, 0.5 * (1 - k) * Math.min(1, k * 5)).strokeEllipse(cx, cy, r * 2, r * 0.42);
      }
      for (let i = 0; i < 18; i++) {
        const ph = (i * 0.618) % 1,
          ang = T * 0.003 + ph * 6.283,
          x = W * (0.5 + 0.46 * Math.cos(ang) * (0.5 + ph * 0.5)),
          y = top + (H - top) * (0.3 + 0.2 * Math.sin(ang * 1.3 + i));
        m.fillStyle(i % 2 ? 0xe6f0ff : 0xb48cff, 0.45).fillCircle(x, y, (1 + (i % 3) * 0.6) * d);
      }
    }
  }
  /** the outline around a group of cells: only the edges that face out of it */
  private contour(g: LooseG, set: ReadonlySet<number>, width: number, col: number, a: number) {
    g.lineStyle(width, col, a);
    for (const id of set) {
      const k = this.proj.corners(id, 0.99),
        c = this.proj.cell(id),
        inn = neighbors(id)
          .filter(n => set.has(n))
          .map(n => this.proj.cell(n));
      for (let i = 0; i < 6; i++) {
        const p = k[i],
          q = k[(i + 1) % 6],
          mx = (p.x + q.x) / 2,
          my = (p.y + q.y) / 2;
        if (inn.some(n => Math.hypot((n.x + c.x) / 2 - mx, (n.y + c.y) / 2 - my) < this.proj.cw * 0.2)) continue;
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
    }
  }
  private drawBoard(T: number) {
    const g = this.board as unknown as LooseG,
      l = this.lit as unknown as LooseG,
      p = this.proj,
      d = this.dpr,
      tile = ARENA_LOOK[this.arena].tile,
      calm = this.opts.reducedMotion,
      m = this.marks;
    g.clear();
    l.clear();
    const glow = (id: number, col: number, a: number) => {
      l.fillStyle(col, 0.3 * a).fillPoints(p.corners(id, 0.93), true);
      l.fillStyle(col, 0.22 * a).fillPoints(p.corners(id, 0.66), true);
      l.lineStyle(7 * d, col, 0.2 * a).strokePoints(p.corners(id, 0.95), true);
      l.lineStyle(2.4 * d, col, 0.95 * a).strokePoints(p.corners(id, 0.93), true);
    };
    if (!this.pb) {
      if (m.legal.length) {
        const pulse = calm ? 1 : 0.85 + 0.15 * Math.sin(T * 0.22),
          set = new Set(m.legal);
        for (const id of set) {
          l.fillStyle(tile, 0.1 * pulse).fillPoints(p.corners(id, 0.93), true);
          l.lineStyle(1.2 * d, tile, 0.34 * pulse).strokePoints(p.corners(id, 0.93), true);
        }
        if (m.selected >= 0) set.add(m.selected);
        this.contour(l, set, 6 * d, tile, 0.16 * pulse);
        this.contour(l, set, 2 * d, tile, 0.8 * pulse);
      }
      if (m.range) {
        const { cell, r } = m.range,
          set = new Set<number>();
        for (let id = 0; id < 56; id++) if (distance(id, cell) <= r) set.add(id);
        this.contour(l, set, 5 * d, 0x8fd0ff, 0.16);
        this.contour(l, set, 1.8 * d, 0xbfe4ff, 0.75);
      }
      for (const f of this.actors.values()) if (f.def.familiar) this.bondLine(l, f, T);
      if (m.hover >= 0) {
        if (m.legal.includes(m.hover) && this.heldUid >= 0) glow(m.hover, tile, 1);
        else {
          l.fillStyle(0xffffff, 0.12).fillPoints(p.corners(m.hover, 0.93), true);
          l.lineStyle(2 * d, 0xffffff, 0.7).strokePoints(p.corners(m.hover, 0.93), true);
        }
      }
      if (m.selected >= 0) glow(m.selected, 0xffd98a, this.heldUid >= 0 ? 0.5 : 1);
      for (const id of m.illegal) {
        const k = p.corners(id, 0.93),
          c = p.cell(id),
          r = p.cw * 0.16;
        g.fillStyle(0xb8241c, 0.34).fillPoints(k, true);
        g.lineStyle(2.4 * d, 0xff8a7a, 1).strokePoints(k, true);
        g.lineBetween(c.x - r, c.y - r * 0.65, c.x + r, c.y + r * 0.65);
        g.lineBetween(c.x - r, c.y + r * 0.65, c.x + r, c.y - r * 0.65);
      }
      if (m.cursor >= 0) {
        g.lineStyle(5 * d, 0x05060c, 0.9).strokePoints(p.corners(m.cursor, 0.95), true);
        g.lineStyle(2.6 * d, 0xffffff, 1).strokePoints(p.corners(m.cursor, 0.95), true);
      }
    }
    for (const a of this.actors.values())
      if (a.alive && a.odFrom >= 0 && T >= a.odFrom && T < a.odUntil) {
        const pu = calm ? 0.7 : 0.7 + 0.3 * Math.sin(T * 0.4);
        for (const id of [a.cell, ...neighbors(a.cell)]) {
          const mid = id === a.cell;
          g.fillStyle(a.glowCol, (mid ? 0.4 : 0.2) * pu).fillPoints(p.corners(id, 0.93), true);
          l.fillStyle(a.glowCol, (mid ? 0.4 : 0.17) * pu).fillPoints(p.corners(id, 0.93), true);
          l.lineStyle((mid ? 2.4 : 1.4) * d, a.glowCol, (mid ? 0.9 : 0.45) * pu).strokePoints(p.corners(id, 0.93), true);
        }
      }
    const paint = (id: number, col: number, a: number) => {
      g.fillStyle(col, 0.66 * a).fillPoints(p.corners(id, 0.93), true);
      glow(id, col, a);
    };
    this.waves = this.waves.filter(w => T < w.t0 + w.reach * 2.2 + 14);
    for (const w of this.waves)
      for (let id = 0; id < 56; id++) {
        const q = distance(id, w.cell);
        if (q > w.reach) continue;
        const k = (T - w.t0 - q * 2.2) / 13;
        if (k <= 0 || k >= 1) continue;
        paint(id, w.col, w.a * (calm ? 0.6 : 1) * (1 - k) ** 1.4 * Math.min(1, k * 7) * (1 - q / (w.reach + 1.5)));
      }
  }
  /** a familiar and its hero on the same side: a curved thread of light on the floor with beads running to the hero */
  private bondLine(l: LooseG, f: Actor, T: number) {
    const h = [...this.actors.values()].find(
      x => x.def.hero && x.u.side === f.u.side && `fam-${FAM_OF[x.def.hero as HeroId]}` === f.def.foe,
    );
    if (!h || f.held || h.held) return;
    const a = this.proj.cell(f.cell),
      b = this.proj.cell(h.cell),
      d = this.dpr,
      col = heroCol(h.def.hero!),
      mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.22,
      my = (a.y + b.y) / 2 + this.proj.cw * 0.16,
      at = (q: number) => {
        const u = 1 - q;
        return { x: u * u * a.x + 2 * u * q * mx + q * q * b.x, y: u * u * a.y + 2 * u * q * my + q * q * b.y };
      },
      line = Array.from({ length: 19 }, (_, i) => at(i / 18));
    l.lineStyle(8 * d, col, 0.14).strokePoints(line, false);
    l.lineStyle(2 * d, col, 0.8).strokePoints(line, false);
    for (let i = 0; i < 4; i++) {
      const q = at(this.opts.reducedMotion ? (i + 0.5) / 4 : (T * 0.012 + i / 4) % 1);
      l.fillStyle(0xffffff, 0.9).fillCircle(q.x, q.y, 2.6 * d);
      l.fillStyle(col, 0.3).fillCircle(q.x, q.y, 6 * d);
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
