/** The living battlefield: arena plates with parallax and ambient light, the projected hex board, units, effects and damage numbers. It owns no rules; React tells it what is on the board, and a Playback of core events drives combat. */
import Phaser from 'phaser';
import type { BEvent, BattleResult } from '../core/battle';
import { UNIT, SUMMONS, defOf, type Family } from '../content/units';
import { artBase, foeUrl, type ArtTables } from './art';
import { Actor, DT, type ViewUnit } from './Actor';
import { FxLayer, type FxCtx } from './fx';
import { Playback } from './playback';
import { Projection, type Insets } from './project';
import { statsOf } from '../core/match';

export interface Marks { selected: number; legal: readonly number[]; illegal: readonly number[]; hover: number; cursor: number }
export interface SceneOpts { reducedEffects: boolean; reducedMotion: boolean; speed: 1 | 1.5 | 2 }
export const BASE_URL = (p: string) => `${artBase}${p}`;
const TINT: Record<Family, number> = { strike: 0xffe2a0, spin: 0xff5a3c, dash: 0xb56bff, bolt: 0x6fd8ff, volley: 0xffe08a, burst: 0xffa23c, shield: 0xffe08a, heal: 0x9dffb4, root: 0x7fe6ff, knock: 0xffa23c, summon: 0xb48cff, energize: 0xd8ffb0, expose: 0xff6a8a, zone: 0xff8a3c };
const STATUS: Record<string, { c: number; label: string }> = { root: { c: 0x7fe6ff, label: 'ROOTED' }, slow: { c: 0x6fa8ff, label: 'SLOWED' }, stun: { c: 0xc9a5ff, label: 'STUNNED' }, expose: { c: 0xff6a8a, label: 'EXPOSED' }, mark: { c: 0xb56bff, label: 'MARKED' } };
const BOLT = (id: string): number => TINT[defOf(id).ability.family === 'bolt' ? 'bolt' : 'volley'];

type Pt = { x: number; y: number };
type LooseG = Phaser.GameObjects.Graphics & { fillPoints(p: Pt[], close?: boolean): LooseG; strokePoints(p: Pt[], close?: boolean): LooseG };
export class ConvScene extends Phaser.Scene {
  private proj!: Projection; private dpr = 1; private cssW = 1; private cssH = 1;   private actors = new Map<number, Actor>(); private marks: Marks = { selected: -1, legal: [], illegal: [], hover: -1, cursor: -1 };
  private board!: Phaser.GameObjects.Graphics; private fx!: FxLayer; private bg!: Phaser.GameObjects.Image; private shafts?: Phaser.GameObjects.Image; private clouds?: Phaser.GameObjects.Image;
  private fore: { img: Phaser.GameObjects.Image; glow?: Phaser.GameObjects.Arc; side: -1 | 1; kind: string }[] = [];
  private motes: Phaser.GameObjects.Graphics | null = null; private texts: Phaser.GameObjects.Text[] = []; private labels: { t: Phaser.GameObjects.Text; t0: number; dur: number; uid: number; rise: number }[] = [];
  private clock = 0; private pb: Playback | null = null; private base = 0; private opts: SceneOpts = { reducedEffects: false, reducedMotion: false, speed: 1 };
  private onDone: ((r: BattleResult) => void) | null = null; private ready = false; private pending: (() => void)[] = [];
  /** QA/inspection: number of live effects, actors and the playback state */
  stats() { return { actors: this.actors.size, fx: this.fx?.count ?? 0, playing: !!this.pb && !this.pb.finished, t: this.pb?.t ?? 0, ready: this.ready }; }
  constructor(private readonly art: ArtTables, private readonly defs: string[]) { super('conv'); }

