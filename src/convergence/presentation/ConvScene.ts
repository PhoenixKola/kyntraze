/** The living battlefield: arena plates with parallax and ambient light, the projected hex board, units, effects and damage numbers. It owns no rules; React tells it what is on the board, and a Playback of core events drives combat. */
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
import { accentLook, beatKeys, coreKey, coreUrl, type Beat } from '../../presentation/accents';

export interface Marks { selected: number; legal: readonly number[]; illegal: readonly number[]; hover: number; cursor: number }
export interface SceneOpts { reducedEffects: boolean; reducedMotion: boolean; speed: 1 | 1.5 | 2 }
/** per-arena ambience: the plate is cosmetic, the board and hitboxes never change */
export const ARENA_FILE: Record<ArenaId, string> = { gloam: 'art/convergence/arenas/gloam.webp', ashen: 'art/convergence/arenas/ashen.webp', aether: 'art/convergence/arena.webp', paradox: 'art/convergence/arenas/paradox.webp' };
const ARENA_GLOW: Record<ArenaId, number> = { gloam: 0x59f0e0, ashen: 0xff7a3a, aether: 0xffb347, paradox: 0xc9a5ff };
export const BASE_URL = (p: string) => `${artBase}${p}`;
const TINT: Record<Family, number> = { strike: 0xffe2a0, spin: 0xff5a3c, dash: 0xb56bff, bolt: 0x6fd8ff, volley: 0xffe08a, burst: 0xffa23c, shield: 0xffe08a, heal: 0x9dffb4, root: 0x7fe6ff, knock: 0xffa23c, summon: 0xb48cff, energize: 0xd8ffb0, expose: 0xff6a8a, zone: 0xff8a3c, brand: 0xff7a2e };
const HERO_COL: Record<string, number> = { kai: 0xffb347, ren: 0xff5a3c, sora: 0x7fd8ff, vex: 0xb56bff, astra: 0xe0b24a };
const FORM_COL: Record<string, number[]> = { kai: [0x6fd8ff, 0xffb347, 0xffd12a, 0xdfe8f2], ren: [0xff6a3a, 0xff3a2a, 0xc8793a], sora: [0x35c2ff, 0x5a8cff, 0xf6c8e2], vex: [0x8a7be8, 0xa06af0, 0x8a929e], astra: [0xe0b24a, 0x7fe0d6, 0xffc94a] };
/** a recruit without its own colours wears its companion's registry palette */
const heroCol = (h: string) => HERO_COL[h] ?? famPalette(h, 0).accent, formCol = (h: string, f: number) => FORM_COL[h]?.[f] ?? HERO_COL[h] ?? famPalette(h, f).accent;
const STATUS: Record<string, { c: number; label: string }> = { root: { c: 0x7fe6ff, label: 'ROOTED' }, slow: { c: 0x6fa8ff, label: 'SLOWED' }, stun: { c: 0xc9a5ff, label: 'STUNNED' }, expose: { c: 0xff6a8a, label: 'EXPOSED' }, mark: { c: 0xb56bff, label: 'MARKED' }, brand: { c: 0xff7a2e, label: 'BRANDED' } };
const BOLT = (id: string): number => TINT[defOf(id).ability.family === 'bolt' ? 'bolt' : 'volley'];

type Pt = { x: number; y: number };
type LooseG = Phaser.GameObjects.Graphics & { fillPoints(p: Pt[], close?: boolean): LooseG; strokePoints(p: Pt[], close?: boolean): LooseG };
export class ConvScene extends Phaser.Scene {
  private proj!: Projection; private dpr = 1; private cssW = 1; private cssH = 1;   private actors = new Map<number, Actor>(); private marks: Marks = { selected: -1, legal: [], illegal: [], hover: -1, cursor: -1 };
  private board!: Phaser.GameObjects.Graphics; private fx!: FxLayer; private bg!: Phaser.GameObjects.Image; private shafts?: Phaser.GameObjects.Image; private clouds?: Phaser.GameObjects.Image;
  private fore: { img: Phaser.GameObjects.Image; glow?: Phaser.GameObjects.Arc; side: -1 | 1; kind: string }[] = [];
  private motes: Phaser.GameObjects.Graphics | null = null; private texts: Phaser.GameObjects.Text[] = []; private labels: { t: Phaser.GameObjects.Text; t0: number; dur: number; uid: number; rise: number; agg?: string; sum?: number }[] = [];
  private sprFx: { img: Phaser.GameObjects.Image; t0: number; dur: number; uid: number; part: 'feet' | 'chest' | 'head'; w0: number; w1: number; dy0: number; dy1: number; a: number; spin: number; rot0: number; flat?: number }[] = [];
  private arena: ArenaId = 'aether'; private arenaWant: ArenaId = 'aether';
  private clock = 0; private pb: Playback | null = null; private base = 0; private opts: SceneOpts = { reducedEffects: false, reducedMotion: false, speed: 1 };
  private onDone: ((r: BattleResult) => void) | null = null; private ready = false; private pending: (() => void)[] = [];
  /** QA/inspection: number of live effects, actors and the playback state */
  stats() { return { actors: this.actors.size, sprFx: this.sprFx.length, labels: this.labels.length, fx: this.fx?.count ?? 0, playing: !!this.pb && !this.pb.finished, t: this.pb?.t ?? 0, ready: this.ready }; }
  private readonly art: ArtTables; private readonly famUrl: (foe: string, form: number) => string;
  constructor(art: ArtTables, private readonly defs: string[]) { super('conv'); const g = withGrowth(art, viewerLooks(Object.values(FAM_OF))); this.art = g.art; this.famUrl = g.famUrl; }   // P02: viewer-local growth looks, read once per match

