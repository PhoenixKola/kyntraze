/** One hologram: a real hero, familiar or foe sheet standing above its card, with a projected pedestal, light cone, edge glow and a travelling scan band. An Overdrive champion wears its great beast behind it. It only draws. */
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { animFolder } from '../../characters/resolve';
import { MANTLE, fxFiles, isPainted } from '../../tactics/presentation/choreo';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { CARD } from '../content/cards';
import { ANIM_FRAMES, ANIM_RANGES, CREATURE_ANIMS } from '../content/creatureAnims';
import { OWN_ART_TABLE } from '../content/ownArt';
import type { Side } from '../core/types';
import { KITS } from './kits';
import { TEAM, feetAt } from './layout';
import { growthSheet, viewerLooks } from '../../bonds/cosmetic';
import type { BondStage } from '../../bonds/model';

export const HERO_CLIPS = ['Idle', 'Run', 'BasicPunch', 'Hurt', 'Death', 'Beam', 'Sphere', 'Transform', 'Victory'] as const;
export interface Clip { key: string; frames: number; fps: number; ox: number; oy: number; impact: number }
interface Manifest { frame_width: number; frame_height: number; origin_px: [number, number]; animations: Record<string, { sheet: string; frames: number; fps: number; loop: boolean; events?: Record<string, number>; frame_width?: number; frame_height?: number; origin_px?: [number, number] }> }
type Sheet = [key: string, url: string, w: number, h: number, end: number];
/** the familiar sheets: frame size and body centre; drawn width and how high above its card each one rides */
const FAM = {
  dragon: { fw: 256, fh: 256, px: 126, py: 122, w: 112, hover: 46 }, fox: { fw: 256, fh: 256, px: 120, py: 128, w: 108, hover: 26 },
  phoenix: { fw: 256, fh: 192, px: 141, py: 92, w: 128, hover: 62 }, guardian: { fw: 256, fh: 256, px: 136, py: 116, w: 112, hover: 46 }, orvath: { fw: 256, fh: 256, px: 131, py: 128, w: 128, hover: 54 },
} as const;
const FAM_FRAMES = { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], windup: 8, strike: 9, hurt: 11 } as const;
/** a unit authored after B64 ships one painted render (its own file, one frame): the shared single-frame description */
const OWN_ART = { fw: 512, fh: 512, count: 1, ox: 0.5, oy: 0.93, scale: 1, hpTop: 400, w: 300, hover: false, frames: { idle: 0, walk: [0], windup: 0, strike: 0, hurt: 0, death: [0] } } as unknown as (typeof FOE_ART)[string];
const foeArtOf = (art: string) => FOE_ART[art] ?? (OWN_ART_TABLE[art] as (typeof FOE_ART)[string] | undefined) ?? OWN_ART;
/** a hero authored after the Kai-family rigs names her clips for Rush: the table asks for the Kai names and falls back to these */
const CLIP_ALIAS: Record<string, string[]> = { BasicPunch: ['Strike'], Beam: ['CastE'], Sphere: ['CastR', 'CastQ'] };
const clipSets = new Map<string, Record<string, Clip>>();
const heroDir = (side: Side) => (side === 0 ? 'east' : 'west');
const famKey = (art: string, stage: BondStage = 1) => (stage > 1 ? `lg-fam-${art}-s${stage}` : `lg-fam-${art}`);
/** P02: this device's chosen companion looks, read once per duel (resetFamLooks) and never per frame. Viewer-local: the card, its rules, id and stats are
 *  unchanged and the opponent sees their own preference; the hologram keeps its Stage I drawn width so the board reads the same. */
let looks: Record<string, BondStage> | null = null;
export const resetFamLooks = () => { looks = null; };
const famLook = (art: string) => { looks ??= viewerLooks(Object.keys(FAM)); return looks[art] ?? 1; };
/** the familiar sheet a hologram draws: the chosen growth body, or the original Stage I sheet */
const famSheet = (art: keyof typeof FAM) => { const g = growthSheet(art, famLook(art), 0), f = FAM[art]; return g ? { key: famKey(art, g.stage), url: `${ASSET_BASE}${g.path}`, fw: g.fw, fh: g.fh, px: g.px, py: g.py, w: f.w, hover: f.hover } : { key: famKey(art), url: `${ASSET_BASE}art/fam/${art}_f0.webp`, ...f }; };
const animKey = (art: string) => `lg-anim-${art}`;
/** how the new creature loops play: frames per second and whether they repeat */
const LOOPS = { idle: [8, -1], cast: [16, 0], recoil: [14, 0] } as const;
const artOf = (def: string) => { const c = CARD[def]; return animFolder(c.hero!, c.stage ?? 0, 'legends'); };

