import Phaser from 'phaser';
import type { Enemy, GameState } from '../../sim/GameState';
import { isRival, groundDy } from '../../content/enemies';
import { RIVALS, isRivalId } from '../../nemesis/rivals';
import { COMP, MODE } from '../../nemesis/core';
import type { RivalDef, RivalId } from '../../nemesis/types';
import { FxPool } from './fxPool';
import { bossFxKey } from './bossRenderer';
import { B17_NAMES } from './bossPresentation';
import { kick } from './cameraKick';

/** B67 rival art: per rival three body sheets (one per stage), a companion sheet, a fusion sheet and a transformation sheet, all 4-column pose grids authored east-facing (mirrored for west) and cut by art/nemesis/process_b67.py. Sheets load on first use so no other mode pays for them. */
export interface SheetInfo { frame_width: number; frame_height: number; origin_px: [number, number]; frames: number; columns: number; /** the standing height inside the frame (px): scale = displayHeight / stand_px */ stand_px: number }
export interface RivalManifest { sheets: Record<string, SheetInfo> }
export const RIVAL_SHEETS = ['body0', 'body1', 'body2', 'comp', 'fusion', 'trans'] as const;
export const rivalSheetKey = (id: string, n: string) => `rival-${id}-${n}`;
export const rivalSheetUrl = (id: string, n: string) => `/art/rivals/${id}/${n}.webp`;
export const rivalManifestUrl = (id: string) => `/art/rivals/${id}/manifest.json`;
const b17 = (n: (typeof B17_NAMES)[number]) => bossFxKey('b17/' + n);
const HERO_H = 120, COMP_H = 58;
const hex = (s: string) => parseInt(s.replace('#', ''), 16);

/** pose index meaning per sheet kind (the same grid positions the prompts ask for) */
export const POSE = {
  body: { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], windup: 8, strike: 9, recover: 10, hit: 11, brace: 12, cast: 13, intro: 14, defeat: 15 },
  comp: { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], windup: 8, strike: 9, recover: 10, hit: 11, merge: [12, 13], reform: [14, 15] },
  fusion: { idle: [0, 1], move: [2, 3], windup: 4, strike: 5, recover: 6, hit: 7, swindup: 8, sstrike: 9, finish: [10, 11], merge: [12, 13], reform: [14, 15] },
} as const;

interface Ghost { spr: Phaser.GameObjects.Sprite; age: number; life: number; baseY: number }
interface Live { id: number; kind: RivalId; sprite: Phaser.GameObjects.Sprite; glow: Phaser.GameObjects.Sprite; comp: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Image; compShadow: Phaser.GameObjects.Image; t: number; hp: number; flash: number; lastX: number; lastY: number; moving: number; clock: number; prevStage: number; prevFuse: number; cLast: { x: number; y: number }; cMove: number }

export class RivalRenderer {
  private readonly manifests = new Map<string, RivalManifest>();
  private readonly pending = new Set<string>();
  private readonly ready = new Set<string>();
  private live: Live | null = null;
  private ghost: Ghost | null = null;
  private readonly pool: FxPool;
  private lastEvent = 0;
  constructor(private readonly scene: Phaser.Scene) { this.pool = new FxPool(scene, 80); }

  /** QA: sheet state and the number of live sprites */
  stats() { return { rival: this.live ? 1 : 0, ghost: this.ghost ? 1 : 0, ready: [...this.ready], pending: [...this.pending] }; }

  private ensure(id: RivalId): boolean {
    if (this.ready.has(id)) return true;
    if (this.pending.has(id)) return false;
    this.pending.add(id);
    const sc = this.scene, key = `rival-manifest-${id}`;
    const loadSheets = () => {
      const m = sc.cache.json.get(key) as RivalManifest | undefined;
      if (!m) { this.pending.delete(id); return; }
      this.manifests.set(id, m);
      for (const n of RIVAL_SHEETS) { const si = m.sheets[n]; if (si && !sc.textures.exists(rivalSheetKey(id, n))) sc.load.spritesheet(rivalSheetKey(id, n), rivalSheetUrl(id, n), { frameWidth: si.frame_width, frameHeight: si.frame_height, endFrame: si.frames - 1 }); }
      sc.load.once(Phaser.Loader.Events.COMPLETE, () => { this.pending.delete(id); this.ready.add(id); });
      sc.load.start();
    };
    if (sc.cache.json.exists(key)) loadSheets(); else { sc.load.json(key, rivalManifestUrl(id)); sc.load.once(Phaser.Loader.Events.COMPLETE, loadSheets); sc.load.start(); }
    return false;
  }
  private sheet(id: RivalId, n: string, scale: number) {
    const si = this.manifests.get(id)!.sheets[n];
    return this.scene.add.sprite(0, 0, rivalSheetKey(id, n), 0).setOrigin(si.origin_px[0] / si.frame_width, si.origin_px[1] / si.frame_height).setScale(scale);
  }
  private info(id: RivalId, n: string) { return this.manifests.get(id)!.sheets[n]; }
  private scaleOf(id: RivalId, n: string, h: number, def: RivalDef) { return (h * def.scale) / this.info(id, n).stand_px; }

