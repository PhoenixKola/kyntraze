/** One unit on the board. It only draws: position, pose and bars come from the playback of core events, never from a callback deciding damage. Positions are kept in cell units and projected every frame, so resize and flip never desync. */
import Phaser from 'phaser';
import { centre } from '../core/hex';
import { defOf, type UnitDef } from '../content/units';
import { type ArtTables, type Clip, famSheetKey } from './art';
import { HERO_FORMS, OVERDRIVE, FORM_COUNT, formOf, type HeroId } from '../content/forms';
import type { Projection } from './project';

export const DT = 1 / 20;   // seconds per core tick
/** `stage` is a hero's form, or for a familiar the form of its owner (planning and fixtures only: a real fight reads form events) */
export interface ViewUnit { uid: number; def: string; rank: 1 | 2 | 3; side: 0 | 1; cell: number; stage?: number }
interface Fly { t0: number; dur: number; from: number; to: number; out: boolean }
type Pose = { kind: 'idle' } | { kind: 'move'; t0: number; dur: number; from: number; to: number } | { kind: 'attack'; t0: number; dur: number } | { kind: 'cast'; t0: number; dur: number } | { kind: 'hurt'; t0: number } | { kind: 'dead'; t0: number };

export class Actor {
  readonly def: UnitDef; readonly spr: Phaser.GameObjects.Sprite; readonly shadow: Phaser.GameObjects.Ellipse; readonly bars: Phaser.GameObjects.Graphics; readonly ring: Phaser.GameObjects.Ellipse;
  pose: Pose = { kind: 'idle' }; cell: number; hp: number; max: number; shield = 0; energy: number; alive = true; face: 1 | -1; stunUntil = -1; /** status kind -> sim tick it ends */ status: Record<string, number> = {}; raised = 0; selected = false; hover = false; dim = 1;
  /** a brief inner light (form, merge): the tick it was lit; it fades over 160 ms of sim time */ flashAt = -1e9; hitUntil = 0; private readonly seed: number; /** the tick its battle began: idle and hover phases count from here, so a replayed log draws the same frames */ epoch = 0;
  /** the last blow: sim tick, weight 0..1, direction it pushes (+1 right) and its light. Drawn as a function of time since the blow, so seek and replay show the same */
  private hitAt = -1e9; private hitK = 0; private hitDir: 1 | -1 = 1; private hitCol = 0xffffff;
  struck(t: number, k: number, dir: 1 | -1, col = 0xffffff) { this.hitAt = t; this.hitK = Math.max(0, Math.min(1, k)); this.hitDir = dir; this.hitCol = col; }
  /** B58: current form stage, the form's transform window, Resonance and Bond (0..100), Overdrive end tick, the familiar's form sheet, and merge/reform flight */
  stage = 0; xform: { t0: number; dur: number } | null = null; res = 0; bond = 0; odUntil = -1; famStage = 0; paired = false; fly: Fly | null = null; away = false;
  aura!: Phaser.GameObjects.Graphics;
  /** P04: the last attack or cast as the core reported it (start tick, wind-up ticks, the target's cell, cast or not) and the tick a summon arrived;
   *  the body's role motion is a pure function of these and sim time, so seek and replay draw the same pose */
  swing: { t0: number; dur: number; at: { x: number; y: number } | null; cast: boolean } | null = null; born = -1e9;
  /** a step between cells is its own track: a blow or a cast landing mid-step changes the pose, never where the body is going */
  travel: { t0: number; dur: number; from: number; to: number } | null = null;
  constructor(scene: Phaser.Scene, readonly u: ViewUnit, private readonly art: ArtTables, hp: number, max: number, energy: number) {
    this.def = defOf(u.def); this.seed = ((u.uid * 9301 + 49297) % 233280) / 233280; this.cell = u.cell; this.hp = hp; this.max = max; this.energy = energy; this.face = u.side === 0 ? 1 : -1;
    const key = this.def.hero ? this.art.heroes[this.def.hero].Idle!.key : `cv-foe-${this.def.foe}`;
    this.shadow = scene.add.ellipse(0, 0, 10, 4, 0x000000, 0.45).setDepth(2);
    this.ring = scene.add.ellipse(0, 0, 10, 4).setStrokeStyle(2, u.side === 0 ? 0x6fe7d6 : 0xff8a5c, 0.9).setFillStyle(u.side === 0 ? 0x2fb7b0 : 0xe0562c, 0.16).setDepth(2.2);
    this.spr = scene.add.sprite(0, 0, key, 0).setDepth(10);
    this.bars = scene.add.graphics().setDepth(40); this.aura = scene.add.graphics().setDepth(9.5).setBlendMode(Phaser.BlendModes.ADD);
  }
  destroy() { this.spr.destroy(); this.shadow.destroy(); this.bars.destroy(); this.ring.destroy(); this.aura.destroy(); }
  get heroId(): HeroId | null { return (this.def.hero as HeroId | undefined) ?? null; }
  /** the ability the core is actually casting now: Overdrive signature, form signature, or the base kit */
  ability(t: number) { const h = this.heroId; if (!h) return this.def.ability; return t < this.odUntil ? OVERDRIVE[h].ability : this.stage ? formOf(h, this.stage).ability : this.def.ability; }
  range() { const h = this.heroId; return h && this.stage ? formOf(h, this.stage).range ?? this.def.range : this.def.range; }
  get formName() { const h = this.heroId; return h ? HERO_FORMS[h][Math.min(this.stage, FORM_COUNT[h] - 1)].name : this.def.name; }
  /** still in the middle of its own attack or cast at tick t (the same test drawing uses to return to idle, without changing anything) */
  acting(t: number): boolean { const p = this.pose; if (p.kind !== 'attack' && p.kind !== 'cast') return false; return this.def.hero ? !this.heroClip(t).done : t <= p.t0 + p.dur * 1.35; }
  setPose(p: Pose) { this.pose = p; if (p.kind === 'move') this.travel = { t0: p.t0, dur: p.dur, from: p.from, to: p.to }; }
  /** logical position in cell units at sim time `t` (ticks) */
  logical(t: number): { x: number; y: number } {
    const a = centre(this.cell);
    if (this.fly) { const f = this.fly, k = Math.min(1, Math.max(0, (t - f.t0) / f.dur)), e = k * k * (3 - 2 * k), A = centre(f.from), B = centre(f.to); return { x: A.x + (B.x - A.x) * e, y: A.y + (B.y - A.y) * e - Math.sin(k * Math.PI) * 0.45 }; }
    const tr = this.travel; if (tr) { const A = centre(tr.from), b = centre(tr.to), k = Math.min(1, Math.max(0, (t - tr.t0) / tr.dur)); return { x: A.x + (b.x - A.x) * k, y: A.y + (b.y - A.y) * k }; }
    return a;
  }
  /** role motion at sim time t: an offset in cell units toward the target, squash, and a tilt (radians, toward the target) */
  private motion(t: number, L: { x: number; y: number }): { dx: number; dy: number; sx: number; sy: number; rot: number } {
    const out = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 }, born = (t - this.born) * DT;
    if (born >= 0 && born < 0.45) { const k = born / 0.45, e = k * k * (3 - 2 * k); out.sx = out.sy = 0.35 + 0.65 * e; out.dy = 0.12 * (1 - e); }
    const sw = this.swing; if (!sw || this.def.hero || !this.alive) return out;
    const k = (t - sw.t0) / Math.max(1, sw.dur); if (k < 0 || k > 2) return out;
    const e = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }, amp = sw.cast ? 1.35 : 1;
    let ux = this.face as number, uy = 0;
    if (sw.at !== null) { const b = sw.at, vx = b.x - L.x, vy = b.y - L.y, d = Math.hypot(vx, vy); if (d > 0.05) { ux = vx / d; uy = vy / d; } }
    const fa = this.art.foes[this.def.foe!], spinner = !!fa?.hover && (this.def.role === 'Weaver' || this.def.role === 'Arcanist' || this.def.role === 'Warden');
    // reach along the line to the target: wind-up, contact at k = 1, recovery to k = 2
    const along = (back: number, hit: number, hold = 0.3) => k < 1 ? -back * e(k / 0.8) + (back + hit) * e((k - 0.8) / 0.2) : k < 1 + hold ? hit : hit * (1 - e((k - 1 - hold) / (1 - hold)));
    let r = 0;
    switch (this.def.role) {
      case 'Duelist': r = k < 0.5 ? 0 : k < 1 ? 0.34 * e((k - 0.5) / 0.5) : k < 1.3 ? 0.34 : 0.34 * (1 - e((k - 1.3) / 0.7)); if (k > 0.35 && k < 0.55) { out.sx = 1.04; out.sy = 0.96; } break;
      case 'Vanguard': r = along(0.07, 0.15); if (k > 0.55 && k < 0.85) { out.sx = 1.05; out.sy = 0.95; } if (k >= 0.95 && k < 1.2) { out.sx = 1.08; out.sy = 0.92; out.dy = 0.02; } break;
      case 'Warden': r = along(0.04, 0.09, 0.2); out.sy = k < 0.9 ? 1 - 0.04 * e(k / 0.6) : k < 1.6 ? 0.96 + 0.04 * e((k - 0.9) / 0.7) : 1; out.sx = 2 - out.sy; break;
      case 'Marksman': r = k < 1 ? -0.03 * e(k) : k < 1.25 ? -0.03 - 0.06 * e((k - 1) / 0.25) : -0.09 * (1 - e((k - 1.25) / 0.6)); out.dy = k < 1 ? -0.025 * e(k) : -0.025 * (1 - e((k - 1) / 0.8)); break;
      case 'Arcanist': out.dy = k < 1 ? -0.07 * e(k) : -0.07 * (1 - e((k - 1) / 0.9)); out.sx = out.sy = k < 1 ? 1 + 0.05 * e(k) : k < 1.2 ? 1.05 + 0.03 * e((k - 1) / 0.2) : 1.08 - 0.08 * e((k - 1.2) / 0.8); r = k < 1 ? 0 : k < 1.2 ? 0.05 * e((k - 1) / 0.2) : 0.05 * (1 - e((k - 1.2) / 0.8)); break;
      case 'Weaver': out.dy = k < 1 ? -0.05 * e(k) : k < 1.25 ? -0.05 - 0.03 * e((k - 1) / 0.25) : -0.08 * (1 - e((k - 1.25) / 0.75)); out.rot = k < 1 ? 0.07 * Math.sin(k * Math.PI * 2) : 0; if (k >= 1 && k < 1.4) { out.sx = 1.06; out.sy = 1.02; } break;
    }
    if (spinner) out.rot = k < 1 ? -0.25 * e(k) : k < 1.3 ? -0.25 + 0.6 * e((k - 1) / 0.3) : 0.35 * (1 - e((k - 1.3) / 0.7));
    out.dy *= amp; r *= amp; out.dx += ux * r; out.dy += uy * r;
    out.rot *= this.face;
    return out;
  }
  private odColor() { return ({ kai: 0xffb347, ren: 0xff5a3c, sora: 0x7fd8ff, vex: 0xb56bff, astra: 0xe0b24a } as Record<string, number>)[this.def.hero ?? 'kai'] ?? 0xffe08a; }
  private foeFrame(t: number): number {
    const f = this.art.foes[this.def.foe!].frames, p = this.pose;
    if (p.kind === 'dead') return f.death[Math.min(f.death.length - 1, Math.floor(((t - p.t0) * DT) * 12))];
    if (p.kind === 'hurt') return f.hurt;
    if (p.kind === 'attack' || p.kind === 'cast') { const k = (t - p.t0) / p.dur; return k < 1 ? f.windup : k < 1.35 ? f.strike : f.idle; }
    if (p.kind === 'move') return f.walk[Math.floor(((t - p.t0) * DT) * 8) % f.walk.length];
    return this.def.familiar ? Math.floor((t - this.epoch) * DT * 6 + this.seed * 4) % 4 : f.idle;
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
    const set = this.art.forms[this.def.hero!][this.stage] ?? this.art.heroes[this.def.hero!], p = this.pose;
    if (this.xform && this.xform.dur > 0 && t < this.xform.t0 + this.xform.dur && p.kind !== 'dead') { const c = set.Transform ?? this.art.forms[this.def.hero!][Math.max(0, this.stage - 1)]?.Transform; if (c) return { c, f: Math.min(c.frames - 1, Math.floor(((t - this.xform.t0) / this.xform.dur) * c.frames)), done: false }; }
    if (p.kind === 'dead') { const c = set.Death!; return { c, f: Math.min(c.frames - 1, Math.floor((t - p.t0) * DT * c.fps)), done: false }; }
    if (p.kind === 'hurt') { const c = set.Hurt!, f = Math.floor((t - p.t0) * DT * c.fps); return { c, f: Math.min(c.frames - 1, f), done: f >= c.frames }; }
    if (p.kind === 'attack') { const c = set.BasicPunch!, f = this.heroFrame(c, t, p.t0 + p.dur, p.t0); return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur }; }
    if (p.kind === 'cast') { const c = set.Cast ?? set.BasicPunch!, f = this.heroFrame(c, t, p.t0 + p.dur, p.t0); return { c, f, done: f >= c.frames - 1 && t > p.t0 + p.dur }; }
    if (p.kind === 'move') { const c = set.Run!; return { c, f: Math.floor((t - p.t0) * DT * c.fps) % c.frames, done: false }; }
    const c = set.Idle!; return { c, f: Math.floor(((t - this.epoch) * DT + this.seed * 3) * c.fps) % c.frames, done: false };
  }
  /** draw at sim time `t` (ticks) with the given projection and device scale */
  draw(t: number, proj: Projection, dpr: number, reduced: boolean) {
    const L0 = this.logical(t), m = reduced ? { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 } : this.motion(t, L0), L = { x: L0.x + m.dx, y: L0.y + m.dy }, P = proj.at(L.x, L.y), P0 = m.dx || m.dy ? proj.at(L0.x, L0.y) : P, cw = proj.cw, s = P.s / cw;   // depth scale
    if (this.fly && t >= this.fly.t0 + this.fly.dur) { const out = this.fly.out; this.fly = null; if (!out) this.away = true; }
    if (this.away && !this.fly) { this.spr.setVisible(false); this.shadow.setVisible(false); this.ring.setVisible(false); this.bars.clear(); this.aura.clear(); return; }
    this.spr.setVisible(true).setBlendMode(Phaser.BlendModes.NORMAL); this.shadow.setVisible(true);
    const hero = !!this.def.hero; let ox = 0.5, oy = 0.97, k = 1, frame = 0, key: string;
    if (hero) { const r = this.heroClip(t); if (r.done && this.pose.kind !== 'dead') this.pose = { kind: 'idle' }; const { c, f } = this.heroClip(t), b0 = this.art.forms[this.def.hero!][0].Idle!; key = c.key; frame = f; ox = c.ox; oy = c.oy; k = (this.def.h * cw) / (b0.fh * b0.oy); }
    else { const fa = this.art.foes[this.def.foe!]; key = this.def.familiar && this.famStage ? famSheetKey(this.def.foe!, this.famStage) : `cv-foe-${this.def.foe}`; if (!this.spr.scene.textures.exists(key)) key = `cv-foe-${this.def.foe}`; frame = this.foeFrame(t); ox = fa.ox; oy = fa.oy; k = (this.def.h * cw) / (fa.fh * fa.oy); if (this.pose.kind === 'attack' || this.pose.kind === 'cast') {
      const q = this.pose;
      if (t > q.t0 + q.dur * 1.35) this.pose = { kind: 'idle' };
    } if (this.pose.kind === 'hurt' && t > this.pose.t0 + 5) this.pose = { kind: 'idle' }; }
    if (this.spr.texture.key !== key) this.spr.setTexture(key);
    const fk = this.fly ? Math.min(1, Math.max(0, (t - this.fly.t0) / this.fly.dur)) : 0, fs = this.fly ? (this.fly.out ? 0.35 + 0.65 * fk : 1 - 0.6 * fk) : 1, fa2 = this.fly ? (this.fly.out ? fk : 1 - fk * fk) : 1;
    this.spr.setFrame(frame).setOrigin(ox, oy).setScale(k * s * fs * m.sx, k * s * fs * m.sy).setFlipX(this.face < 0).setRotation(m.rot);
    const bob = !hero && this.art.foes[this.def.foe!].hover && !reduced && this.alive ? Math.sin((t - this.epoch) * 0.17 + this.seed * 6) * 0.03 * cw * s : 0, lift = this.raised * 10 * s * dpr + bob, ht = (t - this.hitAt) * DT, pushK = ht >= 0 && ht < 0.45 ? (ht < 0.05 ? ht / 0.05 : Math.exp(-(ht - 0.05) * 9)) : 0, shake = reduced ? 0 : this.hitDir * pushK * (0.04 + 0.08 * this.hitK) * cw * s;
    this.spr.setPosition(P.x + shake, P.y - lift).setDepth(10 + P.y / 1000).setAlpha(fa2 * (this.def.summon ? 0.82 : 1) * (this.alive ? this.dim : Math.max(0, Math.min(1, 1 - ((t - (this.pose.kind === 'dead' ? this.pose.t0 : t)) * DT - 0.9) / 0.6)) * this.dim));
    const flash = Math.max(0, 1 - ((t - this.flashAt) * 50) / 160), lit = Math.max(flash * 0.8, ht >= 0 && ht < 0.2 ? (1 - ht / 0.2) * (0.5 + 0.45 * this.hitK) : 0);
    if (lit > 0) { const c = flash * 0.8 >= lit ? 0xffffff : this.hitCol, q = lit * 0.4, ch = (v: number) => Math.round(v * q); this.spr.tintMode = Phaser.TintModes.ADD; this.spr.setTint((ch(c >> 16 & 255) << 16) | (ch(c >> 8 & 255) << 8) | ch(c & 255)); }
    else { this.spr.tintMode = Phaser.TintModes.MULTIPLY; this.spr.clearTint(); }
    const w = cw * s * 0.78; this.shadow.setPosition(P.x, P.y + cw * 0.02).setSize(w * (1 - lift * 0.0004), cw * s * 0.28).setDepth(2).setAlpha(this.alive ? 0.5 : 0.25);
    this.ring.setPosition(P0.x, P0.y).setSize(w * 1.02, cw * s * 0.34).setVisible(this.alive).setAlpha(this.selected ? 1 : this.hover ? 0.9 : 0.55).setStrokeStyle(this.selected ? 3 : 2, this.u.side === 0 ? (this.selected ? 0xffe08a : 0x6fe7d6) : 0xff8a5c, 0.9);
    this.aura.clear(); const od = t < this.odUntil;
    if (od && this.alive && !reduced) {
      const pu = 0.5 + 0.5 * Math.sin(t * 0.5),
        r = cw * s * (0.46 + 0.05 * pu),
        col = this.odColor();
      this.aura.fillStyle(col, 0.16 + 0.08 * pu).fillEllipse(P.x, P.y - this.def.h * cw * s * 0.45, r * 1.5, this.def.h * cw * s * 1.15);
      this.aura.lineStyle(2.5 * dpr, col, 0.9).strokeEllipse(P.x, P.y + cw * 0.02, r * 2.3, r * 0.8);
      this.aura.lineStyle(1.5 * dpr, 0xffffff, 0.7).strokeEllipse(P.x, P.y + cw * 0.02, r * 1.7, r * 0.6);
      this.aura.setDepth(9.4 + P.y / 1000);
    }
    this.bars.clear(); if (!this.alive || this.fly) return;
    const top = P0.y - this.def.h * cw * s - 8 * dpr - lift, bw = Math.max(34 * dpr, cw * s * 0.72), bh = Math.max(5 * dpr, cw * 0.065), x0 = P0.x - bw / 2, hasRes = hero || (this.def.familiar && this.paired), extra = hasRes ? bh * 0.4 + 1.5 : 0;
    this.bars.fillStyle(0x05060c, 0.8).fillRoundedRect(x0 - 1.5, top - 1.5, bw + 3, bh + 3 + bh * 0.55 + 1 + extra, 3);
    this.bars.fillStyle(0x2a1620, 1).fillRect(x0, top, bw, bh); this.bars.fillStyle(this.u.side === 0 ? 0x4ee0c9 : 0xff6a4a, 1).fillRect(x0, top, bw * Math.max(0, this.hp) / this.max, bh);
    if (this.shield > 0) this.bars.fillStyle(0xffe08a, 0.95).fillRect(x0, top - bh * 0.35, bw * Math.min(1, this.shield / this.max), bh * 0.35 + 1);
    this.bars.fillStyle(0x14102a, 1).fillRect(x0, top + bh + 2, bw, bh * 0.55); this.bars.fillStyle(0xb48cff, 1).fillRect(x0, top + bh + 2, bw * Math.min(1, this.energy / 100), bh * 0.55);
    if (hasRes) {
      const v = hero ? this.res : this.bond,
        y = top + bh + 2 + bh * 0.55 + 1.5,
        full = v >= 100;
      this.bars.fillStyle(0x1c1708, 1).fillRect(x0, y, bw, bh * 0.4);
      this.bars.fillStyle(hero ? (full ? 0xfff1b0 : 0xffc24a) : full ? 0xd8fff6 : 0x6fe7d6, 1).fillRect(x0, y, bw * Math.min(1, v / 100), bh * 0.4);
      if (hero && this.stage > 0)
        for (let i = 0; i < this.stage; i++) this.bars.fillStyle(0xffc24a, 1).fillRect(x0 + i * 5 * dpr, y + bh * 0.4 + 1.5, 4 * dpr, 2 * dpr);
    }
    for (let i = 0; i < this.u.rank - 1; i++) this.bars.fillStyle(0xffe08a, 1).fillCircle(x0 + bw + 6 * dpr, top + bh / 2 - i * 8 * dpr + (this.u.rank - 2) * 4 * dpr, 3 * dpr);
    const PIP: Record<string, number> = { stun: 0xc9a5ff, root: 0x7fe6ff, slow: 0x6fa8ff, expose: 0xff6a8a, mark: 0xb56bff, brand: 0xff7a2e }; let n = 0;
    /** each status has its own silhouette, so meaning never depends on hue alone: stun diamond, root square, slow down-triangle, expose ring, mark cross, brand up-triangle */
    for (const k of Object.keys(PIP)) if ((this.status[k] ?? -1) > t) {
      const cx = x0 + 5 * dpr + n * 11 * dpr, cy = top - 8 * dpr, r = 4.2 * dpr, g = this.bars as unknown as Phaser.GameObjects.Graphics & { fillPoints(p: { x: number; y: number }[], close?: boolean): void }, col = PIP[k]; g.fillStyle(0x05060c, 0.9).fillCircle(cx, cy, r + 1.6 * dpr); g.fillStyle(col, 1); g.lineStyle(1.6 * dpr, col, 1);
      if (k === 'stun') g.fillPoints([{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }], true);
      else if (k === 'root') g.fillRect(cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5);
      else if (k === 'slow') g.fillPoints([{ x: cx - r, y: cy - r * 0.8 }, { x: cx + r, y: cy - r * 0.8 }, { x: cx, y: cy + r }], true);
      else if (k === 'expose') g.strokeCircle(cx, cy, r * 0.8);
      else if (k === 'mark') { g.lineBetween(cx - r, cy, cx + r, cy); g.lineBetween(cx, cy - r, cx, cy + r); }
      else g.fillPoints([{ x: cx - r, y: cy + r * 0.8 }, { x: cx + r, y: cy + r * 0.8 }, { x: cx, y: cy - r }], true);
      n++;
    }
  }
}
