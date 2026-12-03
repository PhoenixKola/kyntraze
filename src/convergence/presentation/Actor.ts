/** One unit on the board. It only draws: position, pose and bars come from the playback of core events, never from a callback deciding damage. Positions are kept in cell units and projected every frame, so resize and flip never desync. */
import Phaser from 'phaser';
import { centre } from '../core/hex';
import { defOf, type UnitDef } from '../content/units';
import { type ArtTables, type Clip } from './art';
import type { Projection } from './project';

export const DT = 1 / 20;   // seconds per core tick
export interface ViewUnit { uid: number; def: string; rank: 1 | 2 | 3; side: 0 | 1; cell: number }
type Pose = { kind: 'idle' } | { kind: 'move'; t0: number; dur: number; from: number; to: number } | { kind: 'attack'; t0: number; dur: number } | { kind: 'cast'; t0: number; dur: number } | { kind: 'hurt'; t0: number } | { kind: 'dead'; t0: number };

export class Actor {
  readonly def: UnitDef; readonly spr: Phaser.GameObjects.Sprite; readonly shadow: Phaser.GameObjects.Ellipse; readonly bars: Phaser.GameObjects.Graphics; readonly ring: Phaser.GameObjects.Ellipse;
  pose: Pose = { kind: 'idle' }; cell: number; hp: number; max: number; shield = 0; energy: number; alive = true; face: 1 | -1; stunUntil = -1; /** status kind -> sim tick it ends */ status: Record<string, number> = {}; raised = 0; selected = false; hover = false; dim = 1;
  /** a brief shake/brightening after a hit, decays on its own */ flash = 0; hitUntil = 0; private seed = Math.random();
  constructor(scene: Phaser.Scene, readonly u: ViewUnit, private readonly art: ArtTables, hp: number, max: number, energy: number) {
    this.def = defOf(u.def); this.cell = u.cell; this.hp = hp; this.max = max; this.energy = energy; this.face = u.side === 0 ? 1 : -1;
    const key = this.def.hero ? this.art.heroes[this.def.hero].Idle!.key : `cv-foe-${this.def.foe}`;
    this.shadow = scene.add.ellipse(0, 0, 10, 4, 0x000000, 0.45).setDepth(2);
    this.ring = scene.add.ellipse(0, 0, 10, 4).setStrokeStyle(2, u.side === 0 ? 0x6fe7d6 : 0xff8a5c, 0.9).setFillStyle(u.side === 0 ? 0x2fb7b0 : 0xe0562c, 0.16).setDepth(2.2);
    this.spr = scene.add.sprite(0, 0, key, 0).setDepth(10);
    this.bars = scene.add.graphics().setDepth(40);
  }
  destroy() { this.spr.destroy(); this.shadow.destroy(); this.bars.destroy(); this.ring.destroy(); }
  setPose(p: Pose) { this.pose = p; }
  /** logical position in cell units at sim time `t` (ticks) */
  logical(t: number): { x: number; y: number } {
    const a = centre(this.cell);
    if (this.pose.kind === 'move') { const b = centre(this.pose.to), k = Math.min(1, Math.max(0, (t - this.pose.t0) / this.pose.dur)), e = k; return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }; }
    return a;
  }
  private foeFrame(t: number): number {
    const f = this.art.foes[this.def.foe!].frames, p = this.pose;
    if (p.kind === 'dead') return f.death[Math.min(f.death.length - 1, Math.floor(((t - p.t0) * DT) * 12))];
    if (p.kind === 'hurt') return f.hurt;
    if (p.kind === 'attack' || p.kind === 'cast') { const k = (t - p.t0) / p.dur; return k < 1 ? f.windup : k < 1.35 ? f.strike : f.idle; }
    if (p.kind === 'move') return f.walk[Math.floor(((t - p.t0) * DT) * 8) % f.walk.length];
    return this.def.familiar ? Math.floor(t * DT * 6 + this.seed * 4) % 4 : f.idle;
  }
  private heroFrame(c: Clip, t: number, impactAt?: number, t0?: number): number {
    if (impactAt !== undefined && t0 !== undefined) {
      const rel = Math.max(0, Math.min(1, (t - t0) / Math.max(1, impactAt - t0))), before = rel * c.release;
      if (t < impactAt) return Math.min(c.frames - 1, Math.floor(before));
      return Math.min(c.frames - 1, Math.floor(c.release + (t - impactAt) * DT * c.fps));
    }
    return 0;
  }
  /** the clip and frame for the current pose; returns false when the pose has run its course (back to idle) */
  private heroClip(t: number): { c: Clip; f: number; done: boolean } {
    const set = this.art.heroes[this.def.hero!], p = this.pose;
    if (p.kind === 'dead') { const c = set.Death!; return { c, f: Math.min(c.frames - 1, Math.floor((t - p.t0) * DT * c.fps)), done: false }; }
    if (p.kind === 'hurt') { const c = set.Hurt!, f = Math.floor((t - p.t0) * DT * c.fps); return { c, f: Math.min(c.frames - 1, f), done: f >= c.frames }; }
    if (p.kind === 'attack') { const c = set.BasicPunch!, f = this.heroFrame(c, t, p.t0 + p.dur, p.t0); return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur }; }
    if (p.kind === 'cast') { const c = set.Cast ?? set.BasicPunch!, f = this.heroFrame(c, t, p.t0 + p.dur, p.t0); return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur }; }
    if (p.kind === 'move') { const c = set.Run!; return { c, f: Math.floor((t - p.t0) * DT * c.fps) % c.frames, done: false }; }
    const c = set.Idle!; return { c, f: Math.floor((t * DT + this.seed * 3) * c.fps) % c.frames, done: false };
  }
  /** draw at sim time `t` (ticks) with the given projection and device scale */
  draw(t: number, proj: Projection, dpr: number, reduced: boolean) {
    const L = this.logical(t), P = proj.at(L.x, L.y), cw = proj.cw, s = P.s / cw;   // depth scale
    const hero = !!this.def.hero; let ox = 0.5, oy = 0.97, k = 1, frame = 0, key: string;
    if (hero) { const r = this.heroClip(t); if (r.done && this.pose.kind !== 'dead') this.pose = { kind: 'idle' }; const { c, f } = this.heroClip(t); key = c.key; frame = f; ox = c.ox; oy = c.oy; k = (this.def.h * cw) / (c.fh * c.oy); }
    else { const fa = this.art.foes[this.def.foe!]; key = `cv-foe-${this.def.foe}`; frame = this.foeFrame(t); ox = fa.ox; oy = fa.oy; k = (this.def.h * cw) / (fa.fh * fa.oy); if (this.pose.kind === 'attack' || this.pose.kind === 'cast') { const q = this.pose; if (t > q.t0 + q.dur * 1.35) this.pose = { kind: 'idle' }; } if (this.pose.kind === 'hurt' && t > this.pose.t0 + 5) this.pose = { kind: 'idle' }; }
    if (this.spr.texture.key !== key) this.spr.setTexture(key);
    this.spr.setFrame(frame).setOrigin(ox, oy).setScale(k * s, k * s).setFlipX(this.face < 0);
    const bob = !hero && this.art.foes[this.def.foe!].hover && !reduced && this.alive ? Math.sin(t * 0.17 + this.seed * 6) * 0.03 * cw * s : 0, lift = this.raised * 10 * s * dpr + bob, shake = this.flash > 0 && !reduced ? Math.sin(t * 2.7) * 2 * dpr : 0;
    this.spr.setPosition(P.x + shake, P.y - lift).setDepth(10 + P.y / 1000).setAlpha((this.def.summon ? 0.82 : 1) * (this.alive ? this.dim : Math.max(0, Math.min(1, 1 - ((t - (this.pose.kind === 'dead' ? this.pose.t0 : t)) * DT - 0.9) / 0.6)) * this.dim));
    if (this.flash > 0) this.spr.setTint(0xffd0c0); else this.spr.clearTint();
    const w = cw * s * 0.78; this.shadow.setPosition(P.x, P.y + cw * 0.02).setSize(w * (1 - lift * 0.0004), cw * s * 0.28).setDepth(2).setAlpha(this.alive ? 0.5 : 0.25);
    this.ring.setPosition(P.x, P.y).setSize(w * 1.02, cw * s * 0.34).setVisible(this.alive).setAlpha(this.selected ? 1 : this.hover ? 0.9 : 0.55).setStrokeStyle(this.selected ? 3 : 2, this.u.side === 0 ? (this.selected ? 0xffe08a : 0x6fe7d6) : 0xff8a5c, 0.9);
    this.bars.clear(); if (!this.alive) return;
    const top = P.y - this.def.h * cw * s - 8 * dpr - lift, bw = Math.max(34 * dpr, cw * s * 0.72), bh = Math.max(5 * dpr, cw * 0.065), x0 = P.x - bw / 2;
    this.bars.fillStyle(0x05060c, 0.8).fillRoundedRect(x0 - 1.5, top - 1.5, bw + 3, bh + 3 + bh * 0.55 + 1, 3);
    this.bars.fillStyle(0x2a1620, 1).fillRect(x0, top, bw, bh); this.bars.fillStyle(this.u.side === 0 ? 0x4ee0c9 : 0xff6a4a, 1).fillRect(x0, top, bw * Math.max(0, this.hp) / this.max, bh);
    if (this.shield > 0) this.bars.fillStyle(0xffe08a, 0.95).fillRect(x0, top - bh * 0.35, bw * Math.min(1, this.shield / this.max), bh * 0.35 + 1);
    this.bars.fillStyle(0x14102a, 1).fillRect(x0, top + bh + 2, bw, bh * 0.55); this.bars.fillStyle(0xb48cff, 1).fillRect(x0, top + bh + 2, bw * Math.min(1, this.energy / 100), bh * 0.55);
    for (let i = 0; i < this.u.rank - 1; i++) this.bars.fillStyle(0xffe08a, 1).fillCircle(x0 + bw + 6 * dpr, top + bh / 2 - i * 8 * dpr + (this.u.rank - 2) * 4 * dpr, 3 * dpr);
    const PIP: Record<string, number> = { stun: 0xc9a5ff, root: 0x7fe6ff, slow: 0x6fa8ff, expose: 0xff6a8a, mark: 0xb56bff }; let n = 0;
    for (const k of Object.keys(PIP)) if ((this.status[k] ?? -1) > t) { this.bars.fillStyle(PIP[k], 1).fillCircle(x0 + 4 * dpr + n * 9 * dpr, top - 7 * dpr, 3.4 * dpr); this.bars.lineStyle(1 * dpr, 0x05060c, 0.9).strokeCircle(x0 + 4 * dpr + n * 9 * dpr, top - 7 * dpr, 3.4 * dpr); n++; }
  }
}
