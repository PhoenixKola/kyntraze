/** Astra's effect layer (B65): a pure projection of `state.hx.ax`, the sim's act and the ability events. It decides nothing: shards, orbit blades, gravity wells, the Crush field, lift marks and the impact bursts are drawn where the authoritative sim says they are. Two Graphics layers (ground + additive) plus pooled additive images for the authored crescent / well sprites, so the cost is bounded whatever the crowd. Reduced effects keeps every telegraph but drops particles and shake. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { ACT, ASTRA, EV } from '../../content/astraKit';
import { bladePos } from '../../sim/AstraCombat';
import { heroFxKey } from './heroFxView';
import { p03FxKey } from './flightFx';
import { coreFxFolder, coreNames } from './coreFx';
import { OrvathSpirit } from './orvathSpirit';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';

const GOLD = 0xe0b24a, IVORY = 0xfff2c8, TEAL = 0x27a3a3, DEEP = 0x061014, SILVER = 0xdff3f1;
const FORM_TINT = [GOLD, SILVER, 0xffc94a] as const;
interface Burst { x: number; y: number; t: number; dur: number; r: number; kind: 'snap' | 'slam' | 'collapse' | 'ult' | 'verdict' | 'hit' | 'finish' | 'absorb' | 'release' | 'od'; x2?: number; y2?: number; big: boolean }
const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ELL = 0.56;   // the 3/4 ground squash used by every ground telegraph in the game

export class AstraFxView {
  private flyK = 0; private fvx = NaN; private fvy = 0; private fpx = 0; private fpy = 0; private readonly spirit: OrvathSpirit; private readonly ground: Phaser.GameObjects.Graphics; private readonly glow: Phaser.GameObjects.Graphics; private readonly imgs: Phaser.GameObjects.Image[] = []; private used = 0;
  scale = 0.5; private cf = 'core-astra'; private coreWarm = ''; private readonly bladeAt = new Map<number, [number, number]>(); private xf = { t: -1, broke: false, flashed: false }; private odK = 0; private bursts: Burst[] = []; private lastEvent = 0; private shake = 0; private zoom = 1; private hitstop = 0; private t = 0;
  constructor(private readonly scene: Phaser.Scene, private readonly mine = true) {
    this.ground = scene.add.graphics().setDepth(4.2); this.glow = scene.add.graphics().setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD); this.spirit = new OrvathSpirit(scene);
  }
  cameraZoom() { return this.zoom; } takeHitstop() { const v = this.hitstop; this.hitstop = 0; return v; } /** Phaser's camera shake takes a fraction of the view (about 0.002 to 0.012), never pixels: the old 3..9 threw the whole world off screen for a frame (the black flash on Q) */
  takeShake() { const v = this.shake; this.shake = 0; return Math.min(0.011, v * 0.0014); }
  /** pooled additive image; returns false when the authored texture is not loaded (the caller draws the procedural fallback) */
  private put(name: string, x: number, y: number, scale: number, alpha: number, rot = 0, tint?: number, depth = 10.7, oy = 0.5): boolean { return this.img(heroFxKey('astra', name), x, y, scale, alpha, rot, tint, depth, 0.5, oy); }
  /** P03 core-ability element (core-astra / core-astra-f1, chosen by form): the gold or silver painting itself, never tinted */
  private core(name: string, x: number, y: number, scale: number, alpha: number, rot = 0, depth = 10.7, ox = 0.5): boolean { return this.img(p03FxKey(this.cf, name), x, y, scale, alpha, rot, undefined, depth, ox, 0.5); }
  private img(key: string, x: number, y: number, scale: number, alpha: number, rot: number, tint: number | undefined, depth: number, ox: number, oy: number): boolean {
    if (!this.scene.textures.exists(key) || alpha <= 0.01 || scale <= 0.001) return false;
    let im = this.imgs[this.used]; if (!im) { if (this.imgs.length >= 96) return true; im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.7); this.imgs.push(im); }
    this.used++; im.setTexture(key).setOrigin(ox, oy).setVisible(true).setDepth(depth).setPosition(Math.round(x), Math.round(y)).setScale(scale).setAlpha(Math.min(1, alpha)).setRotation(rot); if (tint !== undefined) im.setTint(tint); else im.clearTint(); return true;
  }
  /** an inward gravity flow on the ground: staggered vortex copies shrinking toward the centre (a flattened painting cannot be rotated, so the pull is shown by scale) */
  private flow(x: number, y: number, r: number, a: number, speed: number, n = 3) { for (let k = 0; k < n; k++) { const ph = (this.t * speed + k / n) % 1; this.core('vortex', x, y, (r * 2 * (1.05 - 0.75 * ph)) / 443, a * Math.sin(Math.PI * ph), 0, 4.3); } }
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
        case EV.od_start: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.9, r: 150, kind: 'od', big: true }); this.hitstop = Math.max(this.hitstop, 60); if (!reduced) this.shake = Math.max(this.shake, 4); break;
        case EV.verdict_snap: this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.85, r: ASTRA.v.radius[f], kind: 'verdict', big: true }); this.hitstop = Math.max(this.hitstop, 70); if (!reduced) this.shake = Math.max(this.shake, 6); break;
      }
    }
  }
  private warm = 0;
  /** The first frame an effect type is drawn compiles its pipeline and uploads its textures; on slow machines that frame came out black. Everything the hero can draw is drawn once, nearly invisible, in the first frames of the run so the cost is paid up front. */
  private warmUp(wx: number, wy: number, tint: number) {
    const names = ['aura', 'orbit_blade', 'shard_0', 'shard_1', 'well_core', 'well_ring', 'lens', 'crush_ring', 'impact', 'halo', 'spark', 'x_pillar', 'x_shockwave', 'x_swirl', 'x_rays', 'x_halo_burst', 'x_shards', 'odback_f00', 'odhead_f00', 'odfront_f00', 'odback_f10', 'odback_f20'];
    for (const n of names) this.put(n, wx, wy - 40, 0.2, 0.01, 0, tint);
    this.ground.fillStyle(DEEP, 0.01).fillEllipse(wx, wy, 40, 20); this.ground.lineStyle(2, tint, 0.01).strokeEllipse(wx, wy, 60, 30).beginPath().moveTo(wx - 10, wy).lineTo(wx + 10, wy).strokePath();
    this.glow.fillStyle(tint, 0.01).fillCircle(wx, wy, 6); this.glow.lineStyle(2, IVORY, 0.01).strokeCircle(wx, wy, 12).beginPath().moveTo(wx, wy).lineTo(wx + 8, wy - 8).strokePath(); this.crescent(this.glow, wx, wy, 8, 0.5, tint, 0.01);
  }
  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number) {
    this.t += dt; this.used = 0; this.ground.clear(); this.glow.clear(); for (const im of this.imgs) im.setVisible(false);
    this.zoom += (1 - this.zoom) * Math.min(1, dt * 4);
    if (!this.mine) { this.events(s, reduced); } else this.events(s, reduced);
    if (this.warm < 4) { this.warm++; this.warmUp(wx, wy, FORM_TINT[Math.min(2, s.player.form)]); }
    { const cf = coreFxFolder('astra', Math.min(2, s.player.form)); if (cf !== this.coreWarm && this.scene.textures.exists(p03FxKey(cf, 'burst'))) { this.cf = cf; this.coreWarm = cf; for (const n of coreNames('astra')) this.core(n, wx, wy - 40, 0.2, 0.011); } }
    const a = s.hx.ax, p = s.player, f = Math.min(2, p.form), tint = FORM_TINT[f]; this.cf = coreFxFolder('astra', f); const live = s.phase === 'running' || s.phase === 'victory', hx = wx, hy = wy - 30;
    // ---- Gravity Crush: boundary during windup, inward flow while it pulls, lift columns for the Empress
    const c = s.hx.act;
    if (c && c.act === ACT.crush && a && a.cr > 0) {
      const w = ASTRA.q.windup[c.form], cx = a.cx, cy = a.cy + KAI_GROUND_DY * 0 + 0, r = a.cr, tW = Math.min(1, c.t / w), pulling = c.t >= ASTRA.q.pullFrom[c.form];
      this.ring(this.ground, cx, cy, r, tint, 0.35 + 0.45 * tW, 3); this.ring(this.ground, cx, cy, r * (1 - 0.35 * ease(tW)), IVORY, 0.25 * tW, 1);
      this.ground.fillStyle(DEEP, 0.18 + 0.22 * ease(tW)).fillEllipse(cx, cy, r * 2, r * 2 * ELL);
      this.core('sigil', cx, cy, (r * 2.1 * (1.12 - 0.12 * ease(tW))) / 435, 0.25 + 0.6 * ease(tW), 0, 4.3);
      if (pulling) { if (!reduced) { this.flow(cx, cy, r, 0.75, 1.3); for (let i = 0; i < 8; i++) { const ang = (i / 8) * Math.PI * 2 + c.t * 1.1, u = ((c.t * 1.4 + i * 0.29) % 1), rr = r * (1 - u * 0.82), px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr * ELL - 6; this.core('inflow', px, py, (0.07 + 0.06 * (1 - u)) * (r / 120), 0.85 * Math.sin(Math.PI * Math.min(1, u * 1.15)), Math.atan2(cy - 6 - py, cx - px) + Math.PI, 10.65, 0.14); } }
        else for (let i = 0; i < 14; i++) { const ang = (i / 14) * Math.PI * 2 + c.t * 1.4, u = ((c.t * 1.6 + i * 0.37) % 1), rr = r * (1 - u * 0.85); this.glow.fillStyle(tint, 0.55 * (1 - u)).fillCircle(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * ELL, 2.2 + (1 - u) * 2); } }
      if (!reduced && !crowded) { this.put('crush_ring', cx, cy, (r / 128) * 0.9, 0.5 * tW, 0, tint); }
    }
    // ---- Verdict (V) build-up: an aura gathers on her and her reach is marked through the windup; the reach ring closes in as it pulls, until the snap
    if (c && c.act === ACT.verdict && c.t < ASTRA.v.snapAt[c.form]) {
      const V = ASTRA.v, f2 = c.form, w = V.windup[f2], t = c.t, R = c.len || V.radius[f2], g = ease(Math.min(1, t / w)), pull = t >= w ? Math.min(1, (t - w) / Math.max(0.05, V.snapAt[f2] - w)) : 0;
      const ft = FORM_TINT[f2], Hb = 154 * this.scale, bx = wx, by = wy - Hb * 0.48, beat = 0.5 + 0.5 * Math.sin(this.t * (9 + 16 * pull)), reach = R * (1 - 0.7 * ease(pull));
      this.ground.fillStyle(DEEP, (0.12 + 0.2 * g) * (1 - 0.4 * pull)).fillEllipse(wx, wy, reach * 2, reach * 2 * ELL);
      this.ring(this.ground, wx, wy, reach, ft, 0.3 + 0.5 * g, 3); this.ring(this.glow as never, wx, wy, reach * (0.94 - 0.1 * beat), IVORY, 0.2 + 0.35 * pull, 2);
      this.core('sigil', wx, wy, ((R * 1.3 * (1 - 0.35 * pull)) / 435), 0.2 + 0.55 * g, -t * (0.8 + 2.4 * pull), 4.3);
      this.put('aura', bx, by, ((Hb * (1.5 - 0.35 * pull)) / 256) * (0.55 + 0.45 * g), (0.45 + 0.4 * g) * (0.75 + 0.25 * beat), this.t * (1.2 + 3 * pull), ft, 10.75);
      this.put('halo', bx, by - Hb * 0.42 - 8 * g, ((Hb * 0.75) / 256) * (0.6 + 0.4 * g), 0.75 * g, -this.t * (0.6 + 2 * pull), ft, 10.76);
      if (pull > 0) this.put('lens', bx, by, ((Hb * (1.6 - 0.8 * pull)) / 256), 0.35 + 0.35 * pull, 0, ft, 10.74);
      const n = reduced ? 8 : 18;
      for (let i = 0; i < n; i++) { const u = (this.t * (0.9 + 1.6 * pull) + i / n) % 1, ang = (i / n) * Math.PI * 2 + t * 1.3, rr = reach * (1 - u) + 10, px = wx + Math.cos(ang) * rr, py = wy + Math.sin(ang) * rr * ELL - 14 * u; this.glow.fillStyle(i % 3 ? ft : IVORY, (0.25 + 0.6 * g) * Math.sin(Math.PI * u)).fillCircle(px, py, 1.6 + 2 * u); }
      if (!reduced && pull > 0) this.flow(wx, wy, reach, 0.6 * pull, 1.6, 2);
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
      if (!reduced) this.flow(w.x, w.y, r, 0.6 * life * fade, w.f === 1 && w.t < ASTRA.r.swirlUntil ? 1.4 : 0.8, 2);
      this.core('horizon', w.x, w.y - 10, (((coreR + 6) / 0.32) / 394) * (1 + 0.04 * Math.sin(this.t * 5)), 0.95 * fade * life, 0, 10.72);
      if (!this.put('well_core', w.x, w.y - 10, coreR / 22, 0.95 * fade, this.t * 0.6)) { this.ground.fillStyle(0x000000, 0.9 * fade).fillCircle(w.x, w.y - 10, coreR); this.glow.lineStyle(3, IVORY, 0.8 * fade).strokeCircle(w.x, w.y - 10, coreR + 4); }
      if (!reduced) for (let i = 0; i < 12; i++) { const ang = (i / 12) * Math.PI * 2 + this.t * (w.f === 1 && w.t < ASTRA.r.swirlUntil ? 2.2 : 1.1), rr = r * (0.35 + 0.6 * ((this.t * 0.5 + i * 0.173) % 1)); this.glow.fillStyle(IVORY, 0.4 * fade).fillCircle(w.x + Math.cos(ang) * rr, w.y + Math.sin(ang) * rr * ELL - 10, 1.6); }
    }
    // ---- shards and orbit blades (the blades Astra holds by force, never gripped)
    if (a) {
      for (const h of a.shards) {
        const out = h.t < h.hitT, u = out ? ease(h.t / h.hitT) : ease((h.t - h.hitT) / Math.max(0.05, h.dur - h.hitT)), x = out ? h.x0 + (h.tx - h.x0) * u : h.tx + (hx - h.tx) * u, y = out ? h.y0 + (h.ty - 16 - h.y0) * u : h.ty - 16 + (hy - h.ty + 16) * u;
        const ang = Math.atan2(out ? h.ty - 16 - h.y0 : hy - h.ty, out ? h.tx - h.x0 : hx - h.tx) + (h.n % 2 ? 0.5 : -0.5) * (1 - u);
        if (!this.put(`shard_${Math.floor(this.t * 20 + h.n) % 4}`, x, y, 0.4 * (this.scale / 0.5), 1, ang + (this.t * 14 * (h.n % 2 ? 1 : -1)) * 0, f === 0 ? undefined : tint)) this.crescent(this.glow, x, y, 9, ang, tint, 0.95);
        if (reduced || !this.core('streak', x, y, 0.13 * (this.scale / 0.5), 0.75, ang, 10.65, 0.97)) this.glow.lineStyle(2, tint, 0.35 * (1 - u)).beginPath().moveTo(x, y).lineTo(x - Math.cos(ang) * 18, y - Math.sin(ang) * 18).strokePath();
      }
      const o = a.orbit; if (o) {
        const k = Math.min(1, o.t / 0.2) * (o.t > o.dur - 0.25 ? Math.max(0, (o.dur - o.t) / 0.25) : 1);
        const ox = o.cx ?? p.x, oy = o.cy ?? p.y; this.ring(this.ground, ox, oy + KAI_GROUND_DY * 0.5, o.r, FORM_TINT[o.f], 0.18 * k, 1);
        for (let i = 0; i < o.n + o.inner; i++) { const b = bladePos(o, ox, oy, i), ang = Math.atan2(b.y - (oy - 14), b.x - ox) + Math.PI / 2 + (o.f === 2 ? 0.4 : 0), pv = this.bladeAt.get(i); this.bladeAt.set(i, [b.x, b.y]);
          if (!reduced && pv && dt > 0) { const vx = b.x - pv[0], vy = b.y - pv[1], sp = Math.hypot(vx, vy); if (sp > 0.5 && sp < 60) this.core('streak', b.x, b.y, 0.11 + Math.min(0.08, sp * 0.004), 0.55 * k, Math.atan2(vy, vx), 10.65, 0.97); } if (!this.put('orbit_blade', b.x, b.y, 0.6, k, ang, FORM_TINT[o.f])) this.crescent(this.glow, b.x, b.y, 11, ang, FORM_TINT[o.f], 0.95 * k); }
      } else this.bladeAt.clear();
    }
    // ---- bursts
    const keep: Burst[] = [];
    for (const b of this.bursts) {
      b.t += dt; const u = b.t / b.dur; if (u >= 1) continue; keep.push(b); const e = ease(u), fa = 1 - u;
      if (!reduced) this.coreBurst(b, e, fa);
      if (!reduced && (b.kind === 'ult' || b.kind === 'verdict' || b.kind === 'od')) { this.put('x_shockwave', b.x, b.y, ((b.r * 2.4) / 320) * (0.25 + 0.85 * e), 0.9 * fa, 0, tint); if (b.kind === 'od') this.put('x_halo_burst', b.x, b.y - 40, ((b.r * 1.6) / 320) * (0.4 + 0.9 * e), 0.8 * fa, this.t * 0.8, tint); }
      if (!reduced && (b.kind === 'hit' || b.kind === 'finish' || b.kind === 'absorb' || b.kind === 'collapse' || b.kind === 'ult' || b.kind === 'verdict')) this.put(b.kind === 'hit' || b.kind === 'absorb' ? 'spark' : 'impact', b.x, b.y - 8, ((b.kind === 'hit' || b.kind === 'absorb' ? 3.2 : 2) * b.r * (0.4 + 0.8 * e)) / (b.kind === 'hit' || b.kind === 'absorb' ? 64 : 256), 0.9 * fa, b.kind === 'hit' ? this.t * 3 : 0);
      if (b.kind === 'snap' || b.kind === 'slam') { this.ring(this.glow as never, b.x, b.y, b.r * (1.05 - 0.9 * e), IVORY, 0.9 * fa, 4); this.ring(this.ground, b.x, b.y, b.r * (0.2 + 0.8 * e), tint, 0.6 * fa, 3); if (b.kind === 'slam') for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2; this.ground.lineStyle(3, 0x1a1a1a, 0.5 * fa).beginPath().moveTo(b.x + Math.cos(ang) * b.r * 0.2, b.y + Math.sin(ang) * b.r * 0.2 * ELL).lineTo(b.x + Math.cos(ang) * b.r * 0.9 * e, b.y + Math.sin(ang) * b.r * 0.9 * e * ELL).strokePath(); } }
      else if (b.kind === 'collapse') { this.ring(this.glow as never, b.x, b.y, b.r * (1 - 0.95 * e) + 6, IVORY, 0.95 * fa, 5); this.glow.fillStyle(IVORY, 0.7 * fa * (1 - e)).fillCircle(b.x, b.y - 10, 26 * (1 - e) + 6); this.ring(this.ground, b.x, b.y, b.r * (0.3 + 0.8 * e), tint, 0.55 * fa, 3); }
      else if (b.kind === 'ult' || b.kind === 'verdict') { this.ring(this.glow as never, b.x, b.y, b.r * e, IVORY, 0.9 * fa, 6); this.ring(this.ground, b.x, b.y, b.r * (0.2 + 0.8 * e), tint, 0.7 * fa, 4); this.glow.fillStyle(IVORY, (b.kind === 'verdict' ? 0.12 : 0.35) * fa).fillEllipse(b.x, b.y, b.r * 2 * e, b.r * 2 * ELL * e); }
      else if (b.kind === 'release' && b.x2 !== undefined) { const hx2 = b.x + (b.x2 - b.x) * Math.min(1, e * 1.6), hy2 = b.y - 14 + ((b.y2 ?? b.y) - b.y) * Math.min(1, e * 1.6); if (!reduced) this.core('streak', hx2, hy2, Math.min(420, Math.hypot(hx2 - b.x, hy2 - b.y + 14) + 60) / 420, 0.95 * fa, Math.atan2(hy2 - b.y + 14, hx2 - b.x), 10.7, 0.97); this.glow.lineStyle(10 * fa + 2, IVORY, 0.8 * fa).beginPath().moveTo(b.x, b.y - 14).lineTo(b.x + (b.x2 - b.x) * Math.min(1, e * 1.6), b.y - 14 + ((b.y2 ?? b.y) - b.y) * Math.min(1, e * 1.6)).strokePath(); }
      else if (b.kind === 'finish') { this.ring(this.glow as never, b.x, b.y, b.r * (0.3 + 0.9 * e), IVORY, 0.9 * fa, 3); }
      else if (b.kind === 'od') this.ring(this.glow as never, b.x, b.y, b.r * (0.3 + 0.9 * e), IVORY, 0.8 * fa, 4);
      else { this.glow.fillStyle(IVORY, 0.85 * fa).fillCircle(b.x, b.y - 8, b.r * (0.4 + 0.6 * e)); }
    }
    this.bursts = keep; this.extras(s, dt, reduced, wx, wy, tint, f); if (!live && !this.bursts.length) this.glow.clear();
    void crowded;
  }
  /** the painted layer of a burst: implosion first for gravity snaps, then the impact flower; the Verdict also stamps its sigil */
  private coreBurst(b: Burst, e: number, fa: number) {
    const u = b.t / b.dur;
    switch (b.kind) {
      case 'snap': case 'slam': case 'collapse': {
        if (u < 0.35) this.core('implode', b.x, b.y - 10, ((b.r * 2.2) / 380) * (1 - 0.75 * (u / 0.35)), 0.95, 0, 10.75);
        const v = Math.max(0, (u - 0.25) / 0.75); if (v > 0) this.core('burst', b.x, b.y - 10, ((b.r * (b.kind === 'slam' ? 1.6 : 1.2)) / 365) * (0.3 + 0.9 * ease(v)), 0.8 * (1 - v) ** 1.5, 0, 10.75); break;
      }
      case 'verdict': {
        this.core('sigil', b.x, b.y, ((b.r * 2.1) / 435) * (0.6 + 0.45 * e), 0.9 * fa, 0, 4.3);
        if (u < 0.3) this.core('implode', b.x, b.y - 30, ((b.r * 2) / 380) * (1 - 0.7 * (u / 0.3)), 0.55, 0, 10.75);
        const v = Math.max(0, (u - 0.22) / 0.78); if (v > 0) this.core('burst', b.x, b.y - 30, ((b.r * 1.05) / 365) * (0.3 + 0.9 * ease(v)), 0.38 * (1 - v) ** 1.8, 0, 10.75); break;
      }
      case 'hit': case 'absorb': this.core('burst', b.x, b.y - 8, ((b.r * 2.6) / 365) * (0.5 + 0.7 * e), 0.85 * fa, 0, 10.75); break;
      case 'finish': this.core('burst', b.x, b.y - 8, ((b.r * 1.4) / 365) * (0.4 + 0.8 * e), 0.9 * fa, 0, 10.75); this.core('sigil', b.x, b.y, ((b.r * 2) / 435) * (0.7 + 0.4 * e), 0.6 * fa, 0, 4.3); break;
      default: break;
    }
  }
  /** Overdrive spirit (Orvath coiled around her), the Verdict gather, and the whole transformation sequence. All read from sim state: nothing here decides an outcome. */
  private flightFx(s: GameState, dt: number, reduced: boolean, wx: number, wy: number, tint: number, H: number) {
    const p = s.player, on = p.flyT > 0 && p.hp > 0 && !s.cinema; this.flyK += ((on ? 1 : 0) - this.flyK) * Math.min(1, dt * 8);
    const k = this.flyK; if (k < 0.03) return;
    if (Number.isNaN(this.fvx)) { this.fpx = p.x; this.fpy = p.y; this.fvx = this.fvy = 0; }
    if (dt > 0) { const ddx = p.x - this.fpx, ddy = p.y - this.fpy; if (Math.hypot(ddx, ddy) > 90) { this.fvx = this.fvy = 0; } else { const q = Math.min(1, dt * 10); this.fvx += (ddx / dt - this.fvx) * q; this.fvy += (ddy / dt - this.fvy) * q; } }
    this.fpx = p.x; this.fpy = p.y;
    const sp = Math.hypot(this.fvx, this.fvy), ux = sp > 1 ? this.fvx / sp : 0, uy = sp > 1 ? this.fvy / sp : 0, t = this.t, cy = wy - H * 0.36, mv = Math.min(1, Math.max(0, (sp - 40) / 160)) * k;
    // a gravity field under her: two slow rings and orbiting crescents mark that the ground no longer holds her
    for (let r = 0; r < 2; r++) { const rr = (0.34 + 0.16 * r + 0.03 * Math.sin(t * 3 + r)) * H; this.ground.lineStyle(2.4, tint, (0.55 - 0.18 * r) * k).strokeEllipse(wx, wy + 4, rr * 2, rr * 0.8); }
    for (let i = 0; i < 4; i++) { const a = t * 2.4 + i * 1.5708, x = wx + Math.cos(a) * H * 0.4, y = wy + 4 + Math.sin(a) * H * 0.16; this.crescent(this.glow, x, y, 8, a + 1.57, tint, 0.9 * k); }
    if (reduced) return;
    if (mv < 0.05) return;
    // a slim ribbon trail streaming straight back from the direction she actually travels
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 8, len = (46 + 56 * Math.min(1, sp / 320)) * (1 - Math.abs(i - 1) * 0.25), sx = wx - uy * off, sy = cy + ux * off;
      this.glow.lineStyle(i === 1 ? 2.4 : 1.4, i === 1 ? 0xffffff : tint, (i === 1 ? 0.45 : 0.28) * mv);
      this.glow.beginPath().moveTo(sx, sy);
      for (let q = 1; q <= 6; q++) { const u = q / 6, wv = Math.sin(t * 9 - q * 0.9 + i) * 2.5 * u; this.glow.lineTo(sx - ux * len * u - uy * wv, sy - uy * len * u + ux * wv); }
      this.glow.strokePath();
    }
  }
  private extras(s: GameState, dt: number, reduced: boolean, wx: number, wy: number, tint: number, f: number) {
    const p = s.player, S = this.scale / 0.5, H = 154 * this.scale, cy = wy - H * 0.5, on = p.odT > 0 && !s.cinema && p.hp > 0;
    this.odK += ((on ? 1 : 0) - this.odK) * Math.min(1, dt * (on ? 7 : 5));
    if (this.odK > 0.02 && !reduced) {   // Orvath's spirit: one living serpent coiled round her (see orvathSpirit.ts)
      const k = this.odK * Math.min(1, p.odT / 0.7 + 0.2);
      this.spirit.update({ dt, clock: this.t, x: wx, y: wy, sc: H / 96, form: Math.min(2, f) as 0 | 1 | 2, amount: k, vx: p.vx ?? 0, vy: p.vy ?? 0, aimX: s.player.aimX, fly: p.flyT > 0, reduced });
      this.glow.fillStyle(tint, 0.1 * k).fillEllipse(wx, wy - 2, 90 * S, 26 * S);
    } else if (this.spirit.visible) this.spirit.hide();
    this.flightFx(s, dt, reduced, wx, wy, tint, H);
    const c = s.cinema;
    if (!c || p.hp <= 0) { this.xf.t = -1; this.xf.broke = false; this.xf.flashed = false; return; }
    const to = Math.min(2, Math.max(1, c.to || p.form)), tt = FORM_TINT[to], t = c.t, g = Math.min(1, t / Math.max(0.1, c.breakAt)), post = Math.max(0, t - c.commitAt), fade = Math.max(0, 1 - post / Math.max(0.5, c.dur - c.commitAt)), long = c.first ? 1 : 0.7;
    if (t < c.commitAt) {   // gather: a pillar of light, crescents spiralling in, the lens tightening
      this.put('x_pillar', wx, wy + 6, (H * 1.9 * g) / 320, 0.85 * g, 0, tt, 9.6, 1); this.put('x_swirl', wx, cy, (H * (1.9 - 1.0 * g) * 1.0) / 320 * long + 0.001, 0.8 * g, -t * 3.2, tt, 9.6);
      this.ground.lineStyle(3, tt, 0.5 * g).strokeEllipse(wx, wy + 2, H * (2.2 - 1.6 * g), H * (2.2 - 1.6 * g) * ELL);
    }
    if (t >= c.breakAt && !this.xf.broke) { this.xf.broke = true; this.hitstop = Math.max(this.hitstop, 90); if (!reduced) { this.shake = Math.max(this.shake, 5); void tt; } }   // P03: no full-screen flash at the break; the reveal layer and the light accent stay local
    if (t >= c.breakAt) {   // break and commit: rays, a shockwave on the ground, the broken halo opens, shards drift away
      const u = Math.min(1, (t - c.breakAt) / 0.7);
      this.put('x_rays', wx, cy, ((H * (0.8 + 2.4 * u)) / 320) * long, 0.7 * (1 - u) ** 0.8 * (t < c.commitAt + 0.4 ? 1 : fade), t * 0.6, tt, 9.7);
      this.put('x_shockwave', wx, wy, ((H * 3.4) / 320) * (0.15 + 0.85 * ease(u)), 0.9 * (1 - u) ** 1.2, 0, tt, 4.4);
      if (t >= c.commitAt - 0.05) { const v = Math.min(1, post / 1.1); this.put('x_halo_burst', wx, cy - H * 0.2, ((H * (0.7 + 1.6 * ease(v))) / 320) * long, 0.55 * fade, post * 0.7, tt, 9.7); this.put('x_shards', wx, cy, ((H * (1.0 + 1.2 * ease(v))) / 320) * long, 0.6 * fade, post * 0.15, tt, 9.6); this.put('x_shards', wx, cy, ((H * (1.0 + 1.2 * ease(v))) / 320) * long, 0.6 * fade, post * 0.15 + Math.PI, tt, 9.6); this.put('x_pillar', wx, wy + 6, (H * 1.9) / 320, 0.35 * fade * Math.max(0, 1 - post * 1.5), 0, tt, 9.4, 1); }
    }
    this.reveal(c, wx, wy, reduced);
    this.xf.t = t;
  }
  /** The shared transformation language of the other heroes (gathering motes, converging rays, an escalating pulse, the eruption column and the double shockwave, a camera push), in Astra's gold, silver and teal. Everything is centred on her feet and chest. */
  private reveal(c: NonNullable<GameState['cinema']>, wx: number, wy: number, reduced: boolean) {
    const to = Math.min(2, Math.max(1, c.to || 1)), PAL = to === 2 ? { deep: 0x5a3a08, mid: 0xffc94a, hot: 0xfff0b0, core: 0xffffff } : { deep: 0x0c3640, mid: 0x7fe3e0, hot: 0xdffcff, core: 0xffffff }, t = c.t, commit = Math.min(1, t / c.commitAt), calm = reduced, fx = wx, fy = wy;
    this.zoom = reduced ? 1 : Math.max(this.zoom, 1 + 0.2 * Math.sin(Math.min(1, t / (c.dur * 0.8)) * Math.PI * 0.5) * (t < c.commitAt + 0.5 ? 1 : 1 - Math.min(1, (t - c.commitAt - 0.5) / 0.6)));
    const n = calm ? 10 : 28; for (let i = 0; i < n; i++) { const ph = (t * 1.1 + i / n) % 1, a = (i / n) * Math.PI * 2 + t * 4 * (1 + commit), r = (1 - ph) * (100 - 34 * commit); this.glow.fillStyle(i % 2 ? PAL.hot : PAL.mid, 0.9 * ph).fillCircle(fx + Math.cos(a) * r, fy - 36 + Math.sin(a) * r * 0.75, 2 + 2.4 * ph); }
    const pulse = 0.5 + 0.5 * Math.sin(t * (6 + 14 * commit)); this.ground.fillStyle(PAL.deep, 0.22 + 0.28 * commit).fillEllipse(fx, fy + 4, 80 + 60 * commit, 30 + 20 * commit);
    this.glow.lineStyle(3, PAL.mid, 0.45 + 0.4 * pulse).strokeEllipse(fx, fy + 4, 70 + 46 * commit * pulse, 26 + 16 * commit * pulse);
    for (let i = 0; i < (calm ? 8 : 18); i++) { const an = (i / 18) * Math.PI * 2 + t * 0.8, r0 = (160 - 76 * commit) * (0.8 + 0.2 * hash(i)), r1 = r0 * 0.55; this.glow.lineStyle(1.8, i % 2 ? PAL.core : PAL.hot, (0.16 + 0.55 * commit) * (0.5 + 0.5 * pulse)).lineBetween(fx + Math.cos(an) * r0, fy - 36 + Math.sin(an) * r0 * 0.7, fx + Math.cos(an) * r1, fy - 36 + Math.sin(an) * r1 * 0.7); }
    if (t >= c.breakAt) {
      const b = (t - c.breakAt) / (c.dur - c.breakAt + 0.001), a = Math.max(0, 1 - b * 1.4);
      const a2 = Math.max(0, 1 - b * 2.6); if (a2 > 0) { this.glow.fillStyle(PAL.hot, 0.2 * a2).fillTriangle(fx - 40, fy + 4, fx + 40, fy + 4, fx, fy - 300); this.glow.fillStyle(PAL.core, 0.28 * a2).fillTriangle(fx - 16, fy + 4, fx + 16, fy + 4, fx, fy - 240); }
      for (let k = 0; k < 2; k++) { const rr = 190 * ease(b - k * 0.12); if (rr > 0) this.ground.lineStyle(Math.max(2, 10 * a), PAL.mid, 0.85 * a).strokeEllipse(fx, fy + 6, rr * 2, rr * 1.1); }
    }
  }
  destroy() { this.spirit.destroy(); this.ground.destroy(); this.glow.destroy(); for (const im of this.imgs) im.destroy(); this.imgs.length = 0; }
}