  private events(state: GameState, reduced: boolean) {
    for (const ev of state.enemyEvents) {
      if (ev.id <= this.lastEvent) continue; this.lastEvent = ev.id;
      if (!isRival(ev.enemy as never)) continue;
      const def = RIVALS[ev.enemy as RivalId], glow = hex(def.palette.glow);
      if (ev.kind === 'enemy_phase') {
        this.pool.spawn({ key: b17('halo'), x: ev.x, y: ev.y - 20, depth: 10, life: 0.8, blend: 'add', tint: glow, s0: 0.6, s1: 4.2, a0: 0.9, a1: 0 });
        this.pool.spawn({ key: b17('core_flash'), x: ev.x, y: ev.y - 40, depth: 10.6, life: 0.55, blend: 'add', tint: glow, s0: 0.5, s1: 2.0, a0: 1, a1: 0 });
        kick(this.scene.cameras.main, 240, 0.0035, reduced);
      } else if (ev.kind === 'nemesis' && ev.tag) {
        const k = ev.tag.split(':')[0];
        if (k === 'fusion' || k === 'reform') { this.pool.spawn({ key: b17('halo'), x: ev.x, y: ev.y - 50, depth: 10.4, life: 0.9, blend: 'add', tint: glow, s0: 0.5, s1: 3.0, a0: 0.9, a1: 0 }); kick(this.scene.cameras.main, 160, 0.003, reduced); }
        else if (k === 'clash') { this.pool.spawn({ key: b17('halo'), x: ev.x, y: ev.y - 20, depth: 10.2, life: 0.7, blend: 'add', tint: 0xffffff, s0: 0.6, s1: 5, a0: 1, a1: 0 }); kick(this.scene.cameras.main, 220, 0.004, reduced); }
      } else if (ev.kind === 'enemy_death' && ev.tag === 'boss' && isRivalId(ev.enemy) && this.manifests.has(ev.enemy) && this.ready.has(ev.enemy)) this.startDeath(ev.enemy, ev.x, ev.y, def);
    }
  }

  private startDeath(id: RivalId, x: number, y: number, def: RivalDef) {
    this.ghost?.spr.destroy();
    const spr = this.sheet(id, 'body0', this.scaleOf(id, 'body0', HERO_H, def)).setFrame(POSE.body.defeat);
    if (this.live) spr.setTexture(rivalSheetKey(id, `body${Math.min(2, this.live.prevStage)}`), POSE.body.defeat);
    spr.setFlipX(this.live ? this.live.sprite.flipX : false).setPosition(Math.round(x), Math.round(y + groundDy(RIVALS[id].radius))).setDepth(6.1);
    this.ghost = { spr, age: 0, life: 2.6, baseY: spr.y };
  }

  sync(state: GameState, dtIn: number, reduced: boolean) {
    const running = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory';
    const dt = running ? Math.min(0.1, dtIn) : 0;
    this.events(state, reduced);
    const e = state.enemies.find(o => isRival(o.kind) && o.hp > 0 && o.ex) ?? null;
    if (e) { const id = e.kind as RivalId; if (this.ensure(id)) this.draw(state, e, id, dt, reduced); else this.hide(); } else this.drop();
    if (this.ghost) { const g = this.ghost; g.age += dt; const u = g.age / g.life; if (u >= 1) { g.spr.destroy(); this.ghost = null; } else g.spr.setAlpha(u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3).setY(Math.round(g.baseY + Math.min(1, u * 3) * 6)); }
    this.pool.update(dt);
  }

  private hide() { if (this.live) { this.live.sprite.setVisible(false); this.live.glow.setVisible(false); this.live.comp.setVisible(false); this.live.shadow.setVisible(false); this.live.compShadow.setVisible(false); } }
  private drop() { const l = this.live; if (!l) return; l.sprite.destroy(); l.glow.destroy(); l.comp.destroy(); l.shadow.destroy(); l.compShadow.destroy(); this.live = null; }

  private blob(): Phaser.GameObjects.Image {
    const key = 'rival-shadow';
    if (!this.scene.textures.exists(key)) { const g = this.scene.make.graphics({ x: 0, y: 0 }, false); g.fillStyle(0x000000, 1).fillEllipse(64, 24, 128, 48); g.generateTexture(key, 128, 48); g.destroy(); }
    return this.scene.add.image(0, 0, key).setDepth(2.4).setAlpha(0.34);
  }