/** The effect images a state keeps around itself (its Overdrive beast). */
export function mantleKeys(def: string): string[] { const c = CARD[def]; return c.kind === 'overdrive' ? (MANTLE[c.hero!]?.[c.stage!] ?? []).map(p => p[0]) : []; }
/** [texture key, url] for every image behind a list of effect keys. */
export const fxImages = (keys: string[]): [string, string][] => keys.flatMap(k => fxFiles(k).map(([key, path]) => [`lg-fx-${key}`, `${ASSET_BASE}${path}`] as [string, string]));
export const fxFrames = (key: string) => fxFiles(key).map(([k]) => `lg-fx-${k}`);

/** The sheets a card's hologram needs on a side (hero manifests are read first). */
export async function sheetsFor(def: string, side: Side): Promise<Sheet[]> {
  const a = CARD[def].actor; if (!a) return [];
  if (a.kind === 'foe') {
    const f = foeArtOf(a.art), n = CREATURE_ANIMS[a.art], out: Sheet[] = [[`lg-foe-${a.art}`, a.own ? `${ASSET_BASE}art/legends/foe/${a.art}.webp` : `${ASSET_BASE}art/tactics/foe/${a.art}.webp`, f.fw, f.fh, f.count - 1]];
    if (n) out.push([animKey(a.art), `${ASSET_BASE}art/legends/anim/${a.art}.webp`, n.fw, n.fh, ANIM_FRAMES - 1]);
    return out;
  }
  if (a.kind === 'familiar') { const f = famSheet(a.art); return [[f.key, f.url, f.fw, f.fh, 11]]; }
  const art = artOf(def), set = `${art}-${heroDir(side)}`, base = `${ASSET_BASE}art/${art}/${heroDir(side)}/`, m = (await (await fetch(`${base}manifest.json`)).json()) as Manifest, clips = clipSets.get(set) ?? {}, out: Sheet[] = [];
  for (const name of new Set<string>([...HERO_CLIPS, KITS[def]?.clip ?? 'BasicPunch'])) {
    const c = m.animations[name] ?? (CLIP_ALIAS[name] ?? []).map(n => m.animations[n]).find(Boolean); if (!c) continue; const w = c.frame_width ?? m.frame_width, h = c.frame_height ?? m.frame_height, o = c.origin_px ?? m.origin_px, key = `lg-${set}-${name}`;
    clips[name] = { key, frames: c.frames, fps: c.fps, ox: o[0] / w, oy: o[1] / h, impact: c.events?.impact ?? c.events?.release ?? Math.floor(c.frames * 0.45) };
    out.push([key, `${base}${c.sheet}`, w, h, c.frames - 1]);
  }
  clipSets.set(set, clips); return out;
}