  preload() {
    this.load.image('cv-arena', BASE_URL('art/convergence/arena.webp'));
    for (const n of ['brazier', 'shards', 'pillar']) this.load.image(`cv-fore-${n}`, BASE_URL(`art/convergence/fore/${n}.webp`));
    this.load.image('cv-shafts', BASE_URL('art/odyssey/shafts.webp')); this.load.image('cv-clouds', BASE_URL('art/odyssey/clouds.webp'));
    const heroes = new Set(this.defs.map(d => UNIT[d].hero).filter(Boolean) as string[]), foes = new Set([...this.defs.map(d => UNIT[d].foe).filter(Boolean) as string[], ...Object.values(SUMMONS).map(x => x.foe!)]);
    for (const h of heroes) for (const set of this.art.forms[h]) for (const c of Object.values(set)) this.load.spritesheet(c!.key, c!.url, { frameWidth: c!.fw, frameHeight: c!.fh, endFrame: c!.frames - 1 });
    for (const f of foes) { const a = this.art.foes[f]; this.load.spritesheet(`cv-foe-${f}`, f.startsWith('fam-') ? this.famUrl(f, 0) : foeUrl(f), { frameWidth: a.fw, frameHeight: a.fh, endFrame: a.count - 1 }); }
    for (const f of foes) if (f.startsWith('fam-')) {
      const fam = f.slice(4) as FamId, hero = (Object.keys(FAM_OF) as HeroId[]).find(h => FAM_OF[h] === fam)!, a = this.art.foes[f];
      for (let st = 1; st < FORM_COUNT[hero]; st++) this.load.spritesheet(famSheetKey(f, st), this.famUrl(f, st), { frameWidth: a.fw, frameHeight: a.fh, endFrame: a.count - 1 });
      for (const kind of ['wrap', 'crest', 'flare']) this.load.image(`cv-fuse-${fam}-${kind}`, BASE_URL(`art/fam/fuse_${fam}_${kind}.webp`));
    }
  }
  create() {
    this.bg = this.add.image(0, 0, 'cv-arena').setDepth(0).setOrigin(0.5);
    if (this.textures.exists('cv-clouds')) this.clouds = this.add.image(0, 0, 'cv-clouds').setDepth(0.5).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.16);
    if (this.textures.exists('cv-shafts')) this.shafts = this.add.image(0, 0, 'cv-shafts').setDepth(0.6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18);
    this.board = this.add.graphics().setDepth(1); this.fx = new FxLayer(this); this.motes = this.add.graphics().setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
    for (const [kind, side] of [['brazier', -1], ['brazier', 1], ['shards', -1], ['shards', 1]] as const) {
      const key = `cv-fore-${kind}`; if (!this.textures.exists(key)) continue;
      const img = this.add.image(0, 0, key).setDepth(kind === 'brazier' ? 8 : 44).setOrigin(0.5, 0.97).setFlipX(side > 0);
      const glow = kind === 'brazier' ? this.add.circle(0, 0, 40, 0xffb347, 0.2).setDepth(44).setBlendMode(Phaser.BlendModes.ADD) : undefined; this.fore.push({ img, glow, side, kind });
    }
    this.ready = true; this.layout(); for (const f of this.pending) f(); this.pending = [];
  }
  /* ---------------------------------------------------------------------------- API (React side) */
  private whenReady(f: () => void) { if (this.ready) f(); else this.pending.push(f); }
  setView(cssW: number, cssH: number, dpr: number, insets: Insets, flip: boolean) {
    this.cssW = cssW; this.cssH = cssH; this.dpr = dpr; this.proj = new Projection({ w: cssW * dpr, h: cssH * dpr }, { top: insets.top * dpr, bottom: insets.bottom * dpr, left: insets.left * dpr, right: insets.right * dpr }, flip);
    this.whenReady(() => this.layout());
  }
  /** swaps the cosmetic arena plate; a plate is fetched only when first chosen */
  setArena(id: ArenaId) {
    this.arenaWant = id; this.whenReady(() => {
      const key = id === 'aether' ? 'cv-arena' : `cv-arena-${id}`, apply = () => { if (this.arenaWant !== id || !this.textures.exists(key)) return; this.arena = id; this.bg.setTexture(key); this.layout(); for (const f of this.fore) f.glow?.setFillStyle(ARENA_GLOW[id], 0.2); };
      if (this.textures.exists(key)) { apply(); return; }
      this.load.image(key, BASE_URL(ARENA_FILE[id])); this.load.once(`filecomplete-image-${key}`, apply); if (!this.load.isLoading()) this.load.start();
    });
  }
  setOptions(o: SceneOpts) { this.opts = o; if (this.pb) this.pb.speed = o.speed; }
  setMarks(m: Marks) { this.marks = m; }
  setHover(uid: number | null) { for (const a of this.actors.values()) a.hover = a.u.uid === uid; }
  /** the units shown while planning or arranging; existing actors are kept so their idle loops do not restart */
  setUnits(units: ViewUnit[], opts: { selected?: number | null; dim?: number } = {}) {
    this.whenReady(() => {
      const keep = new Set(units.map(u => u.uid));
      for (const [id, a] of this.actors) if (!keep.has(id)) { a.destroy(); this.actors.delete(id); }
      for (const u of units) {
        let a = this.actors.get(u.uid); const st = statsOf(u.def, u.rank);
        if (!a || a.u.rank !== u.rank || a.u.def !== u.def) { a?.destroy(); a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy); this.actors.set(u.uid, a); }
        else { a.u.cell = u.cell; }
        if (a.def.familiar) a.famStage = u.stage ?? 0; else { a.stage = u.stage ?? 0; if (a.def.hero) this.warmAccents(a.def.hero, [a.stage, a.stage + 1]); } a.xform = null; a.odUntil = -1; a.fly = null; a.away = false; a.res = 0; a.bond = 0;
        a.cell = u.cell; a.pose = { kind: 'idle' }; a.travel = null; a.swing = null; a.flashAt = -1e9; a.hp = a.max; a.alive = true; a.shield = 0; a.dim = opts.dim ?? 1; a.face = u.side === 0 ? 1 : -1; a.selected = opts.selected === u.uid; a.raised = a.selected ? 1 : 0;
      }
    });
  }
  clearUnits() { this.cheer = null; this.whenReady(() => { for (const a of this.actors.values()) a.destroy(); this.actors.clear(); this.fx.clear(); this.sprFx.forEach(f => f.img.destroy()); this.sprFx = []; this.pb = null; for (const l of this.labels) l.t.destroy(); this.labels = []; }); }
  /** screen position of a unit's feet in CSS pixels (for DOM overlays) */
  feet(uid: number): { x: number; y: number } | null { const a = this.actors.get(uid); if (!a || !this.proj) return null; const L = a.logical(this.clock), P = this.proj.at(L.x, L.y); return { x: P.x / this.dpr, y: P.y / this.dpr }; }
  /** start playing a fought round; the roster given is what stands on the board at tick 0 */
  play(result: BattleResult, units: ViewUnit[], onDone: (r: BattleResult) => void) {
    this.whenReady(() => {
      this.clearUnits(); this.fx.clear(); this.actors.forEach(a => a.destroy()); this.actors.clear();
      for (const u of units) { const st = statsOf(u.def, u.rank), a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy); a.dim = u.side === 1 ? 0 : 1; this.actors.set(u.uid, a); }
      this.warmForBattle(result, units);
      this.markPairs(); this.sprFx.forEach(f => f.img.destroy()); this.sprFx = [];
      this.pb = new Playback(result); this.pb.speed = this.opts.speed; this.base = this.clock; for (const a of this.actors.values()) a.epoch = this.base; this.onDone = onDone;
    });
  }
  private markPairs() { for (const f of this.actors.values()) { if (!f.def.familiar) continue; f.paired = [...this.actors.values()].some(h => h.def.hero && h.u.side === f.u.side && `fam-${FAM_OF[h.def.hero as HeroId]}` === f.def.foe); } }
  /** the familiar matched to a hero on its side */
  private famOf(h: Actor): Actor | undefined { if (!h.def.hero) return undefined; const key = `fam-${FAM_OF[h.def.hero as HeroId]}`; for (const f of this.actors.values()) if (f.def.familiar && f.u.side === h.u.side && f.def.foe === key) return f; return undefined; }
  pause(on: boolean) { if (this.pb) this.pb.paused = on; }
  get paused() { return !!this.pb?.paused; }
  step() { if (this.pb) { this.pb.paused = true; this.consume(this.pb.step()); } }
  skip() { if (this.pb) this.consume(this.pb.settle()); }
  /** join a battle already under way: catch up to `tick` without waiting */
  seek(tick: number) { if (this.pb) this.consume(this.pb.seek(tick)); }
  setSpeed(s: 1 | 1.5 | 2) { this.opts = { ...this.opts, speed: s }; if (this.pb) this.pb.speed = s; }
  private cheer: { side: 0 | 1; t0: number } | null = null;
  celebrate(side: 0 | 1 | null) { this.cheer = side === null ? null : { side, t0: this.now() }; }
  get playing() { return !!this.pb && !this.pb.finished; }

  /* ---------------------------------------------------------------------------- layout */
  private layout() {
    if (!this.proj) return;
    const W = this.cssW * this.dpr, H = this.cssH * this.dpr, tex = this.bg.texture.getSourceImage(), k = Math.max(W / tex.width, H / tex.height) * 1.04;
    this.bg.setScale(k).setPosition(W / 2, H * 0.56 + (tex.height * k - H) * 0.0);
    if (this.clouds) this.clouds.setScale(Math.max(W / this.clouds.width, 0.4 * H / this.clouds.height)).setPosition(W / 2, H * 0.28);
    if (this.shafts) this.shafts.setScale(Math.max(W / this.shafts.width, H / this.shafts.height)).setPosition(W / 2, H / 2);
    for (const f of this.fore) { const hgt = f.kind === 'brazier' ? this.proj.cw * 1.7 : this.proj.cw * 1.3; f.img.setScale(hgt / f.img.height); }
  }
  private anchor: FxCtx['anchor'] = (uid, part) => { const a = this.actors.get(uid); if (!a || !this.proj) return null; const L = a.logical(this.now()), P = this.proj.at(L.x, L.y), cw = this.proj.cw, ht = (part === 'feet' ? 0 : part === 'chest' ? 0.5 * a.def.h : a.def.h) * cw * (P.s / cw); return { x: P.x, y: P.y - ht, s: P.s, h: ht }; };
  private cellAt: FxCtx['cell'] = id => { if (!this.proj) return null; const c = this.proj.cell(id), L = this.proj.cw; return { x: c.x, y: c.y, s: L }; };
  private now() { return this.pb ? this.base + this.pb.t : this.clock; }

  /* ---------------------------------------------------------------------------- events */
  private consume(evs: BEvent[]) { for (const e of evs) this.apply(e); }
  private text(msg: string, uid: number, color: string, t0: number, dur = 18, size = 1, rise = 1, agg?: string, sum?: number, suffix = '') {
    if (agg) { const l = this.labels.find(x => x.uid === uid && x.agg === agg && t0 - x.t0 < 8 && t0 >= x.t0); if (l) { l.sum = (l.sum ?? 0) + (sum ?? 0); l.t.setText(`${l.sum}${suffix}`); l.t0 = t0; return; } }
    let tx = this.texts.pop(); if (!tx) tx = this.add.text(0, 0, '', { fontFamily: UI_FONT, fontStyle: '800' }).setOrigin(0.5).setDepth(60);
    tx.setText(msg + suffix).setColor(color).setFontSize(Math.round(20 * size * this.dpr)).setStroke('#05060c', Math.round(4 * this.dpr)).setVisible(true).setAlpha(1); this.labels.push({ t: tx, t0, dur, uid, rise, agg, sum });
  }
  private apply(e: BEvent) {
    const T = this.base + e.tick, a = this.actors.get(e.actor), tg = this.actors.get(e.target), ev = this.pb!.result.events, reduced = this.opts.reducedEffects;
    const faceTo = (x: Actor | undefined, y: Actor | undefined) => { if (!x || !y) return; const ax = x.logical(T).x, bx = y.logical(T).x; if (Math.abs(ax - bx) > 0.05) x.face = bx >= ax ? 1 : -1; };
    switch (e.kind) {
      case 'spawn': if (a) { a.hp = e.hp; a.energy = e.energy; } break;
      case 'move': if (a) { a.cell = e.from; a.setPose({ kind: 'move', t0: T, dur: e.dur, from: e.from, to: e.to }); const f = this.faceCells(e.from, e.to); if (f) a.face = f; } break;
      case 'attack': if (a) { faceTo(a, tg); a.setPose({ kind: 'attack', t0: T, dur: e.dur }); a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: false }; if (tg && a.range() > 1 && !reduced) { this.fx.bolt(T + e.dur * 0.5, e.dur * 0.5, a.u.uid, tg.u.uid, BOLT(a.def.id), 0.9); } } break;
      case 'cast': if (a) {
        faceTo(a, tg); const ab = FORM_ABILITY[e.ability] ?? a.def.ability; a.setPose({ kind: 'cast', t0: T, dur: e.dur }); a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: true }; a.energy = 0; this.text(ab.name.toUpperCase(), a.u.uid, '#ffe9b0', T, 30, 0.85, 1.6);
        const at = e.tick + e.dur, fam = ab.family, hits = ev.filter(x => x.tick === at && x.actor === e.actor && (x.kind === 'hit' || x.kind === 'heal' || x.kind === 'shield')), c = TINT[fam], t1 = this.base + at;
        const first = hits[0] ? hits[0].target : e.target;
        if (a.def.hero && !reduced) { const h = a.def.hero; this.accent(h, a.stage, 'gather', e.actor, T, Math.max(6, e.dur), 'chest', 1.8, 0.5, 0.8); this.accent(h, a.stage, 'cast', e.actor, t1 - 1, 8, 'chest', 0.6, 1.1); if (first !== e.actor && fam !== 'heal' && fam !== 'shield' && fam !== 'energize') this.accent(h, a.stage, 'ground', first, t1, 14, 'feet', 0.8, 1.9, 0.85); }
        if (!reduced) switch (fam) {
          case 'strike': case 'knock': case 'burst': for (const h of hits) this.fx.shock(t1, 10, h.target, c, h.target === first ? 1.1 : 0.7); break;
          case 'spin': this.fx.cyclone(t1 - 2, 14, e.actor, c); break;
          case 'bolt': this.fx.beam(t1, 9, e.actor, e.target, c); break;
          case 'volley': hits.forEach((h, i) => this.fx.bolt(t1 - 2 + i, 5, e.actor, h.target, c, 1.1)); break;
          case 'root': this.fx.swirl(t1 - 2, 16, first, c, 0.8); break;
          case 'expose': this.fx.rift(t1 - 4, 18, first, c); break;
          case 'summon': this.fx.halo(t1, 16, e.actor, c); break;
          case 'energize': for (const h of ev.filter(x => x.tick === at && x.actor === e.actor && x.kind === 'energy')) this.fx.ring(t1, 14, h.target, c, 0.7, 3, 'chest'); break;
          case 'heal': for (const h of hits) this.fx.rise(t1, 24, h.target, c); break;
          case 'brand': this.fx.rift(t1 - 2, 16, first, c); break;
          case 'dash': case 'shield': case 'zone': break;
        }
      } break;
      case 'hit': if (tg) {
        tg.hp = e.hp; tg.energy = e.energy; tg.shield = Math.max(0, tg.shield - e.absorbed);
        { const A = a && this.anchor(a.u.uid, 'chest'), B = this.anchor(tg.u.uid, 'chest'), dir: 1 | -1 = A && B && A.x > B.x ? -1 : 1, weight = e.amount / Math.max(1, tg.max) * 4; tg.struck(T, e.amount > 0 ? Math.min(1, 0.25 + weight) : 0.1, dir, e.absorbed > 0 && e.amount === 0 ? 0xffe08a : e.ability ? 0xffe0b0 : 0xffffff); }
        if (a?.def.hero && !reduced) this.accent(a.def.hero, a.stage, e.ability ? 'heavy' : 'contact', tg.u.uid, T, e.ability ? 12 : 8, 'chest', e.ability ? 0.7 : 0.55, e.ability ? 1.5 : 1.0);
        const arc = a?.def.type === 'arcane'; if (e.ability) this.text(String(e.amount), tg.u.uid, '#ffd27a', T, 22, 1.25); else this.text(String(e.amount), tg.u.uid, arc ? '#d9b8ff' : '#fff4e0', T, 20, 1, 1, `b${a?.u.uid ?? 0}`, e.amount);
        if (e.absorbed > 0) this.text(`${e.absorbed}`, tg.u.uid, '#ffe08a', T, 22, 0.62, 1, `s${tg.u.uid}`, e.absorbed, ' blocked');
        if (!reduced) { this.fx.burst(T, 8, tg.u.uid, arc ? 0xb48cff : 0xffe2a0, e.ability ? 10 : 6, e.ability ? 1.3 : 0.9); }
        if (tg.alive && !tg.acting(T) && e.hp > 0) tg.setPose({ kind: 'hurt', t0: T });
      } break;
      case 'miss': if (a) this.text('MISS', e.actor, '#9fb0c4', T, 14, 0.8); break;
      case 'heal': if (tg) { tg.hp = e.hp; this.text(`+${e.amount}`, tg.u.uid, '#9dffb4', T, 22, 1); } break;
      case 'shield': if (tg) { if (e.amount >= 0) { tg.shield += e.amount; this.fx.dome(T, 22, tg.u.uid, 0xffe08a); } else tg.shield = Math.max(0, tg.shield + e.amount); } break;
      case 'stun': if (tg) { tg.stunUntil = T + e.dur; tg.status.stun = T + e.dur; this.text('STUNNED', tg.u.uid, '#c9a5ff', T, 26, 0.8); } break;
      case 'status': if (tg) {
        const st = STATUS[e.ability];
        if (e.ability === 'brand' && !reduced) {
          this.fx.shock(T + e.dur, 12, tg.u.uid, TINT.brand, 1.5);
          this.fx.burst(T + e.dur, 10, tg.u.uid, 0xffd2a0, 12, 1.5);
        }
        if (st) {
          tg.status[e.ability] = T + e.dur;
          if (e.ability === 'stun') tg.stunUntil = T + e.dur;
          this.text(st.label, tg.u.uid, '#' + st.c.toString(16).padStart(6, '0'), T, 26, 0.75);
          if (!reduced) this.fx.ring(T, 12, tg.u.uid, st.c, 0.6, 3, 'chest');
        }
      } break;
      case 'energy': if (tg) tg.energy = e.energy; break;
      case 'dash': if (a) { faceTo(a, tg); a.cell = e.from; a.setPose({ kind: 'move', t0: T, dur: 3, from: e.from, to: e.to }); if (!reduced) this.fx.burst(T, 8, a.u.uid, TINT.dash, 6, 1.1); } break;
      case 'knock': if (tg) { tg.cell = e.from; tg.setPose({ kind: 'move', t0: T, dur: 4, from: e.from, to: e.to }); if (!reduced) this.fx.ring(T, 10, tg.u.uid, TINT.knock, 0.6, 3); } break;
      case 'zone': if (!reduced || true) this.fx.zone(T, e.dur, e.cell, e.amount, a ? TINT.zone : TINT.zone); break;
      case 'summon': { const own = this.actors.get(e.target), d = defOf(e.ability); if (own && !this.actors.has(e.actor)) {
        const u: ViewUnit = { uid: e.actor, def: d.id, rank: 1, side: own.u.side, cell: e.cell },
          n = new Actor(this, u, this.art, e.hp, e.amount, d.energy);
        n.dim = 1;
        n.face = own.face;
        n.born = T;
        n.epoch = this.base;
        this.actors.set(e.actor, n);
        this.fx.halo(T, 14, e.actor, TINT.summon);
      } } break;
      case 'expire': if (a) { a.alive = false; a.hp = 0; a.setPose({ kind: 'dead', t0: T }); if (!reduced) this.fx.burst(T, 10, a.u.uid, TINT.summon, 6, 1); } break;
      case 'interrupt': if (a && a.alive) { a.setPose({ kind: 'idle' }); a.swing = null; } break;
      case 'form': if (a) this.onForm(a, e, T); break;
      case 'charge': if (a) { a.res = e.amount; const f = this.actors.get(e.target); if (f) { const was = f.bond; f.bond = e.dur; a.bond = e.dur; f.paired = true; if (f.bond >= 100 && was < 100 && !reduced) { this.fx.ring(T, 14, f.u.uid, heroCol(a.def.hero!), 0.8, 3, 'chest'); this.text('BOND FULL', a.u.uid, '#bff6ff', T, 30, 0.8, 1.2); } } } break;
      case 'merge': if (a && tg) this.onMerge(a, tg, e, T); break;
      case 'reform': if (a) this.onReform(a, e, T); break;
      case 'death': if (a) { a.alive = false; a.odUntil = -1; a.hp = 0; a.setPose({ kind: 'dead', t0: T }); this.fx.burst(T, 14, a.u.uid, 0xffffff, 10, 1.6); } break;
      case 'end': break;
    }
  }
  /** a hero crosses a form threshold: the core already changed its stats; this shows the awakening on the same tick */
  private onForm(a: Actor, e: BEvent, T: number) {
    const h = a.def.hero as HeroId, to = e.amount, instant = e.dur === 0, reduced = this.opts.reducedEffects;
    a.stage = to; a.max = e.to; a.hp = e.hp; a.famStage = Math.min(to, FORM_COUNT[h] - 1); const f = this.famOf(a); if (f) f.famStage = a.famStage;
    if (instant) return;
    a.xform = { t0: T, dur: e.dur }; a.setPose({ kind: 'idle' }); const col = formCol(h, to);
    this.text(HERO_FORMS[h][to].name.toUpperCase(), a.u.uid, '#ffffff', T, 44, 1.25, 1.1); if (this.live(T)) cvSfx('transform');
    if (!reduced) { this.fx.halo(T, 18, a.u.uid, col); this.fx.ring(T + 2, 16, a.u.uid, col, 1.1, 4); this.fx.burst(T, 14, a.u.uid, col, 14, 1.4); this.fx.rise(T, 22, a.u.uid, col); this.accent(h, to, 'ground', a.u.uid, T, 22, 'feet', 1.0, 2.4); this.accent(h, to, 'finish', a.u.uid, T + 3, 18, 'chest', 0.8, 1.9, 0.8); }
    a.flashAt = T;
  }
  private sprite(kind: 'wrap' | 'crest' | 'flare', fam: FamId, hero: HeroId, stage: number, o: { uid: number; t0: number; dur: number; part?: 'feet' | 'chest' | 'head'; w0: number; w1: number; dy0?: number; dy1?: number; a?: number; spin?: number }) {
    const base = `cv-fuse-${fam}-${kind}`; if (!this.textures.exists(base) || this.sprFx.length > 24) return; const pal = famPalette(hero, stage);
    const img = this.add.image(0, 0, lightKey(this, base)).setBlendMode(Phaser.BlendModes.ADD).setTint(kind === 'crest' ? pal.accent : pal.edge).setDepth(kind === 'flare' ? 9.6 : 41).setVisible(false);
    this.sprFx.push({ img, t0: o.t0, dur: o.dur, uid: o.uid, part: o.part ?? 'chest', w0: o.w0, w1: o.w1, dy0: o.dy0 ?? 0, dy1: o.dy1 ?? 0, a: o.a ?? 0.9, spin: o.spin ?? 0, rot0: 0 });
  }
  /** the familiar flies into its hero and the Overdrive begins; each species has its own cinematic, and the rest of the board keeps fighting */
  private onMerge(f: Actor, h: Actor, e: BEvent, T: number) {
    const hero = h.def.hero as HeroId, fam = FAM_OF[hero], reduced = this.opts.reducedEffects, stage = h.stage, col = heroCol(hero), pal = famPalette(hero, stage);
    f.fly = { t0: T, dur: ARRIVE_TICKS, from: f.cell, to: h.cell, out: false }; f.bond = 0; h.bond = 0; h.odUntil = T + e.dur; h.flashAt = T; if (this.live(T)) cvSfx('overdrive');
    const at = T + ARRIVE_TICKS; this.text(OVERDRIVE[hero].name.toUpperCase(), h.u.uid, '#ffe9b0', at, 56, 1.35, 1.1);
    if (reduced) return;
    this.fx.tether(T, ARRIVE_TICKS + 4, f.u.uid, h.u.uid, pal.accent, 1.4);
    const W = { dragon: [2.6, 1.0], fox: [2.4, 0.9], phoenix: [2.8, 1.1], guardian: [2.2, 0.8] }[fam as 'dragon'] ?? [2.4, 1.0];
    this.sprite('wrap', fam, hero, stage, { uid: h.u.uid, t0: at, dur: 14, w0: W[0], w1: 0.7, a: 0.9, spin: fam === 'fox' ? 5 : fam === 'dragon' ? 3 : 0 });
    this.sprite('crest', fam, hero, stage, fam === 'phoenix' ? { uid: h.u.uid, t0: at, dur: 22, part: 'head', w0: 0.8, w1: 3.2, dy0: 0.2, dy1: -0.9 } : fam === 'dragon' ? { uid: h.u.uid, t0: at - 2, dur: 24, part: 'head', w0: 1.2, w1: 2.8, dy0: -1.6, dy1: 0.2 } : { uid: h.u.uid, t0: at, dur: 20, w0: 1.0, w1: 2.4 });
    this.sprite('flare', fam, hero, stage, { uid: h.u.uid, t0: at, dur: 16, part: 'feet', w0: 1.0, w1: 2.4, a: 0.85 });
    switch (fam) {
      case 'dragon': this.fx.shock(at, 14, h.u.uid, pal.edge, 1.7); this.fx.halo(at, 22, h.u.uid, col); break;
      case 'fox': this.fx.tails(at - 2, 28, h.u.uid, pal.accent); this.fx.cyclone(at, 16, h.u.uid, col); break;
      case 'phoenix': this.fx.plume(at, 30, h.u.uid, pal.accent); this.fx.rise(at, 26, h.u.uid, pal.edge); break;
      case 'guardian': this.fx.rune(at - 4, 26, h.u.uid, pal.accent); this.fx.rift(at, 18, h.u.uid, col); break;
    }
    this.fx.burst(at, 12, h.u.uid, pal.edge, 14, 1.6);
  }
  private onReform(f: Actor, e: BEvent, T: number) {
    const h = this.actors.get(e.target), reduced = this.opts.reducedEffects;
    if (e.ability === 'absent') { f.away = true; f.fly = null; this.text('STAYS OUT', h?.u.uid ?? f.u.uid, '#c9d6ee', T, 36, 0.8); return; }
    const from = h?.cell ?? e.cell; f.away = false; f.cell = e.cell; f.fly = { t0: T, dur: ARRIVE_TICKS, from, to: e.cell, out: true };
    if (h && h.alive) h.odUntil = Math.min(h.odUntil, T); if (this.live(T)) cvSfx('call');
    if (!reduced) { this.fx.halo(T, 16, f.u.uid, h ? heroCol(h.def.hero!) : 0xffffff); this.fx.ring(T, 14, f.u.uid, 0xffffff, 0.8, 3); }
    if (e.ability === 'eject') this.text('EJECTED', f.u.uid, '#ffc2b0', T, 28, 0.8);
  }
  /** each hero line's own Phase 03 elements, fetched for exactly the heroes and forms on the board (and the next form each may reach);
   *  a battle also warms every form its own log awakens to before playback reaches it. Small files; playback never waits on them. */
  private readonly warmed = new Set<string>();
  private warmAccents(hero: string, stages: number[]) {
    const max = (FORM_COUNT[hero as HeroId] ?? 1) - 1, want = beatKeys(hero, stages.filter(s => s >= 0 && s <= max)).filter(k => !this.warmed.has(k));
    if (!want.length) return; for (const k of want) { this.warmed.add(k); if (!this.textures.exists(`cv-${k}`)) this.load.image(`cv-${k}`, BASE_URL(coreUrl(k))); } if (!this.load.isLoading()) this.load.start();
  }
  private warmForBattle(result: BattleResult, units: ViewUnit[]) {
    for (const u of units) { const h = UNIT[u.def].hero; if (h && !UNIT[u.def].familiar) this.warmAccents(h, [u.stage ?? 0]); }
    for (const e of result.events) if (e.kind === 'form') { const u = units.find(x => x.uid === e.actor), h = u && UNIT[u.def].hero; if (h) this.warmAccents(h, [e.amount]); }
  }
  /** a hero line's own element on a beat, riding a unit (Kai sparks, Ren claws, Sora shards, Vex cuts, Astra blades) */
  private accent(hero: string, stage: number, beat: Beat, uid: number, t0: number, dur: number, part: 'feet' | 'chest' | 'head', w0: number, w1: number, a = 0.9) {
    if (this.opts.reducedEffects || this.sprFx.length > 40) return; const l = accentLook(hero, beat), ck = l && coreKey(hero, stage, l.name); if (!l || !ck) return; const key = `cv-${ck}`; if (!this.textures.exists(key)) return;
    const img = this.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD).setDepth(l.flat ? 9.6 : 41).setVisible(false);
    this.sprFx.push({ img, t0, dur, uid, part: l.flat ? 'feet' : part, w0, w1, dy0: 0, dy1: 0, a, spin: 0, rot0: 0, flat: l.flat ? 0.5 : 1 });
  }
  private faceCells(a: number, b: number): 1 | -1 | 0 { const cA = this.proj.cell(a), cB = this.proj.cell(b); return Math.abs(cA.x - cB.x) < 0.5 ? 0 : cB.x > cA.x ? 1 : -1; }

  /* ---------------------------------------------------------------------------- frame */
  update(_: number, deltaMs: number) {
    if (!this.proj || !this.ready) return;
    const dt = Math.min(100, deltaMs); this.clock += (dt / 1000) / DT;
    if (this.pb) {
      const evs = this.pb.advance(dt); for (const a of this.actors.values()) this.settle(a, this.base + this.pb.t); this.consume(evs);
      if (this.pb.finished && this.onDone) { const f = this.onDone, r = this.pb.result; this.onDone = null; f(r); }
    }
    const T = this.now(), reduced = this.opts.reducedMotion;
    for (const a of this.actors.values()) {
      this.settle(a, T);
      // the far side drops in over the battle's first 450 ms of sim time (9 ticks), so a seek or replay draws it the same
      if (this.pb && a.u.side === 1 && a.dim < 1) { a.dim = Math.min(1, (T - this.base) / 9); a.raised = (1 - a.dim) * 5; }
      else if (!this.pb) a.raised = a.selected ? 1.0 + (reduced ? 0 : 0.35 * Math.sin(T * 0.3)) : a.hover ? 0.5 : 0;
      if (this.cheer && a.alive && a.u.side === this.cheer.side) a.raised = reduced ? 0 : Math.abs(Math.sin((T - this.cheer.t0) * 0.32)) * 0.9;
      a.draw(T, this.proj, this.dpr, this.opts.reducedEffects || reduced);
    }
    this.drawSprFx(T); this.drawBoard(T); this.fx.update(T, { anchor: this.anchor, cell: this.cellAt, dpr: this.dpr, reduced: this.opts.reducedEffects });
    this.drawAmbient(T); this.drawLabels(T);
  }
  private drawSprFx(T: number) {
    for (let i = this.sprFx.length - 1; i >= 0; i--) {
      const f = this.sprFx[i], k = (T - f.t0) / f.dur; if (k >= 1) { f.img.destroy(); this.sprFx.splice(i, 1); continue; }
      const A = this.anchor(f.uid, f.part); if (!A || k < 0) { f.img.setVisible(false); continue; }
      const e = 1 - (1 - k) ** 3, w = (f.w0 + (f.w1 - f.w0) * e) * A.s, dy = (f.dy0 + (f.dy1 - f.dy0) * e) * A.s;
      f.img.setVisible(true).setPosition(A.x, A.y + dy).setScale(w / f.img.width, (w / f.img.width) * (f.flat ?? 1)).setAlpha(f.a * Math.min(1, k * 8) * (1 - k) ** 1.2).setRotation(f.spin * k * (this.opts.reducedMotion ? 0 : 1)).setOrigin(0.5, f.part === 'feet' ? (f.flat && f.flat < 1 ? 0.5 : 0.96) : 0.5);
    }
  }
  /** an event the clock reached just now, not one a seek or reconnect is catching up on: only these make a sound */
  private live(T: number) { return !this.pb || this.base + this.pb.t - T < 8; }
  private settle(a: Actor, T: number) { const tr = a.travel; if (tr && T >= tr.t0 + tr.dur) { a.cell = tr.to; a.travel = null; if (a.pose.kind === 'move') a.setPose({ kind: 'idle' }); } }
  private drawLabels(T: number) {
    const slot = new Map<number, number>(), order = new Map<unknown, number>();
    for (const l of this.labels) { const k = (T - l.t0) / l.dur; if (k < 0 || k >= 1) continue; const n = slot.get(l.uid) ?? 0; order.set(l, n); slot.set(l.uid, n + 1); }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i], k = (T - l.t0) / l.dur; if (k >= 1) { l.t.setVisible(false); this.texts.push(l.t); this.labels.splice(i, 1); continue; }
      const A = this.anchor(l.uid, 'head'); if (!A) { l.t.setVisible(false); continue; } if (k < 0) { l.t.setVisible(false); continue; }
      const rise = this.opts.reducedMotion ? 0 : k * 34 * this.dpr * l.rise; l.t.setVisible(true).setPosition(A.x + ((order.get(l) ?? 0) % 2 ? 14 : -14) * this.dpr, A.y - 20 * this.dpr - rise - (order.get(l) ?? 0) * 24 * this.dpr).setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
    // P04: names and status words from neighbouring units no longer print on top of each other: in the order they appeared, a later word steps up
    // until it clears the earlier ones (damage numbers keep their place). Positions follow sim time, so replay and seek lay them out the same.
    const words = this.labels.filter(l => !l.agg && l.t.visible).sort((p, q) => p.t0 - q.t0 || p.uid - q.uid), placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const l of words) {
      const w = l.t.width, h = l.t.height, x0 = l.t.x - w / 2, x1 = l.t.x + w / 2; let y = l.t.y;
      for (let n = 0; n < 8; n++) { const hit = placed.find(b => x0 < b.x1 && b.x0 < x1 && y - h / 2 < b.y1 && b.y0 < y + h / 2); if (!hit) break; y = hit.y0 - h / 2 - 2 * this.dpr; }
      l.t.setY(y); placed.push({ x0, x1, y0: y - h / 2, y1: y + h / 2 });
    }
  }
  private drawAmbient(T: number) {
    const W = this.cssW * this.dpr, H = this.cssH * this.dpr, reduced = this.opts.reducedMotion;
    if (this.clouds) this.clouds.x = W / 2 + (reduced ? 0 : Math.sin(T * 0.012) * W * 0.02);
    if (this.shafts) this.shafts.setAlpha(0.16 + (reduced ? 0 : 0.05 * Math.sin(T * 0.03)));
    const lo = this.proj.insets.top, bot = H - this.proj.insets.bottom;
    for (const f of this.fore) {
      const x = f.side < 0 ? W * (f.kind === 'brazier' ? 0.075 : 0.045) : W * (f.kind === 'brazier' ? 0.925 : 0.955);
      const y = f.kind === 'brazier' ? Math.min(bot - this.proj.cw * 0.4, lo + (bot - lo) * 0.62) : lo + this.proj.cw * 1.3 + (reduced ? 0 : Math.sin(T * 0.045 + f.side) * 6 * this.dpr);
      f.img.setPosition(x, y); if (f.glow) { f.glow.setPosition(x, y - this.proj.cw * 1.35).setRadius(this.proj.cw * (0.5 + (reduced ? 0 : 0.05 * Math.sin(T * 0.4 + f.side * 2)))).setAlpha(0.16 + (reduced ? 0 : 0.05 * Math.sin(T * 0.5))); }
    }
    const m = this.motes!; m.clear(); if (this.opts.reducedEffects || reduced) return;
    if (this.arena === 'aether') this.ambientAether(m, T, W, H); else this.ambientArena(m, T, W, H);
  }
  private ambientAether(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    for (let i = 0; i < 26; i++) { const ph = (i * 0.6180339) % 1, kk = (T * 0.0035 + ph) % 1, x = ((ph * 977) % 1) * W + Math.sin(T * 0.01 + i) * 16 * this.dpr, y = H * 0.9 - kk * H * 0.7; m.fillStyle(i % 3 === 0 ? 0x7fe6ff : 0xffd98a, 0.35 * Math.sin(kk * Math.PI)).fillCircle(x, y, (1 + (i % 3) * 0.7) * this.dpr); }
  }
  private ambientArena(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    const d = this.dpr, a = this.arena, top = this.proj.insets.top;
    if (a === 'gloam') {
      for (let i = 0; i < 22; i++) { const ph = (i * 0.618) % 1, k = (T * 0.0026 + ph) % 1, x = (k * 1.1 - 0.05) * W, y = top + (((ph * 613) % 1) * 0.7 + 0.05) * (H - top) + Math.sin(T * 0.02 + i) * 8 * d; m.fillStyle(i % 4 ? 0x59f0e0 : 0x9fc8ff, 0.4 * Math.sin(k * Math.PI)).fillCircle(x, y, (1.2 + (i % 3) * 0.8) * d); }
      for (let i = 0; i < 3; i++) { const ang = T * 0.006 * (i % 2 ? -1 : 1) + i * 2.1, x = W * (0.5 + 0.34 * Math.cos(ang)), y = top + (H - top) * 0.2 + Math.sin(ang) * (H - top) * 0.06; m.fillStyle(0x59f0e0, 0.1).fillCircle(x, y, 26 * d); m.fillStyle(0xe8ffff, 0.55).fillCircle(x, y, 3 * d); }
    } else if (a === 'ashen') {
      for (let i = 0; i < 34; i++) { const ph = (i * 0.754) % 1, k = (T * 0.0032 * (0.7 + (i % 3) * 0.25) + ph) % 1, x = ((ph * 811) % 1) * W + Math.sin(T * 0.012 + i) * 22 * d, y = top * 0.4 + k * (H * 0.95); m.fillStyle(i % 5 === 0 ? 0xff9a4a : 0xc8bdb4, 0.5 * Math.sin(k * Math.PI)).fillRect(x, y, (1.4 + (i % 3)) * d, (1.4 + (i % 2)) * d); }
      for (let i = 0; i < 10; i++) { const ph = (i * 0.37) % 1, k = (T * 0.005 + ph) % 1, x = ((ph * 523) % 1) * W, y = H * 0.95 - k * H * 0.6; m.fillStyle(0xff7a2e, 0.7 * Math.sin(k * Math.PI)).fillCircle(x, y, 1.6 * d); }
    } else {
      for (let i = 0; i < 3; i++) { const k = (T * 0.0045 + i / 3) % 1, cx = W / 2, cy = H * 0.72, r = (0.15 + k * 0.62) * W * 0.5; m.lineStyle(2 * d, i % 2 ? 0xc9a5ff : 0xe6f0ff, 0.5 * (1 - k) * Math.min(1, k * 5)).strokeEllipse(cx, cy, r * 2, r * 0.42); }
      for (let i = 0; i < 18; i++) { const ph = (i * 0.618) % 1, ang = T * 0.003 + ph * 6.283, x = W * (0.5 + 0.46 * Math.cos(ang) * (0.5 + ph * 0.5)), y = top + (H - top) * (0.3 + 0.2 * Math.sin(ang * 1.3 + i)); m.fillStyle(i % 2 ? 0xe6f0ff : 0xb48cff, 0.45).fillCircle(x, y, (1 + (i % 3) * 0.6) * d); }
    }
  }
  private drawBoard(T: number) {
    const g = this.board as unknown as LooseG, p = this.proj; g.clear();
    const corner = (x: number, y: number) => p.at(x, y), pad = 0.7, slab = p.cw * 0.2;
    const P = [corner(-pad, -pad * 0.9), corner(6.5 + pad, -pad * 0.9), corner(6.5 + pad, 7 * 0.8660254 + pad * 0.9), corner(-pad, 7 * 0.8660254 + pad * 0.9)];
    g.fillStyle(0x000000, 0.35).fillPoints(P.map(q => ({ x: q.x, y: q.y + slab * 1.7 })), true);
    g.fillStyle(0x1b1426, 1).fillPoints([P[3], P[2], { x: P[2].x, y: P[2].y + slab }, { x: P[3].x, y: P[3].y + slab }], true);
    g.fillStyle(0x0f0b18, 1).fillPoints(P, true); g.lineStyle(Math.max(2, p.cw * 0.03), 0xc99a4a, 0.95).strokePoints(P, true); g.lineStyle(1, 0xffe3a0, 0.5).strokePoints(P, true);
    const fl = [p.at(-0.55, 3.031), p.at(7.05, 3.031)]; g.lineStyle(Math.max(2, p.cw * 0.025), 0xffe3a0, 0.55).lineBetween(fl[0].x, fl[0].y, fl[1].x, fl[1].y);
    const legal = new Set(this.marks.legal), bad = new Set(this.marks.illegal);
    for (let id = 0; id < 56; id++) {
      const kf = p.corners(id), cc = p.cell(id), near = (p.flip ? id < 28 : id >= 28), mine = near, k = kf.map(q => ({ x: cc.x + (q.x - cc.x) * 0.92, y: cc.y + (q.y - cc.y) * 0.92 }));
      const row = Math.floor(id / 7), shade = ((id % 7) + row) % 2 ? 1 : 0;
      g.fillStyle(0x000000, 0.28).fillPoints(k.map(q => ({ x: q.x, y: q.y + p.cw * 0.045 })), true);
      g.fillStyle(mine ? (shade ? 0x3d3262 : 0x352b55) : (shade ? 0x20193a : 0x1a1430), 1).fillPoints(k, true);
      g.fillStyle(0xffffff, mine ? 0.05 : 0.03).fillPoints([k[3], k[4], k[5], k[0]].map(q => ({ x: q.x, y: q.y })), true);
      g.lineStyle(1.2 * this.dpr, mine ? 0x7ee6d2 : 0xd9ac5c, mine ? 0.34 : 0.26).strokePoints(k, true);
      if (id === this.marks.hover) { g.fillStyle(0xffffff, 0.12).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0xffffff, 0.8).strokePoints(k, true); }
      if (legal.has(id)) { const pulse = this.opts.reducedMotion ? 0.3 : 0.25 + 0.08 * Math.sin(T * 0.25); g.fillStyle(0x4ee0c9, pulse).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0x7ff0e0, 0.9).strokePoints(k, true); }
      if (bad.has(id)) { g.fillStyle(0xff4a3c, 0.14).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0xff8a7a, 0.9).strokePoints(k, true); const c = p.cell(id), r = p.cw * 0.16; g.lineBetween(c.x - r, c.y - r * 0.6, c.x + r, c.y + r * 0.6); g.lineBetween(c.x - r, c.y + r * 0.6, c.x + r, c.y - r * 0.6); }
      if (id === this.marks.selected) { g.lineStyle(3.5 * this.dpr, 0xffe08a, 1).strokePoints(k, true); g.fillStyle(0xffe08a, 0.14).fillPoints(k, true); }
      if (id === this.marks.cursor) { g.lineStyle(3 * this.dpr, 0xffffff, 1).strokePoints(k, true); g.lineStyle(1.5 * this.dpr, 0x05060c, 1).strokePoints(k.map(q => ({ x: q.x, y: q.y })), true); }
    }
    if (!this.pb) for (const f of this.actors.values()) {
      if (!f.def.familiar) continue; const h = [...this.actors.values()].find(x => x.def.hero && x.u.side === f.u.side && `fam-${FAM_OF[x.def.hero as HeroId]}` === f.def.foe); if (!h) continue;
      const a = p.cell(f.cell), b = p.cell(h.cell), n = 9; g.fillStyle(0x6fe7d6, 0.9);
      for (let q = 0; q < n; q += 1) if (q % 2 === 0) { const u0 = q / n, u1 = (q + 1) / n; g.lineStyle(2.5 * this.dpr, 0x6fe7d6, 0.85).lineBetween(a.x + (b.x - a.x) * u0, a.y + (b.y - a.y) * u0, a.x + (b.x - a.x) * u1, a.y + (b.y - a.y) * u1); }
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, r = p.cw * 0.07; g.fillStyle(0x05060c, 1).fillCircle(mx, my, r * 1.7); g.fillStyle(0x6fe7d6, 1).fillPoints([{ x: mx, y: my - r }, { x: mx + r, y: my }, { x: mx, y: my + r }, { x: mx - r, y: my }], true);
    }
  }
  /** the world is only rebuilt by React remount; this releases everything on teardown */
  shutdown() { for (const a of this.actors.values()) a.destroy(); this.actors.clear(); this.fx?.clear(); this.sprFx.forEach(f => f.img.destroy()); this.sprFx = []; this.labels = []; this.pb = null; this.onDone = null; }
}