  private draw(state: GameState, e: Enemy, id: RivalId, dt: number, reduced: boolean) {
    const def = RIVALS[id], ns = e.ex!, p = state.player;
    if (!this.live || this.live.id !== e.id) {
      this.drop();
      const sc = this.scaleOf(id, 'body0', HERO_H, def);
      this.live = { id: e.id, kind: id, sprite: this.sheet(id, 'body0', sc), glow: this.sheet(id, 'body0', sc).setBlendMode(Phaser.BlendModes.ADD).setVisible(false), comp: this.sheet(id, 'comp', this.scaleOf(id, 'comp', COMP_H, def)), shadow: this.blob(), compShadow: this.blob(), t: 0, hp: e.hp, flash: 0, lastX: e.x, lastY: e.y, moving: 0, clock: 0, prevStage: ns.stage, prevFuse: 0, cLast: { x: ns.cx, y: ns.cy }, cMove: 0 };
    }
    const L = this.live, fused = ns.fuse === 1 || ns.fuse === 2, stage = Math.max(0, Math.min(2, ns.stage));
    L.t += dt; if (e.hp < L.hp) L.flash = 0.12; L.hp = e.hp; L.flash = Math.max(0, L.flash - dt);
    const mv = Math.hypot(e.x - L.lastX, e.y - L.lastY) / Math.max(0.001, dt || 1); L.lastX = e.x; L.lastY = e.y; L.moving = dt > 0 ? L.moving * 0.8 + (mv > 24 ? 1 : 0) * 0.2 : L.moving;
    const target = state.player, faceTo = ns.mv >= 0 && ns.mode >= MODE.telegraph && ns.mode <= MODE.commit ? ns.fx : target.x - e.x;
    if (Math.abs(faceTo) > 6) L.sprite.setFlipX(faceTo < 0);
    const sheetName = fused ? 'fusion' : ns.mode === MODE.phase ? 'trans' : `body${stage}`, tex = rivalSheetKey(id, sheetName);
    const move = L.moving > 0.45, fps = 6, tick = Math.floor(L.t * fps);
    const m = ns.mv >= 0 ? def.moves[ns.mv] : null, special = !!m && (m.role === 'ultimate' || m.role === 'fusion');
    let frame = 0;
    if (sheetName === 'trans') { const u = Math.max(0, Math.min(0.999, ns.mt / 1.4)), base = ns.stage >= 2 ? 4 : 0; frame = base + Math.min(3, Math.floor(u * 4)); }
    else if (fused) {
      const P = POSE.fusion;
      if (ns.mode === MODE.stagger) frame = P.hit; else if (ns.mode === MODE.telegraph) frame = special ? P.swindup : P.windup; else if (ns.mode === MODE.commit) frame = special ? P.sstrike : P.strike; else if (ns.mode === MODE.recovery) frame = special ? P.finish[Math.min(1, Math.floor(ns.mt * 2))] : P.recover; else frame = (move ? P.move : P.idle)[tick % 2];
    } else {
      const P = POSE.body;
      if (ns.mode === MODE.intro) frame = ns.mt < 0.5 ? P.idle[0] : P.intro;
      else if (ns.mode === MODE.defeat || ns.mode === MODE.abort) frame = ns.mode === MODE.defeat ? P.defeat : P.idle[tick % 4];
      else if (ns.mode === MODE.stagger || (L.flash > 0 && ns.mode !== MODE.commit)) frame = P.hit;
      else if (ns.mode === MODE.telegraph) frame = !m ? P.idle[0] : m.role === 'ultimate' ? P.cast : m.role === 'defense' ? P.brace : m.role === 'assist' ? P.idle[tick % 4] : P.windup;
      else if (ns.mode === MODE.commit) frame = !m ? P.idle[0] : m.role === 'ultimate' ? P.cast : m.role === 'defense' ? P.brace : m.role === 'assist' ? P.idle[0] : P.strike;
      else if (ns.mode === MODE.recovery) frame = P.recover;
      else frame = (move ? P.move : P.idle)[tick % 4];
    }
    const sc = this.scaleOf(id, sheetName === 'trans' ? 'trans' : sheetName, HERO_H, def), feetY = e.y + groundDy(e.radius);
    if (L.sprite.texture.key !== tex) L.sprite.setTexture(tex);
    const si = this.info(id, sheetName); L.sprite.setOrigin(si.origin_px[0] / si.frame_width, si.origin_px[1] / si.frame_height);
    const bob = reduced || ns.mode !== MODE.assess ? 0 : Math.sin(L.t * 4) * 1.2, wind = ns.mode === MODE.telegraph && !reduced ? Math.sin(L.t * 50) * 0.8 : 0;
    const open = ns.op > 0 || ns.mode === MODE.stagger, prot = ns.prot > 0 || ns.mode === MODE.intro;
    L.sprite.setFrame(frame).setScale(sc).setPosition(Math.round(e.x + wind), Math.round(feetY + bob)).setDepth(6.2 + (feetY / 1600) * 1.8).setAlpha(ns.mode === MODE.abort ? 0.7 : 1).clearTint();
    if (prot && !reduced) L.sprite.setTint(0xe8f6ff);
    L.shadow.setPosition(e.x, feetY + 2).setScale(Math.max(0.5, (e.radius * 2.6) / 128), 0.55).setVisible(true);
    // glow: the rival's own colour when open (the shot window), when a form lands, and during a telegraph (additive, same frame)
    const glow = hex(def.palette.glow), ga = open ? 0.26 + (reduced ? 0 : 0.1 * Math.sin(L.t * 10)) : ns.mode === MODE.telegraph ? 0.08 + 0.16 * Math.min(1, ns.mt / 0.8) : stage >= 2 ? 0.1 : 0;
    L.glow.setVisible(ga > 0).setTexture(tex).setFrame(frame).setFlipX(L.sprite.flipX).setScale(sc).setOrigin(L.sprite.originX, L.sprite.originY).setPosition(L.sprite.x, L.sprite.y).setDepth(L.sprite.depth + 0.02).setTint(glow).setAlpha(ga);
    this.companion(state, e, L, def, ns, p, dt, reduced);
    if (ns.stage !== L.prevStage) L.prevStage = ns.stage;
    if (fused && !reduced && dt > 0) { L.clock += dt; if (L.clock > 0.1) { L.clock = 0; this.pool.spawn({ key: b17('motes'), x: e.x + (Math.random() - 0.5) * 70, y: feetY - 40 - Math.random() * 80, depth: 10.4, life: 0.8, blend: 'add', tint: glow, vy: -34 - Math.random() * 30, s0: 0.22, s1: 0.08, a0: 1, a1: 0 }); } }
  }