/** the beast is drawn at this share of its battle-stage size, large enough to rise above its champion */
const MANTLE_SIZE = 0.84;
interface Piece { im: Phaser.GameObjects.Image; frames: string[]; dx: number; dy: number; scale: number; i: number }
const HALO = [0xc08a50, 0x7f78d0] as const;
/** added to every pixel of a ready figure */
const SHADOW_LIFT = 0x08080e;
export class Actor {
  /** playback tempo of the table (set by the scene): hero clips run at this fraction of their authored speed so they match the scene's waits */ static tempo = 1;
  readonly spr: Phaser.GameObjects.Sprite;
  private readonly rim: (Phaser.GameObjects.Sprite & { dx: number; dy: number })[];
  private readonly scan: Phaser.GameObjects.Sprite;
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly cone: Phaser.GameObjects.Image;
  /** a pool of light behind the figure and a brighter copy over it, so dark clothes never sink into the dark table */
  private readonly halo: Phaser.GameObjects.Image;
  private readonly lit: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly mantle: Piece[] = [];
  home: { x: number; y: number; scale: number };
  readonly hero: boolean;
  readonly familiar: boolean;
  readonly ranged: boolean;
  private art: string;
  private flip: boolean;
  /** which way it faces now; it turns toward whatever it strikes and turns home again */ facing: 'east' | 'west';
  private clips: Record<string, Clip> = {};
  private baseScale = 1;
  private clock: number;
  private readonly lift: number = 0;
  /** the familiar's texture key (its chosen growth stage) */ private famTex = '';
  /** 0..1 how much of the projection has risen */ rise = 1;
  /** 0..1 how far the Overdrive beast has unfolded */ presence = 1;
  /** a struck body lights from inside for a moment, keeping its detail */ private glow = 0;
  private glowC = 0xffffff;
  hit(level: number, colour = 0xffffff) {
    this.glow = Math.min(1, Math.max(this.glow, level));
    this.glowC = colour;
  }
  busy = false;
  dead = false;
  private moving = false;
  exhausted = false;
  barrier = false;
  ward = false;
  guard = 0;
  brand = 0;
  trace = 0;
  oath = 0;
  weight = 0;
  constructor(
    readonly scene: Phaser.Scene,
    readonly iid: number,
    readonly card: string,
    readonly side: Side,
    readonly slot: number,
  ) {
    const a = CARD[card].actor!;
    this.hero = a.kind === 'hero';
    this.familiar = a.kind === 'familiar';
    this.ranged = a.kind === 'hero' ? !!KITS[card]?.ranged : !!a.ranged;
    this.home = feetAt(side, slot);
    this.clock = (iid % 17) * 300;
    this.flip = a.kind !== 'hero' && side === 1;
    this.facing = heroDir(side);
    const { x, y, scale } = this.home,
      team = TEAM[side];
    this.shadow = scene.add.ellipse(x, y + 4, 86 * scale, 20 * scale, 0x000000, 0.45);
    this.base = scene.add
      .graphics()
      .setPosition(x, y + 4)
      .setScale(scale);
    this.base
      .fillStyle(team, 0.16)
      .fillEllipse(0, 0, 104, 28)
      .lineStyle(2, team, 0.9)
      .strokeEllipse(0, 0, 92, 24)
      .lineStyle(1, team, 0.45)
      .strokeEllipse(0, 0, 112, 31);
    this.base.setBlendMode(Phaser.BlendModes.ADD);
    this.cone = scene.add
      .image(x, y + 6, 'lg-cone')
      .setOrigin(0.5, 1)
      .setDisplaySize(112 * scale, 118 * scale)
      .setTint(team)
      .setAlpha(0.3)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.halo = scene.add.image(x, y - 58 * scale, 'lg-glow').setDisplaySize(230 * scale, 270 * scale).setTint(HALO[side]).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    if (a.kind === 'hero') {
      this.art = `${artOf(card)}-${heroDir(side)}`;
      this.clips = clipSets.get(this.art)!;
      this.baseScale = 1.02 * scale;
      this.spr = scene.add.sprite(x, y, this.clips.Idle.key, 0).setOrigin(this.clips.Idle.ox, this.clips.Idle.oy);
      for (const c of Object.values(this.clips))
        if (!scene.anims.exists(c.key) && scene.textures.exists(c.key))
          scene.anims.create({ key: c.key, frames: scene.anims.generateFrameNumbers(c.key, { start: 0, end: c.frames - 1 }), frameRate: c.fps, repeat: 0 });
    } else if (a.kind === 'familiar') {
      const f = famSheet(a.art);
      this.art = a.art;
      this.famTex = f.key;
      this.baseScale = (f.w * scale) / f.fw;
      this.lift = f.hover * scale;
      this.spr = scene.add
        .sprite(x, y - this.lift, f.key, 0)
        .setOrigin(this.flip ? 1 - f.px / f.fw : f.px / f.fw, f.py / f.fh)
        .setFlipX(this.flip);
      for (const [name, frames, rate] of [
        ['idle', FAM_FRAMES.idle, 6],
        ['move', FAM_FRAMES.move, 11],
      ] as const) {
        const key = `${f.key}-${name}`;
        if (!scene.anims.exists(key)) scene.anims.create({ key, frames: frames.map(frame => ({ key: f.key, frame })), frameRate: rate, repeat: -1 });
      }
    } else {
      // tall enough to read, narrow enough that neighbours in a full row stay apart
      const f = foeArtOf(a.art),
        tall = Math.min(a.big ? 138 : 120, (72 * f.hpTop) / f.w);
      this.art = a.art;
      this.baseScale = (f.scale * tall * scale) / f.hpTop;
      this.spr = scene.add
        .sprite(x, y, `lg-foe-${a.art}`, f.frames.idle)
        .setOrigin(this.flip ? 1 - f.ox : f.ox, f.oy)
        .setFlipX(this.flip);
      if (CREATURE_ANIMS[a.art] && scene.textures.exists(animKey(a.art))) {
        scene.textures.get(animKey(a.art)).setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.moving = true;
        for (const [name, [rate, repeat]] of Object.entries(LOOPS)) {
          const key = `${animKey(a.art)}-${name}`,
            [start, end] = ANIM_RANGES[name as keyof typeof LOOPS];
          if (!scene.anims.exists(key))
            scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(animKey(a.art), { start, end }), frameRate: rate, repeat });
        }
      }
    }
    this.spr.setScale(this.baseScale).setAlpha(0.95);
    this.spr.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    // edge light: flat team-coloured copies peeking out behind the silhouette (cheap, and the art keeps its own colours)
    this.rim = [
      [-2.6, 0],
      [2.6, 0],
      [0, -2.8],
    ].map(([dx, dy]) =>
      Object.assign(
        scene.add.sprite(x, y, this.spr.texture.key, this.spr.frame.name).setTint(team).setTintMode(Phaser.TintModes.FILL).setBlendMode(Phaser.BlendModes.ADD),
        { dx: dx * scale, dy: dy * scale },
      ),
    );
    this.lit = scene.add.sprite(x, y, this.spr.texture.key, this.spr.frame.name).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    this.scan = scene.add.sprite(x, y, this.spr.texture.key, this.spr.frame.name).setTint(team).setAlpha(0.42).setBlendMode(Phaser.BlendModes.ADD);
    this.marks = scene.add.graphics();
    const dir = side === 0 ? 1 : -1;
    (CARD[card].kind === 'overdrive' ? (MANTLE[CARD[card].hero!]?.[CARD[card].stage!] ?? []) : []).forEach(([key, dx, dy, w], i) => {
      const frames = fxFrames(key).filter(k => scene.textures.exists(k));
      if (!frames.length) return;
      const im = scene.add
        .image(x, y, frames[0])
        .setFlipX(side === 1)
        .setAlpha(0);
      if (!isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD);
      this.mantle.push({
        im,
        frames,
        dx: dx * dir * MANTLE_SIZE * scale,
        dy: dy * MANTLE_SIZE * scale,
        scale: (w * MANTLE_SIZE * scale) / Math.max(1, im.width),
        i,
      });
    });
    this.depth();
    this.idle();
  }
  private foe() {
    return foeArtOf(this.art);
  }
  /** far row behind the near row; an actor that has left home stands above both */
  depth(lift = false) {
    const d = lift ? 60 : this.side === 0 ? 30 : 12,
      y = this.spr.y / 1000;
    for (const p of this.mantle) p.im.setDepth(d - 5 + y + p.i * 0.01);
    this.cone.setDepth(d - 2 + y);
    this.base.setDepth(d - 3 + y);
    this.shadow.setDepth(d - 4 + y);
    this.spr.setDepth(d + y);
    for (const r of this.rim) r.setDepth(d - 1 + y);
    this.scan.setDepth(d + 0.1 + y);
    this.lit.setDepth(d + 0.05 + y);
    this.halo.setDepth(d - 1.5 + y);
    this.marks.setDepth(d + 0.2 + y);
  }
  get x() {
    return this.spr.x;
  }
  get y() {
    return this.spr.y;
  }
  /** where its card's anchor is for movement (familiars ride above it) */
  get rest() {
    return { x: this.home.x, y: this.home.y - this.lift };
  }
  get chest() {
    return { x: this.spr.x, y: this.spr.y - (this.familiar ? 0 : 62 * this.home.scale) };
  }
  /** the creature's own sheet and the new frames have different frame boxes: each sets its own feet */
  private anchor(fresh: boolean) {
    const m = fresh ? CREATURE_ANIMS[this.art] : this.foe();
    this.spr.setOrigin(this.flip ? 1 - m.ox : m.ox, m.oy);
  }
  private pose(frame: number) {
    this.spr.anims.stop();
    this.anchor(false);
    this.spr.setTexture(`lg-foe-${this.art}`, frame);
  }
  private loop(name: keyof typeof LOOPS, from = 0) {
    this.anchor(true);
    this.spr.play({ key: `${animKey(this.art)}-${name}`, startFrame: from }, true);
  }
  idle() {
    this.busy = false;
    if (this.dead) return;
    if (this.hero) {
      const c = this.clips.Idle;
      this.spr.setOrigin(c.ox, c.oy);
      this.spr.play({ key: c.key, repeat: -1 }, true);
    } else if (this.familiar) this.spr.play(`${this.famTex}-idle`, true);
    else if (this.moving) {
      this.spr.setScale(this.baseScale);
      this.loop('idle', this.iid % 8);
    } else this.pose(this.foe().frames.idle);
  }
  /** one beat of a creature: winding up casts, being hit recoils */
  frame(name: 'idle' | 'windup' | 'strike' | 'hurt') {
    if (this.hero || this.dead) return;
    this.busy = name !== 'idle';
    this.spr.setScale(this.baseScale);
    if (this.familiar) {
      this.spr.anims.stop();
      this.spr.setFrame(name === 'idle' ? 0 : FAM_FRAMES[name]);
      return;
    }
    if (this.moving && name === 'windup') this.loop('cast');
    else if (this.moving && name === 'hurt') this.loop('recoil');
    else if (this.moving && name === 'idle') this.loop('idle');
    else this.pose(this.foe().frames[name]);
  }
  /** native fall poses first; creatures with only one or two then break apart on the new frames */
  private falling(): { frame: number; fresh: boolean }[] {
    const own = this.foe().frames.death.map(frame => ({ frame, fresh: false })),
      [a, z] = ANIM_RANGES.fall;
    return this.moving && own.length < 3 ? [...own, ...Array.from({ length: z - a + 1 }, (_, i) => ({ frame: a + i, fresh: true }))] : own;
  }
  deathFrame(i: number) {
    if (this.hero || this.familiar || !this.spr.active) return;
    const list = this.falling(),
      d = list[Math.min(i, list.length - 1)];
    if (!d.fresh) {
      this.pose(d.frame);
      return;
    }
    this.spr.anims.stop();
    this.anchor(true);
    this.spr.setTexture(animKey(this.art), d.frame);
  }
  deathFrames() {
    return this.hero || this.familiar ? 0 : this.falling().length;
  }
  walk() {
    if (this.hero) {
      this.clip('Run', 1, true);
      return;
    }
    this.busy = true;
    this.spr.setScale(this.baseScale);
    if (this.familiar) {
      this.spr.play(`${this.famTex}-move`, true);
      return;
    }
    const key = `lg-walk-${this.art}`;
    if (!this.scene.anims.exists(key))
      this.scene.anims.create({ key, frames: this.foe().frames.walk.map(frame => ({ key: `lg-foe-${this.art}`, frame })), frameRate: 10, repeat: -1 });
    this.anchor(false);
    this.spr.play(key, true);
  }
  /** Turns to face a point. Heroes swap to their sheet for that direction (loaded by the scene first); creatures and familiars mirror. */
  face(want: 'east' | 'west') {
    if (want === this.facing || this.dead) return;
    if (this.hero) {
      const set = `${artOf(this.card)}-${want}`,
        c = clipSets.get(set);
      if (!c?.Idle || !this.scene.textures.exists(c.Idle.key)) return;
      for (const k of Object.values(c))
        if (!this.scene.anims.exists(k.key) && this.scene.textures.exists(k.key))
          this.scene.anims.create({
            key: k.key,
            frames: this.scene.anims.generateFrameNumbers(k.key, { start: 0, end: k.frames - 1 }),
            frameRate: k.fps,
            repeat: 0,
          });
      this.art = set;
      this.clips = c;
      this.facing = want;
      const i = c.Idle;
      this.spr.setOrigin(i.ox, i.oy);
      return;
    }
    this.facing = want;
    this.flip = want === 'west';
    this.spr.setFlipX(this.flip);
    if (this.familiar) {
      const f = FAM[this.art as keyof typeof FAM];
      this.spr.setOrigin(this.flip ? 1 - f.px / f.fw : f.px / f.fw, f.py / f.fh);
    } else this.anchor(this.moving && this.spr.texture.key === animKey(this.art));
  }
  has(name: string) {
    return this.hero && !!this.clips[name] && this.scene.textures.exists(this.clips[name].key);
  }
  /** plays a hero clip; returns its length in ms and the moment its blow lands */
  clip(name: string, rate = 1, loop = false): { total: number; impact: number } {
    const c = this.has(name) ? this.clips[name] : this.clips.Idle;
    this.busy = true;
    this.spr.setOrigin(c.ox, c.oy);
    this.spr.play({ key: c.key, frameRate: (c.fps * rate) / Actor.tempo, repeat: loop ? -1 : 0 }, true);
    return { total: (c.frames / (c.fps * rate)) * 1000, impact: (c.impact / (c.fps * rate)) * 1000 };
  }
  place(x: number, y: number) {
    this.spr.setPosition(x, y);
    this.shadow.setPosition(x, y + 4 + this.lift);
  }
  /** the projection stays on its card while the actor leaves it */
  update(dt: number, still: boolean) {
    if (!this.spr.active) return;
    this.clock += dt;
    const s = this.spr,
      r = this.rise,
      frame = s.frame;
    if (r < 1) s.setCrop(0, frame.height * (1 - r), frame.width, frame.height * r + 1);
    else if (s.isCropped) s.setCrop();
    // reduced effects hold the first idle frame; creatures without new frames keep the gentle breathing
    if (this.moving && !this.busy && !this.dead) {
      if (still && s.anims.isPlaying) {
        s.anims.stop();
        s.setFrame(0);
      } else if (!still && !s.anims.isPlaying) this.loop('idle');
    } else if (!this.moving && !this.busy && !this.dead && !still && !this.hero && !this.familiar)
      s.setScale(this.baseScale * (1 - 0.008 * Math.sin(this.clock / 620)), this.baseScale * (1 + 0.022 * Math.sin(this.clock / 620)));
    if (this.familiar && !this.busy && !this.dead && !still) s.y = this.home.y - this.lift + Math.sin(this.clock / 380) * 3;
    const dim = this.exhausted && !this.busy;
    if (this.glow > 0) {
      this.glow = Math.max(0, this.glow - dt / 130);
      const k = this.glow * 0.4,
        c = this.glowC,
        ch = (v: number) => Math.round(v * k);
      s.tintMode = Phaser.TintModes.ADD;
      s.setTint((ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255));
    } else {
      s.tintMode = dim ? Phaser.TintModes.MULTIPLY : Phaser.TintModes.ADD;
      s.setTint(dim ? 0xa9afc4 : SHADOW_LIFT);
    }
    const glow = (this.dead ? 0.2 : dim ? 0.24 : 0.5 + (still ? 0 : 0.08 * Math.sin(this.clock / 430))) * s.alpha;
    for (const o of this.rim) {
      o.setTexture(s.texture.key, frame.name)
        .setOrigin(s.originX, s.originY)
        .setFlipX(s.flipX)
        .setPosition(s.x + o.dx, s.y + o.dy)
        .setScale(s.scaleX, s.scaleY)
        .setAlpha(glow);
      if (r < 1) o.setCrop(0, frame.height * (1 - r), frame.width, frame.height * r + 1);
      else if (o.isCropped) o.setCrop();
    }
    const t = still ? 0.55 : (this.clock % 2300) / 2300,
      band = Math.max(3, frame.height * 0.035);
    this.scan.setTexture(s.texture.key, frame.name).setOrigin(s.originX, s.originY).setFlipX(s.flipX).setPosition(s.x, s.y).setScale(s.scaleX, s.scaleY);
    this.scan.setCrop(0, frame.height * (1 - t * r), frame.width, band).setVisible(!this.dead && s.alpha > 0.3);
    const away = Math.min(1, Math.hypot(s.x - this.home.x, s.y - this.rest.y) / 90);
    this.lit
      .setTexture(s.texture.key, frame.name)
      .setOrigin(s.originX, s.originY)
      .setFlipX(s.flipX)
      .setPosition(s.x, s.y)
      .setScale(s.scaleX, s.scaleY)
      .setAlpha(dim || this.dead ? 0 : 0.2 * s.alpha);
    if (r < 1) this.lit.setCrop(0, frame.height * (1 - r), frame.width, frame.height * r + 1);
    else if (this.lit.isCropped) this.lit.setCrop();
    this.halo.setPosition(s.x, s.y - 58 * this.home.scale + this.lift * 0.4).setAlpha((dim ? 0.14 : 0.36) * r * s.alpha * (this.dead ? 0.3 : 1));
    this.cone.setAlpha((0.3 - 0.2 * away) * (dim ? 0.5 : 1) * s.alpha);
    this.base.setAlpha((0.75 + 0.25 * Math.sin(this.clock / 700)) * (this.dead ? s.alpha : 1) * (dim ? 0.6 : 1));
    for (const p of this.mantle) {
      const breathe = still ? 0 : Math.sin(this.clock / 480 + p.i * 1.7),
        e = 1 - (1 - this.presence) ** 3;
      if (!still && p.frames.length > 1) p.im.setTexture(p.frames[Math.floor(this.clock / 140) % p.frames.length]);
      p.im
        .setPosition(s.x + p.dx * e, s.y - 44 * this.home.scale + (p.dy + 44 * this.home.scale) * e + breathe * 4)
        .setScale(p.scale * (0.35 + 0.65 * e) * (1 + breathe * 0.025))
        .setAlpha((still ? 0.75 : 0.92) * this.presence * s.alpha);
    }
    const m = this.marks.clear(),
      h = this.home.scale,
      cx = s.x,
      cy = this.familiar ? s.y : s.y - 58 * h;
    if (this.dead) return;
    if (this.barrier) {
      m.lineStyle(2.5, 0xffd76a, 0.8).fillStyle(0xffd76a, 0.08);
      const pts = Array.from(
        { length: 6 },
        (_, i) =>
          new Phaser.Math.Vector2(cx + Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * 52 * h, cy + Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * 74 * h),
      );
      m.fillPoints(pts, true).strokePoints(pts, true);
    }
    if (this.ward) m.lineStyle(2, 0x6fd8ff, 0.85).strokeEllipse(cx, cy + 6 * Math.sin(this.clock / 500), 118 * h, 34 * h);
    if (this.guard > 0) {
      const way = this.side === 0 ? 0 : Math.PI;
      m.lineStyle(4, 0xdfe8ff, 0.9).beginPath();
      m.arc(cx, cy, 54 * h, way - 0.85, way + 0.85);
      m.strokePath();
      m.lineStyle(2, 0xdfe8ff, 0.5).beginPath();
      m.arc(cx, cy, 62 * h, way - 0.6, way + 0.6);
      m.strokePath();
    }
    for (let i = 0; i < this.brand * 2; i++) {
      const p = (this.clock / 900 + i / (this.brand * 2)) % 1;
      m.fillStyle(0xff4b2e, 1 - p).fillCircle(cx + Math.sin(i * 2.1 + this.clock / 400) * 28 * h, s.y - 20 * h - p * 80 * h, 3.4 * h);
    }
    for (let i = 0; i < this.trace; i++) {
      const a = this.clock / 650 + (i / this.trace) * Math.PI * 2,
        px = cx + Math.cos(a) * 40 * h,
        py = cy - 42 * h + Math.sin(a) * 10 * h;
      m.lineStyle(2, 0x8fd8ff, 0.95)
        .lineBetween(px - 6 * h, py, px + 6 * h, py)
        .lineBetween(px, py - 6 * h, px, py + 6 * h);
      m.fillStyle(0xffffff, 1).fillCircle(px, py, 2 * h);
    }
    for (let i = 0; i < this.weight; i++) {
      const a = -this.clock / 800 + (i / this.weight) * Math.PI * 2,
        px = cx + Math.cos(a) * 36 * h,
        py = cy - 38 * h + Math.sin(a) * 9 * h;
      m.lineStyle(2, 0xe0b24a, 0.95).strokeCircle(px, py, 5 * h);
      m.fillStyle(0xfff2c8, 0.9).fillCircle(px, py, 2 * h);
    }
    for (let i = 0; i < this.oath; i++)
      m.lineStyle(2, 0xb48cff, 0.9).strokeCircle(cx + (i - (this.oath - 1) / 2) * 20 * h, cy - 56 * h, 7 * h + Math.sin(this.clock / 260 + i) * h);
  }
  destroy() {
    for (const o of [this.spr, ...this.rim, this.scan, this.lit, this.halo, this.base, this.cone, this.shadow, this.marks, ...this.mantle.map(p => p.im)]) o.destroy();
  }
}