  preload() {
    this.load.image('cv-arena', BASE_URL('art/convergence/arena.webp'));
    for (const n of ['brazier', 'shards', 'pillar']) this.load.image(`cv-fore-${n}`, BASE_URL(`art/convergence/fore/${n}.webp`));
    this.load.image('cv-shafts', BASE_URL('art/odyssey/shafts.webp')); this.load.image('cv-clouds', BASE_URL('art/odyssey/clouds.webp'));
    const heroes = new Set(this.defs.map(d => UNIT[d].hero).filter(Boolean) as string[]), foes = new Set([...this.defs.map(d => UNIT[d].foe).filter(Boolean) as string[], ...Object.values(SUMMONS).map(x => x.foe!)]);
    for (const h of heroes) for (const c of Object.values(this.art.heroes[h])) this.load.spritesheet(c!.key, c!.url, { frameWidth: c!.fw, frameHeight: c!.fh, endFrame: c!.frames - 1 });
    for (const f of foes) { const a = this.art.foes[f]; this.load.spritesheet(`cv-foe-${f}`, foeUrl(f), { frameWidth: a.fw, frameHeight: a.fh, endFrame: a.count - 1 }); }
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
        a.cell = u.cell; a.pose = { kind: 'idle' }; a.hp = a.max; a.alive = true; a.shield = 0; a.dim = opts.dim ?? 1; a.face = u.side === 0 ? 1 : -1; a.selected = opts.selected === u.uid; a.raised = a.selected ? 1 : 0;
      }
    });
  }
  clearUnits() { this.whenReady(() => { for (const a of this.actors.values()) a.destroy(); this.actors.clear(); this.fx.clear(); this.pb = null; for (const l of this.labels) l.t.destroy(); this.labels = []; }); }
  /** screen position of a unit's feet in CSS pixels (for DOM overlays) */
  feet(uid: number): { x: number; y: number } | null { const a = this.actors.get(uid); if (!a || !this.proj) return null; const L = a.logical(this.clock), P = this.proj.at(L.x, L.y); return { x: P.x / this.dpr, y: P.y / this.dpr }; }
  /** start playing a fought round; the roster given is what stands on the board at tick 0 */
  play(result: BattleResult, units: ViewUnit[], onDone: (r: BattleResult) => void) {
    this.whenReady(() => {
      this.clearUnits(); this.fx.clear(); this.actors.forEach(a => a.destroy()); this.actors.clear();
      for (const u of units) { const st = statsOf(u.def, u.rank), a = new Actor(this, u, this.art, st.hp, st.hp, UNIT[u.def].energy); a.dim = u.side === 1 ? 0 : 1; this.actors.set(u.uid, a); }
      this.pb = new Playback(result); this.pb.speed = this.opts.speed; this.base = this.clock; this.onDone = onDone;
    });
  }
  pause(on: boolean) { if (this.pb) this.pb.paused = on; }
  get paused() { return !!this.pb?.paused; }
  step() { if (this.pb) { this.pb.paused = true; this.consume(this.pb.step()); } }
  skip() { if (this.pb) this.consume(this.pb.settle()); }
  setSpeed(s: 1 | 1.5 | 2) { this.opts = { ...this.opts, speed: s }; if (this.pb) this.pb.speed = s; }
  get playing() { return !!this.pb && !this.pb.finished; }

  /* ---------------------------------------------------------------------------- layout */
  private layout() {
    if (!this.proj) return;
    const W = this.cssW * this.dpr, H = this.cssH * this.dpr, tex = this.textures.get('cv-arena').getSourceImage(), k = Math.max(W / tex.width, H / tex.height) * 1.04;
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
  private text(msg: string, uid: number, color: string, t0: number, dur = 18, size = 1, rise = 1) {
    let tx = this.texts.pop(); if (!tx) tx = this.add.text(0, 0, '', { fontFamily: 'Segoe UI, system-ui, sans-serif', fontStyle: '800' }).setOrigin(0.5).setDepth(60);
    tx.setText(msg).setColor(color).setFontSize(Math.round(20 * size * this.dpr)).setStroke('#05060c', Math.round(4 * this.dpr)).setVisible(true).setAlpha(1); this.labels.push({ t: tx, t0, dur, uid, rise });
  }
  private apply(e: BEvent) {
    const T = this.base + e.tick, a = this.actors.get(e.actor), tg = this.actors.get(e.target), ev = this.pb!.result.events, reduced = this.opts.reducedEffects;
    const faceTo = (x: Actor | undefined, y: Actor | undefined) => { if (!x || !y) return; const ax = x.logical(T).x, bx = y.logical(T).x; if (Math.abs(ax - bx) > 0.05) x.face = bx >= ax ? 1 : -1; };
    switch (e.kind) {
      case 'spawn': if (a) { a.hp = e.hp; a.energy = e.energy; } break;
      case 'move': if (a) { a.cell = e.from; a.setPose({ kind: 'move', t0: T, dur: e.dur, from: e.from, to: e.to }); const f = this.faceCells(e.from, e.to); if (f) a.face = f; } break;
      case 'attack': if (a) { faceTo(a, tg); a.setPose({ kind: 'attack', t0: T, dur: e.dur }); if (tg && a.def.range > 1 && !reduced) { this.fx.bolt(T + e.dur * 0.5, e.dur * 0.5, a.u.uid, tg.u.uid, BOLT(a.def.id), 0.9); } } break;
      case 'cast': if (a) {
        faceTo(a, tg); a.setPose({ kind: 'cast', t0: T, dur: e.dur }); a.energy = 0; this.text(a.def.ability.name.toUpperCase(), a.u.uid, '#ffe9b0', T, 30, 0.85, 1.6);
        const at = e.tick + e.dur, fam = a.def.ability.family, hits = ev.filter(x => x.tick === at && x.actor === e.actor && (x.kind === 'hit' || x.kind === 'heal' || x.kind === 'shield')), c = TINT[fam], t1 = this.base + at;
        const first = hits[0] ? hits[0].target : e.target;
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
          case 'dash': case 'shield': case 'zone': break;
        }
      } break;
      case 'hit': if (tg) {
        tg.hp = e.hp; tg.energy = e.energy; tg.shield = Math.max(0, tg.shield - e.absorbed); tg.flash = 1;
        const arc = a?.def.type === 'arcane'; this.text(String(e.amount), tg.u.uid, e.ability ? '#ffd27a' : arc ? '#d9b8ff' : '#fff4e0', T, 20, e.ability ? 1.2 : 1);
        if (!reduced) { this.fx.burst(T, 8, tg.u.uid, arc ? 0xb48cff : 0xffe2a0, e.ability ? 10 : 6, e.ability ? 1.3 : 0.9); }
        if (tg.alive && tg.pose.kind !== 'attack' && tg.pose.kind !== 'cast' && e.hp > 0) tg.setPose({ kind: 'hurt', t0: T });
      } break;
      case 'miss': if (a) this.text('MISS', e.actor, '#9fb0c4', T, 14, 0.8); break;
      case 'heal': if (tg) { tg.hp = e.hp; this.text(`+${e.amount}`, tg.u.uid, '#9dffb4', T, 22, 1); } break;
      case 'shield': if (tg) { if (e.amount >= 0) { tg.shield += e.amount; this.fx.dome(T, 22, tg.u.uid, 0xffe08a); } else tg.shield = Math.max(0, tg.shield + e.amount); } break;
      case 'stun': if (tg) { tg.stunUntil = T + e.dur; tg.status.stun = T + e.dur; this.text('STUNNED', tg.u.uid, '#c9a5ff', T, 26, 0.8); } break;
      case 'status': if (tg) { const st = STATUS[e.ability]; if (st) { tg.status[e.ability] = T + e.dur; if (e.ability === 'stun') tg.stunUntil = T + e.dur; this.text(st.label, tg.u.uid, '#' + st.c.toString(16).padStart(6, '0'), T, 26, 0.75); if (!reduced) this.fx.ring(T, 12, tg.u.uid, st.c, 0.6, 3, 'chest'); } } break;
      case 'energy': if (tg) tg.energy = e.energy; break;
      case 'dash': if (a) { faceTo(a, tg); a.cell = e.from; a.setPose({ kind: 'move', t0: T, dur: 3, from: e.from, to: e.to }); if (!reduced) this.fx.burst(T, 8, a.u.uid, TINT.dash, 6, 1.1); } break;
      case 'knock': if (tg) { tg.cell = e.from; tg.setPose({ kind: 'move', t0: T, dur: 4, from: e.from, to: e.to }); if (!reduced) this.fx.ring(T, 10, tg.u.uid, TINT.knock, 0.6, 3); } break;
      case 'zone': if (!reduced || true) this.fx.zone(T, e.dur, e.cell, e.amount, a ? TINT.zone : TINT.zone); break;
      case 'summon': { const own = this.actors.get(e.target), d = defOf(e.ability); if (own && !this.actors.has(e.actor)) { const u: ViewUnit = { uid: e.actor, def: d.id, rank: 1, side: own.u.side, cell: e.cell }, n = new Actor(this, u, this.art, e.hp, e.amount, d.energy); n.dim = 1; n.face = own.face; this.actors.set(e.actor, n); this.fx.halo(T, 14, e.actor, TINT.summon); } } break;
      case 'expire': if (a) { a.alive = false; a.hp = 0; a.setPose({ kind: 'dead', t0: T }); if (!reduced) this.fx.burst(T, 10, a.u.uid, TINT.summon, 6, 1); } break;
      case 'interrupt': if (a && a.alive) a.setPose({ kind: 'idle' }); break;
      case 'death': if (a) { a.alive = false; a.hp = 0; a.setPose({ kind: 'dead', t0: T }); this.fx.burst(T, 14, a.u.uid, 0xffffff, 10, 1.6); } break;
      case 'end': break;
    }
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
      this.settle(a, T); a.flash = Math.max(0, a.flash - dt / 160);
      if (this.pb && a.u.side === 1 && a.dim < 1) { a.dim = Math.min(1, a.dim + dt / 450); a.raised = (1 - a.dim) * 5; }
      else if (!this.pb) a.raised = a.selected ? 1.0 + (reduced ? 0 : 0.35 * Math.sin(T * 0.3)) : a.hover ? 0.5 : 0;
      a.draw(T, this.proj, this.dpr, this.opts.reducedEffects || reduced);
    }
    this.drawBoard(T); this.fx.update(T, { anchor: this.anchor, cell: this.cellAt, dpr: this.dpr, reduced: this.opts.reducedEffects });
    this.drawAmbient(T); this.drawLabels(T);
  }
  private settle(a: Actor, T: number) { const p = a.pose; if (p.kind === 'move' && T >= p.t0 + p.dur) { a.cell = p.to; a.setPose({ kind: 'idle' }); } }
  private drawLabels(T: number) {
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i], k = (T - l.t0) / l.dur; if (k >= 1) { l.t.setVisible(false); this.texts.push(l.t); this.labels.splice(i, 1); continue; }
      const A = this.anchor(l.uid, 'head'); if (!A) { l.t.setVisible(false); continue; } if (k < 0) { l.t.setVisible(false); continue; }
      const rise = this.opts.reducedMotion ? 0 : k * 34 * this.dpr * l.rise; l.t.setVisible(true).setPosition(A.x, A.y - 20 * this.dpr - rise).setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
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
    for (let i = 0; i < 26; i++) { const ph = (i * 0.6180339) % 1, kk = (T * 0.0035 + ph) % 1, x = ((ph * 977) % 1) * W + Math.sin(T * 0.01 + i) * 16 * this.dpr, y = H * 0.9 - kk * H * 0.7; m.fillStyle(i % 3 === 0 ? 0x7fe6ff : 0xffd98a, 0.35 * Math.sin(kk * Math.PI)).fillCircle(x, y, (1 + (i % 3) * 0.7) * this.dpr); }
  }
  private drawBoard(T: number) {
    const g = this.board as unknown as LooseG, p = this.proj; g.clear();
    const corner = (x: number, y: number) => p.at(x, y), pad = 0.62, slab = p.cw * 0.2;
    const P = [corner(-pad, -pad * 0.9), corner(6.5 + pad, -pad * 0.9), corner(6.5 + pad, 7 * 0.8660254 + pad * 0.9), corner(-pad, 7 * 0.8660254 + pad * 0.9)];
    g.fillStyle(0x000000, 0.35).fillPoints(P.map(q => ({ x: q.x, y: q.y + slab * 1.7 })), true);
    g.fillStyle(0x1b1426, 1).fillPoints([P[3], P[2], { x: P[2].x, y: P[2].y + slab }, { x: P[3].x, y: P[3].y + slab }], true);
    g.fillStyle(0x0f0b18, 1).fillPoints(P, true); g.lineStyle(Math.max(2, p.cw * 0.03), 0xc99a4a, 0.95).strokePoints(P, true); g.lineStyle(1, 0xffe3a0, 0.5).strokePoints(P, true);
    const fl = [p.at(-0.55, 3.031), p.at(7.05, 3.031)]; g.lineStyle(Math.max(2, p.cw * 0.025), 0xffe3a0, 0.55).lineBetween(fl[0].x, fl[0].y, fl[1].x, fl[1].y);
    const legal = new Set(this.marks.legal), bad = new Set(this.marks.illegal);
    for (let id = 0; id < 56; id++) {
      const k = p.corners(id), near = (p.flip ? id < 28 : id >= 28), mine = near;
      const row = Math.floor(id / 7), shade = ((id % 7) + row) % 2 ? 1 : 0;
      g.fillStyle(mine ? (shade ? 0x3b2f5e : 0x34294f) : (shade ? 0x1c1630 : 0x171127), 1).fillPoints(k, true);
      g.lineStyle(1.3 * this.dpr, mine ? 0x7ee6d2 : 0xc99a4a, mine ? 0.38 : 0.3).strokePoints(k, true);
      if (id === this.marks.hover) { g.fillStyle(0xffffff, 0.12).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0xffffff, 0.8).strokePoints(k, true); }
      if (legal.has(id)) { const pulse = this.opts.reducedMotion ? 0.3 : 0.25 + 0.08 * Math.sin(T * 0.25); g.fillStyle(0x4ee0c9, pulse).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0x7ff0e0, 0.9).strokePoints(k, true); }
      if (bad.has(id)) { g.fillStyle(0xff4a3c, 0.14).fillPoints(k, true); g.lineStyle(2 * this.dpr, 0xff8a7a, 0.9).strokePoints(k, true); const c = p.cell(id), r = p.cw * 0.16; g.lineBetween(c.x - r, c.y - r * 0.6, c.x + r, c.y + r * 0.6); g.lineBetween(c.x - r, c.y + r * 0.6, c.x + r, c.y - r * 0.6); }
      if (id === this.marks.selected) { g.lineStyle(3.5 * this.dpr, 0xffe08a, 1).strokePoints(k, true); g.fillStyle(0xffe08a, 0.14).fillPoints(k, true); }
      if (id === this.marks.cursor) { g.lineStyle(3 * this.dpr, 0xffffff, 1).strokePoints(k, true); g.lineStyle(1.5 * this.dpr, 0x05060c, 1).strokePoints(k.map(q => ({ x: q.x, y: q.y })), true); }
    }
  }
  /** the world is only rebuilt by React remount; this releases everything on teardown */
  shutdown() { for (const a of this.actors.values()) a.destroy(); this.actors.clear(); this.fx?.clear(); }
}