  private companion(state: GameState, e: Enemy, L: Live, def: RivalDef, ns: Record<string, number>, p: GameState['player'], dt: number, reduced: boolean) {
    const id = L.kind, P = POSE.comp, cm = ns.cm, sc = this.scaleOf(id, 'comp', COMP_H, def);
    if (cm === COMP.gone || ns.mode === MODE.defeat || ns.mode === MODE.abort && cm === COMP.gone) { L.comp.setVisible(false); L.compShadow.setVisible(false); return; }
    const mvx = Math.hypot(ns.cx - L.cLast.x, ns.cy - L.cLast.y) / Math.max(0.001, dt || 1); L.cLast = { x: ns.cx, y: ns.cy }; L.cMove = dt > 0 ? L.cMove * 0.8 + (mvx > 30 ? 1 : 0) * 0.2 : L.cMove;
    const age = state.time - ns.cAt, tick = Math.floor(L.t * 6);
    let frame: number, alpha = 1, x = ns.cx, y = ns.cy;
    if (cm === COMP.windup) frame = P.windup; else if (cm === COMP.assist) frame = P.strike; else if (cm === COMP.recover) frame = P.recover;
    else if (cm === COMP.merge) { const u = Math.min(1, age / 0.7); frame = P.merge[u < 0.5 ? 0 : 1]; alpha = 1 - u; x = ns.cx + (e.x - ns.cx) * u; y = ns.cy + (e.y - ns.cy) * u; }
    else if (cm === COMP.reform) { const u = Math.min(1, age / 0.9); frame = P.reform[u < 0.5 ? 0 : 1]; alpha = u; }
    else frame = (L.cMove > 0.45 ? P.move : P.idle)[tick % 4];
    const face = ns.cm === COMP.windup || ns.cm === COMP.assist ? ns.fx : p.x - x;
    const gy = y + groundDy(e.radius * 0.6), si = this.info(id, 'comp');
    L.comp.setVisible(true).setOrigin(si.origin_px[0] / si.frame_width, si.origin_px[1] / si.frame_height).setFrame(frame).setFlipX(face < 0).setScale(sc).setPosition(Math.round(x), Math.round(gy)).setDepth(6.15 + (gy / 1600) * 1.8).setAlpha(alpha);
    L.compShadow.setVisible(alpha > 0.3).setPosition(x, gy + 1).setScale(0.5, 0.4).setAlpha(0.3 * alpha);
    if (cm === COMP.windup && !reduced) L.comp.setTint(hex(def.palette.glow)); else L.comp.clearTint();
  }

  destroy() { this.drop(); this.ghost?.spr.destroy(); this.ghost = null; this.pool.destroy(); }
}
