/** Astra's effect layer (B65): a pure projection of `state.hx.ax`, the sim's act and the ability events. It decides nothing: shards, orbit blades, gravity wells, the Crush field, lift marks and the impact bursts are drawn where the authoritative sim says they are. Two Graphics layers (ground + additive) plus pooled additive images for the authored crescent / well sprites, so the cost is bounded whatever the crowd. Reduced effects keeps every telegraph but drops particles and shake. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { ACT, ASTRA, EV } from '../../content/astraKit';
import { bladePos } from '../../sim/AstraCombat';
import { heroFxKey } from './heroFxView';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';

const GOLD = 0xe0b24a, IVORY = 0xfff2c8, TEAL = 0x27a3a3, DEEP = 0x061014, SILVER = 0xdff3f1;
const FORM_TINT = [GOLD, SILVER, 0xffc94a] as const;
interface Burst { x: number; y: number; t: number; dur: number; r: number; kind: 'snap' | 'slam' | 'collapse' | 'ult' | 'hit' | 'finish' | 'absorb' | 'release'; x2?: number; y2?: number; big: boolean }
const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;
const ELL = 0.56;   // the 3/4 ground squash used by every ground telegraph in the game

export class AstraFxView {
  private readonly ground: Phaser.GameObjects.Graphics; private readonly glow: Phaser.GameObjects.Graphics; private readonly imgs: Phaser.GameObjects.Image[] = []; private used = 0;
  private bursts: Burst[] = []; private lastEvent = 0; private shake = 0; private zoom = 1; private hitstop = 0; private t = 0;
  constructor(private readonly scene: Phaser.Scene, private readonly mine = true) {
    this.ground = scene.add.graphics().setDepth(4.2); this.glow = scene.add.graphics().setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD);
  }
  cameraZoom() { return this.zoom; } takeHitstop() { const v = this.hitstop; this.hitstop = 0; return v; } takeShake() { const v = this.shake; this.shake = 0; return v; }
  /** pooled additive image; returns false when the authored texture is not loaded (the caller draws the procedural fallback) */
  private put(name: string, x: number, y: number, scale: number, alpha: number, rot = 0, tint?: number): boolean {
    const key = heroFxKey('astra', name); if (!this.scene.textures.exists(key) || alpha <= 0.01) return false;
    let im = this.imgs[this.used]; if (!im) { if (this.imgs.length >= 80) return true; im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.7); this.imgs.push(im); }
    this.used++; im.setTexture(key).setVisible(true).setPosition(Math.round(x), Math.round(y)).setScale(scale).setAlpha(Math.min(1, alpha)).setRotation(rot); if (tint !== undefined) im.setTint(tint); else im.clearTint(); return true;
  }
  private crescent(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, rot: number, col: number, a: number) {
    const pts: Phaser.Math.Vector2[] = [], n = 10; for (let i = 0; i <= n; i++) { const u = -1.15 + (2.3 * i) / n; pts.push(new Phaser.Math.Vector2(Math.cos(u) * r, Math.sin(u) * r)); }
    for (let i = n; i >= 0; i--) { const u = -1.15 + (2.3 * i) / n; pts.push(new Phaser.Math.Vector2(Math.cos(u) * r * 0.62 + r * 0.34, Math.sin(u) * r * 0.74)); }
    const c = Math.cos(rot), s = Math.sin(rot); g.fillStyle(col, a).beginPath(); pts.forEach((q, i) => { const px = x + q.x * c - q.y * s, py = y + q.x * s + q.y * c; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath().fillPath();
  }
  private ring(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, col: number, a: number, w = 2) { g.lineStyle(w, col, a).strokeEllipse(x, y, r * 2, r * 2 * ELL); }
  private events(s: GameState, reduced: boolean) {
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue; this.lastEvent = ev.id; const f = Math.min(2, (ev.n ?? 0) & 15), big = f === 2;
      switch (ev.kind) {
        case EV.crush_snap: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.5, r: s.hx.ax?.cr ?? 120, kind: 'snap', big }); if (!reduced) this.shake = Math.max(this.shake, 3 + f); break;
        case EV.crush_slam: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.7, r: s.hx.ax?.cr ?? 150, kind: 'slam', big: true }); this.hitstop = Math.max(this.hitstop, 60); if (!reduced) { this.shake = Math.max(this.shake, 7); } break;
        case EV.horizon_collapse: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.65, r: 150 + f * 14, kind: 'collapse', big }); this.hitstop = Math.max(this.hitstop, 50); if (!reduced) this.shake = Math.max(this.shake, 5 + f); break;
        case EV.horizon_absorb: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.3, r: 18, kind: 'absorb', big: false }); break;
        case EV.orbit_hit: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.2, r: 20, kind: 'hit', big: false }); break;
        case EV.orbit_release: if (ev.tx !== undefined) this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.4, r: 40, kind: 'release', big: true, x2: ev.tx, y2: ev.ty }); else this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.5, r: ASTRA.e.expiry.radius, kind: 'snap', big: false }); break;
        case EV.shard_hit: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.18, r: 16, kind: 'hit', big: false }); break;
        case EV.finisher: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.4, r: ASTRA.auto.finisher.radius, kind: 'finish', big: true }); break;
        case EV.ult_slam: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 1.0, r: ASTRA.ult.radius[f], kind: 'ult', big: true }); this.hitstop = Math.max(this.hitstop, 90); if (!reduced) this.shake = Math.max(this.shake, 9); break;
        case EV.ult_cast: this.zoom = Math.max(this.zoom, 1.0); break;
      }
    }
  }
  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number) {
    this.t += dt; this.used = 0; this.ground.clear(); this.glow.clear(); for (const im of this.imgs) im.setVisible(false);
    this.zoom += (1 - this.zoom) * Math.min(1, dt * 4);
    if (!this.mine) { this.events(s, reduced); } else this.events(s, reduced);
    const a = s.hx.ax, p = s.player, f = Math.min(2, p.form), tint = FORM_TINT[f], live = s.phase === 'running' || s.phase === 'victory', hx = wx, hy = wy - 30;
    // ---- Gravity Crush: boundary during windup, inward flow while it pulls, lift columns for the Empress
    const c = s.hx.act;
    if (c && c.act === ACT.crush && a && a.cr > 0) {
      const w = ASTRA.q.windup[c.form], cx = a.cx, cy = a.cy + KAI_GROUND_DY * 0 + 0, r = a.cr, tW = Math.min(1, c.t / w), pulling = c.t >= ASTRA.q.pullFrom[c.form];
      this.ring(this.ground, cx, cy, r, tint, 0.35 + 0.45 * tW, 3); this.ring(this.ground, cx, cy, r * (1 - 0.35 * ease(tW)), IVORY, 0.25 * tW, 1);
      this.ground.fillStyle(DEEP, 0.18 + 0.22 * ease(tW)).fillEllipse(cx, cy, r * 2, r * 2 * ELL);
      if (pulling) for (let i = 0; i < 14; i++) { const ang = (i / 14) * Math.PI * 2 + c.t * 1.4, u = ((c.t * 1.6 + i * 0.37) % 1), rr = r * (1 - u * 0.85); this.glow.fillStyle(tint, 0.55 * (1 - u)).fillCircle(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * ELL, 2.2 + (1 - u) * 2); }
      if (!reduced && !crowded) { this.put('crush_ring', cx, cy, (r / 128) * 0.9, 0.5 * tW, 0, tint); }
    }
    // ---- lift marks: a soft column and a lifted shadow under every lifted enemy
    if (a) for (const id of Object.keys(a.lift)) { const e = s.enemies.find(o => o.id === +id); if (!e || e.hp <= 0) continue; const k = a.lift[+id]; this.ground.fillStyle(0x000000, 0.28 * k).fillEllipse(e.x, e.y + e.radius * 0.7, e.radius * 1.4, e.radius * 0.6); this.glow.lineStyle(2, tint, 0.45 * k).beginPath().moveTo(e.x - e.radius * 0.6, e.y + e.radius * 0.6).lineTo(e.x - e.radius * 0.5, e.y - 40 * k).moveTo(e.x + e.radius * 0.6, e.y + e.radius * 0.6).lineTo(e.x + e.radius * 0.5, e.y - 40 * k).strokePath(); }
    if (a?.lens) { const l = a.lens, k = 1 - l.t / l.dur; if (!reduced) this.put('lens', l.x, l.y - 6, (l.r * 2 * (0.7 + 0.3 * k)) / 256, 0.55 * k); this.ring(this.ground, l.x, l.y, l.r * (0.7 + 0.3 * k), TEAL, 0.55 * k, 2); this.ground.fillStyle(TEAL, 0.07 * k).fillEllipse(l.x, l.y, l.r * 2, l.r * 2 * ELL); }
    // ---- Event Horizon wells: a dark lensed core, contracting rings, swirl motes, the absorb radius shown for the whole life
    if (a) for (const w of a.wells) {
      const u = w.collapsed ? 1 : w.t / w.dur, cAt = w.f === 2 ? w.dur - 0.6 : w.dur, life = Math.min(1, w.t / 0.35), fade = w.collapsed ? Math.max(0, 1 - (w.t - cAt) / 0.5) : 1, r = w.r * (w.f === 1 && w.t > ASTRA.r.swirlUntil ? 0.85 : 1);
      if (!reduced) this.put('well_ring', w.x, w.y, (r * 2.1) / 256, 0.8 * life * fade, this.t * 0.35, FORM_TINT[w.f]);
      this.ground.fillStyle(DEEP, 0.34 * life * fade).fillEllipse(w.x, w.y, r * 2, r * 2 * ELL); this.ring(this.ground, w.x, w.y, r, FORM_TINT[w.f], 0.65 * life * fade, 3);
      for (let i = 0; i < 3; i++) { const ph = ((this.t * 0.7 + i / 3) % 1); this.ring(this.glow as never, w.x, w.y, r * (1 - ph * 0.8), tint, 0.5 * (1 - ph) * life * fade, 2); }
      const coreR = (14 + 12 * Math.min(1, u)) * (w.collapsed ? Math.max(0, 1 - (w.t - cAt) / 0.4) : 1);
      if (!this.put('well_core', w.x, w.y - 10, coreR / 22, 0.95 * fade, this.t * 0.6)) { this.ground.fillStyle(0x000000, 0.9 * fade).fillCircle(w.x, w.y - 10, coreR); this.glow.lineStyle(3, IVORY, 0.8 * fade).strokeCircle(w.x, w.y - 10, coreR + 4); }
      if (!reduced) for (let i = 0; i < 12; i++) { const ang = (i / 12) * Math.PI * 2 + this.t * (w.f === 1 && w.t < ASTRA.r.swirlUntil ? 2.2 : 1.1), rr = r * (0.35 + 0.6 * ((this.t * 0.5 + i * 0.173) % 1)); this.glow.fillStyle(IVORY, 0.4 * fade).fillCircle(w.x + Math.cos(ang) * rr, w.y + Math.sin(ang) * rr * ELL - 10, 1.6); }
    }
    // ---- shards and orbit blades (the blades Astra holds by force, never gripped)
    if (a) {
      for (const h of a.shards) {
        const out = h.t < h.hitT, u = out ? ease(h.t / h.hitT) : ease((h.t - h.hitT) / Math.max(0.05, h.dur - h.hitT)), x = out ? h.x0 + (h.tx - h.x0) * u : h.tx + (hx - h.tx) * u, y = out ? h.y0 + (h.ty - 16 - h.y0) * u : h.ty - 16 + (hy - h.ty + 16) * u;
        const ang = Math.atan2(out ? h.ty - 16 - h.y0 : hy - h.ty, out ? h.tx - h.x0 : hx - h.tx) + (h.n % 2 ? 0.5 : -0.5) * (1 - u);
        if (!this.put('shard', x, y, 0.5, 1, ang, tint)) this.crescent(this.glow, x, y, 9, ang, tint, 0.95);
        this.glow.lineStyle(2, tint, 0.35 * (1 - u)).beginPath().moveTo(x, y).lineTo(x - Math.cos(ang) * 18, y - Math.sin(ang) * 18).strokePath();
      }
      const o = a.orbit; if (o) {
        const k = Math.min(1, o.t / 0.2) * (o.t > o.dur - 0.25 ? Math.max(0, (o.dur - o.t) / 0.25) : 1);
        this.ring(this.ground, p.x, p.y + KAI_GROUND_DY * 0.5, o.r, FORM_TINT[o.f], 0.18 * k, 1);
        for (let i = 0; i < o.n + o.inner; i++) { const b = bladePos(o, p.x, p.y + 0, i), ang = Math.atan2(b.y - (p.y - 14), b.x - p.x) + Math.PI / 2 + (o.f === 2 ? 0.4 : 0); if (!this.put('orbit_blade', b.x, b.y, 0.6, k, ang, FORM_TINT[o.f])) this.crescent(this.glow, b.x, b.y, 11, ang, FORM_TINT[o.f], 0.95 * k); }
      }
    }
    // ---- bursts
    const keep: Burst[] = [];
    for (const b of this.bursts) {
      b.t += dt; const u = b.t / b.dur; if (u >= 1) continue; keep.push(b); const e = ease(u), fa = 1 - u;
      if (!reduced && (b.kind === 'hit' || b.kind === 'finish' || b.kind === 'absorb' || b.kind === 'collapse' || b.kind === 'ult')) this.put(b.kind === 'hit' || b.kind === 'absorb' ? 'spark' : 'impact', b.x, b.y - 8, ((b.kind === 'hit' || b.kind === 'absorb' ? 3.2 : 2) * b.r * (0.4 + 0.8 * e)) / (b.kind === 'hit' || b.kind === 'absorb' ? 64 : 256), 0.9 * fa, b.kind === 'hit' ? this.t * 3 : 0);
      if (b.kind === 'snap' || b.kind === 'slam') { this.ring(this.glow as never, b.x, b.y, b.r * (1.05 - 0.9 * e), IVORY, 0.9 * fa, 4); this.ring(this.ground, b.x, b.y, b.r * (0.2 + 0.8 * e), tint, 0.6 * fa, 3); if (b.kind === 'slam') for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2; this.ground.lineStyle(3, 0x1a1a1a, 0.5 * fa).beginPath().moveTo(b.x + Math.cos(ang) * b.r * 0.2, b.y + Math.sin(ang) * b.r * 0.2 * ELL).lineTo(b.x + Math.cos(ang) * b.r * 0.9 * e, b.y + Math.sin(ang) * b.r * 0.9 * e * ELL).strokePath(); } }
      else if (b.kind === 'collapse') { this.ring(this.glow as never, b.x, b.y, b.r * (1 - 0.95 * e) + 6, IVORY, 0.95 * fa, 5); this.glow.fillStyle(IVORY, 0.7 * fa * (1 - e)).fillCircle(b.x, b.y - 10, 26 * (1 - e) + 6); this.ring(this.ground, b.x, b.y, b.r * (0.3 + 0.8 * e), tint, 0.55 * fa, 3); }
      else if (b.kind === 'ult') { this.ring(this.glow as never, b.x, b.y, b.r * e, IVORY, 0.9 * fa, 6); this.ring(this.ground, b.x, b.y, b.r * (0.2 + 0.8 * e), tint, 0.7 * fa, 4); this.glow.fillStyle(IVORY, 0.35 * fa).fillEllipse(b.x, b.y, b.r * 2 * e, b.r * 2 * ELL * e); }
      else if (b.kind === 'release' && b.x2 !== undefined) { this.glow.lineStyle(10 * fa + 2, IVORY, 0.8 * fa).beginPath().moveTo(b.x, b.y - 14).lineTo(b.x + (b.x2 - b.x) * Math.min(1, e * 1.6), b.y - 14 + ((b.y2 ?? b.y) - b.y) * Math.min(1, e * 1.6)).strokePath(); }
      else if (b.kind === 'finish') { this.ring(this.glow as never, b.x, b.y, b.r * (0.3 + 0.9 * e), IVORY, 0.9 * fa, 3); }
      else { this.glow.fillStyle(IVORY, 0.85 * fa).fillCircle(b.x, b.y - 8, b.r * (0.4 + 0.6 * e)); }
    }
    this.bursts = keep; if (!live && !this.bursts.length) this.glow.clear();
    void crowded;
  }
  destroy() { this.ground.destroy(); this.glow.destroy(); for (const im of this.imgs) im.destroy(); this.imgs.length = 0; }
}
