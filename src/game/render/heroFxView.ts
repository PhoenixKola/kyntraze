/** B19: everything Ren and Sora draw on top of the world that is not the character sprite: projectiles, orbs, shockwaves, the Lance, ground telegraphs, the transformation reveal and the persistent auras.
 *  Pure projection of sim state (state.hx, state.abilityEvents, state.cinema); it never decides anything. Drawn with two Graphics layers (normal + additive) so the cost is two draw batches whatever the crowd. */
import type { HeroArt } from '../../assets/heroAnimation';
import { grayKey } from './vexTint';
import Phaser from 'phaser';
import type { GameState, HeroCast } from '../../sim/GameState';
import { hand, lanceHalfWidth } from '../../sim/HeroSystem';
import { ASCEND, REN, SORA } from '../../content/heroKits';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { ImpactDirector } from './impactDirector';
import { AuraTracker, type AuraSample } from './auraState';
import { AuraView } from './auraView';
import { evolution, tierGain, tierSparks, type Evolution } from './buildEvolution';
import { teleCircle, teleLane } from './teleDraw';
import { p03FxKey } from './flightFx';
import { coreFxFolder } from './coreFx';
import { TE_HEROES } from './te/stage';

/** ImageGen VFX sprites (public/art/fx/<hero>/): additive, used for the aura and the big moments; the Graphics layers keep the geometry (rings, beams, bolts). */
export const HERO_FX_NAMES: Record<HeroArt, readonly string[]> = {
  ren: ['rs_slash1', 'rs_slash2', 'rs_finisher', 'rs_rush', 'rs_dashlines', 'rs_dashslash', 'rs_meteor', 'rs_impact', 'rs_ring', 'rs_fissure', 'rs_afterimage', 'rs_fist', 'ra_back1', 'ra_back2', 'ra_veil', 'ra_embersring', 'ra_ground', 'ra_pillar', 'ra_nova', 'ra_embers', 'afterimage_streak', 'aura_wisp_a', 'aura_wisp_b', 'dust_puff', 'embers', 'fist_orb', 'ground_crack', 'ground_ring', 'impact_burst', 'light_pillar', 'speed_streak', 'supernova_ring'],
  sora: [...Array.from({ length: 20 }, (_, i) => `vfx_${String(i).padStart(2, '0')}`), 'sl_beam', 'sl_beam2', 'sl_muzzle', 'sl_cap', 'sl_orb1', 'sl_orb2', 'sl_orb3', 'sl_vortex', 'sm_needle', 'sm_volley', 'sm_dashlines', 'sm_dashslash', 'sm_back1', 'sm_back2', 'sm_arcs', 'sm_ground', 'sm_motes', 'sm_afterimage', 'sm_ring', 'sm_hit'],
  get vex() { return this.ren; },
};
export const heroFxKey = (hero: string, n: string) => `hfx-${hero}-${n}`;
export const heroFxUrl = (hero: string, n: string) => `/art/fx/${hero}/${n}.png`;
const PAL = {
  ren: { core: 0xfff0d8, hot: 0xff7a3d, mid: 0xff2e2a, deep: 0x8a0f1c, dark: 0x2a0508, ember: 0xffb36b },
  sora: { core: 0xffffff, hot: 0xcfeeff, mid: 0x4db8ff, deep: 0x1c5fd6, dark: 0x081840, ember: 0x9fe8ff },
  sera: { core: 0xfff6e8, hot: 0xf8d6e6, mid: 0xb089c8, deep: 0x4a2f78, dark: 0x1c1030, ember: 0xffd2a8 },
  ash: { core: 0xf4ead8, hot: 0xff9a3c, mid: 0x7a665a, deep: 0x1a1210, dark: 0x0c0808, ember: 0xffb36b },
};
interface Flash { x: number; y: number; t: number; dur: number; r: number; kind: 'slash' | 'burst' | 'flare' | 'dust' | 'crack' | 'pillar' | 'muzzle'; ang: number; big: boolean; /** a Crimson Break beat: drawn with the P03 core paintings */ q?: boolean; /** a Vex auto cut: a P03 core cut over the crescent */ vc?: boolean }
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;

export class HeroFxView {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly groundGlow: Phaser.GameObjects.Graphics;
  private flashes: Flash[] = [];
  private readonly imgs: Phaser.GameObjects.Image[] = []; private used = 0;
  /** Pooled additive image: the sprite layer of the aura and the big moments (hidden again every frame unless re-placed). */
  private put(name: string, x: number, y: number, scale: number, alpha: number, o: { rot?: number; sy?: number; ox?: number; oy?: number; depth?: number; flip?: boolean; core?: boolean } = {}): boolean {
    let key = o.core ? p03FxKey(this.cf, name) : heroFxKey(this.art, name); if (!this.scene.textures.exists(key)) return false; if (alpha <= 0.01) return true; if (this.gray && !o.core) key = grayKey(this.scene, key);
    let im = this.imgs[this.used]; if (!im) { if (this.imgs.length >= 110) return true; im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD); this.imgs.push(im); }
    this.used++; im.setTexture(key).setVisible(true).setPosition(Math.round(x), Math.round(y)).setScale(scale * (o.flip ? -1 : 1), scale * (o.sy ?? 1)).setAlpha(Math.min(1, alpha)).setRotation(o.rot ?? 0).setOrigin(o.ox ?? 0.5, o.oy ?? 0.5).setDepth(o.depth ?? 11.3); return true;
  }
  private gray = false; private cf = 'core-ren'; private lastEvent = 0; private readonly auraTrack = new AuraTracker(); private readonly director = new ImpactDirector(); private readonly auraView: AuraView;
  private zoom = 1; private shake = 0; private evo: Evolution | null = null;
  constructor(private readonly scene: Phaser.Scene, private readonly hero: 'ren' | 'sora', private readonly art: HeroArt = hero) {
    this.ground = scene.add.graphics().setDepth(3.6);
    this.groundGlow = scene.add.graphics().setDepth(3.61).setBlendMode(Phaser.BlendModes.ADD);
    this.g = scene.add.graphics().setDepth(11);
    this.glow = scene.add.graphics().setDepth(11.2).setBlendMode(Phaser.BlendModes.ADD);
    this.auraView = new AuraView(scene, hero);
  }
  /** Camera punch-in of the reveal (the scene multiplies it into its fit zoom). */
  cameraZoom() { return this.zoom; }
  destroy() { this.auraView.destroy(); for (const i of this.imgs) i.destroy(); this.ground.destroy(); this.groundGlow.destroy(); this.g.destroy(); this.glow.destroy(); }

  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number) {
    const pal = PAL[this.hero], p = s.player, h = s.hx; this.gray = s.hero === 'vex' && p.form === 2; this.cf = coreFxFolder(s.hero === 'vex' ? 'vex' : this.hero, p.form);
    this.ground.clear(); this.groundGlow.clear(); this.g.clear(); this.glow.clear(); this.used = 0;
    this.evo = evolution(s, this.hero === 'ren' ? 2 : 1); this.director.tick(s.phase === 'running' ? dt : 0);
    const te = TE_HEROES.has(s.hero);   // Target Pass E: that hero's moves are drawn by its own presenter (te/); this view keeps only the aura and the reveal
    for (const e of s.abilityEvents) if (e.id > this.lastEvent) { this.lastEvent = e.id; if (!te || e.kind === 'ascend_break') this.onEvent(e.kind, e.x, e.y, e.n ?? 0, s, reduced); }
    this.flashes = this.flashes.filter(f => (f.t += dt) < f.dur);
    const foot = { x: wx, y: wy };   // ground point between the soles
    const aura = p.form === 1 && !s.cinema, calmFx = reduced || crowded;

    // ---- telegraphs on the ground
    const c = te ? null : h.act;
    if (c?.act === 'bloodstar') this.reticle(c, s);
    if (c?.act === 'meteor_rush' && c.hop < c.hops.length) for (let i = c.hop; i < c.hops.length; i++) {   // each remaining hop: a lit lane flowing to the next landing and a landing ring, the next hop brightest
      const a = i === c.hop ? { x: p.x, y: p.y } : c.hops[i - 1], b = c.hops[i], dy = KAI_GROUND_DY * 0.4, L = Math.hypot(b.x - a.x, b.y - a.y), near = i === c.hop ? 1 : 0.55;
      if (L > 8) teleLane(this.ground, this.groundGlow, a.x, a.y + dy, Math.atan2(b.y - a.y, b.x - a.x), L, 22, { c: pal.mid, prog: near, fired: false, flash: 0, clock: s.time, reduced, alpha: 0.7 * near });
      teleCircle(this.ground, this.groundGlow, b.x, b.y + 8, 20, { c: pal.hot, prog: near, fired: false, flash: 0, clock: s.time + i, reduced, alpha: near }, 0.55);
    }
    if (c?.act === 'celestial_lance' && !c.released) { const hw = lanceHalfWidth(s, Math.min(2, SORA.e.tiers.reduce((t, v, i) => (c.charge >= v ? i : t), 0) + (p.form === 1 ? 1 : 0)), p.form === 1); this.aimLine(c, hw, s); }

    // ---- expanding rings (already resolved or scheduled by the sim)
    if (!te) for (const r of h.rings) {
      const u = r.t / r.dur, rad = r.r * ease(u), a = 1 - u;
      const col = r.kind === 'rebound' ? pal.hot : r.kind === 'horizon' ? pal.mid : pal.mid;
      if (rad > 4) this.put(this.hero === 'ren' ? (r.kind === 'rebound' ? 'ra_nova' : 'rs_ring') : 'sm_ring', r.x, r.y + 6, (rad * 2) / (this.hero === 'ren' && r.kind === 'rebound' ? 424 : this.hero === 'ren' ? 394 : 365), 0.95 * a, { sy: this.hero === 'ren' && r.kind === 'rebound' ? 0.5 : 1.15, depth: 3.7 });
      void col;
      if (r.kind === 'slam' && u < 0.5) { this.ground.fillStyle(pal.dark, 0.35 * (1 - u * 2)).fillEllipse(r.x, r.y + 6, rad * 1.5, rad * 0.8); }
    }
    if (!te) for (const q of h.pending) { const u = Math.max(0, 1 - (q.at - h.t) / 0.5); if (q.radius > 0) this.ground.lineStyle(2, pal.mid, 0.25 + 0.4 * u).strokeEllipse(q.x, q.y + 6, q.radius * 2, q.radius * 1.1); }

    // ---- Sora's orbs and bolts
    if (!te) for (const o of h.orbs) this.orb(o.x, o.y, h.orbPhase === 'converge' ? 1 : 0.8, h.orbPhase === 'converge', s, o.tx, o.ty);
    if (!te) for (const b of h.bolts) if (b.kind !== 'feather' && !(b.kind === 'blade' && this.scene.textures.exists('sp-feather_blade0'))) this.bolt(b.x, b.y, b.vx, b.vy, b.kind === 'needle' ? 1 : 1.25, b.form === 1);

    // ---- the Lance
    if (c?.act === 'celestial_lance') this.lance(c, s, calmFx);

    // ---- chain links / arcs
    if (!te) for (const a of h.arcs) { const u = a.t / a.dur; this.jag(a.x0, a.y0, a.x1, a.y1, 6, pal.core, pal.mid, 1 - u, s.time + a.id); }

    // ---- transient flashes (strikes, impacts, dust)
    for (const f of this.flashes) this.flash(f, pal);

    // ---- persistent aura and motion trails
    const smp = this.auraTrack.update(s, s.phase === 'running' ? dt : 0, Math.hypot(p.vx, p.vy) / Math.max(1, p.speed));
    const live = aura && s.phase === 'running' && p.hp > 0;
    this.auraView.violet = s.hero === 'vex';
    if (live && this.auraView.available) this.auraView.update(smp, dt, foot, p.vx, p.vy, reduced ? 0.55 : crowded ? 0.75 : 1, calmFx); else this.auraView.hide();
    if (live && !this.auraView.available) this.auraDraw(s, foot, calmFx, smp);   // B21.3: persistent, activity-responsive aura (the B20 stroke stays as the silhouette rim)
    else if (s.cinema) this.auraDraw(s, foot, calmFx, { ...smp, k: 0.6 });

    // ---- reveal: expanding pulses, screen vignette is HTML-free; camera punch-in via cameraZoom
    const cin = s.cinema; this.zoom = 1;
    if (cin) this.reveal(cin, s, foot, calmFx, reduced);
    for (let i = this.used; i < this.imgs.length; i++) this.imgs[i].setVisible(false);
  }

  private onEvent(kind: string, x: number, y: number, n: number, s: GameState, reduced: boolean) {
    const pal = this.hero === 'ren';
    const ev = this.evo, tg = (k: 'auto' | 'q' | 'e' | 'r') => (ev ? tierGain(ev[k]) : 1);
    const add = (f: Partial<Flash> & { kind: Flash['kind'] }, k: 'auto' | 'q' | 'e' | 'r' = 'auto') => { if (this.flashes.length < 40) this.flashes.push({ x, y, t: 0, dur: 0.22, r: 46, ang: 0, big: false, ...f, ...(f.r !== undefined ? { r: f.r * tg(k) } : {}) }); };
    const sparks = (k: 'auto' | 'q' | 'e' | 'r', r: number) => { if (!ev) return; for (let i = 0; i < tierSparks(ev[k], reduced); i++) add({ kind: 'flare', dur: 0.14 + 0.03 * i, r: r * (0.5 + 0.25 * i), ang: i * 2.1 }, k); };
    switch (kind) {
      case 'auto_hit': add({ kind: 'slash', ang: Math.atan2(s.hx.strike.y, s.hx.strike.x), dur: s.hero === 'vex' ? 0.2 : 0.16, r: 40, vc: s.hero === 'vex' }, 'auto'); sparks('auto', 20); break;
      case 'auto_finisher': add({ kind: 'slash', ang: Math.atan2(s.hx.strike.y, s.hx.strike.x), dur: 0.22, r: 58, big: true, vc: s.hero === 'vex' }); add({ kind: 'dust', dur: 0.3, r: 30 }); break;
      case 'hero_q_beat': { const last = (n & 128) !== 0; if (last) this.director.request('heavy', reduced); add({ kind: 'slash', ang: Math.atan2(s.hx.act?.dirY ?? 0, s.hx.act?.dirX ?? 1) + ((n >> 8) % 2 ? 0.5 : -0.5), dur: last ? 0.34 : 0.17, r: last ? 78 : 52, big: last, q: s.hero === 'ren' }, 'q'); if (last) sparks('q', 30); if (last) add({ kind: 'burst', dur: 0.26, r: 70, big: true }); if (!reduced) this.shake = Math.max(this.shake, last ? 0.0032 : 0.0014); break; }
      case 'rush_strike': add({ kind: 'burst', dur: 0.3, r: 64, big: true }, 'e'); sparks('e', 34); add({ kind: 'dust', dur: 0.32, r: 40 }); if (!reduced) this.shake = Math.max(this.shake, 0.0024); break;
      case 'bloodstar_slam': this.director.request('finisher', reduced); add({ kind: 'crack', dur: 1.1, r: 150 }); add({ kind: 'burst', dur: 0.4, r: 120, big: true }); add({ kind: 'dust', dur: 0.5, r: 90 }); if (!reduced) this.shake = Math.max(this.shake, 0.0058); break;
      case 'bloodstar_rebound': this.director.request('heavy', reduced); add({ kind: 'burst', dur: 0.4, r: 150, big: true }); if (!reduced) this.shake = Math.max(this.shake, 0.0045); break;
      case 'lance_fire': if (n >= 2) this.director.request('heavy', reduced); add({ kind: 'muzzle', dur: 0.3, r: 40 + 16 * n, ang: Math.atan2(s.hx.act?.dirY ?? 0, s.hx.act?.dirX ?? 1) }); if (!reduced) this.shake = Math.max(this.shake, 0.0016 + 0.0008 * n); break;
      case 'lance_pulse': add({ kind: 'flare', dur: 0.2, r: 30 + 10 * n }, 'e'); sparks('e', 26); break;
      case 'horizon_burst': add({ kind: 'flare', dur: 0.4, r: 80, big: true }, 'r'); sparks('r', 40); if (!reduced) this.shake = Math.max(this.shake, 0.004); break;
      case 'volley_fire': add({ kind: 'muzzle', dur: 0.22, r: 46, ang: Math.atan2(s.hx.act?.dirY ?? 0, s.hx.act?.dirX ?? 1) }); break;
      case 'needle_fire': add({ kind: 'flare', dur: 0.1, r: 16 }); break;
      case 'ascend_break': this.director.request('finisher', reduced); add({ kind: 'pillar', dur: 0.9, r: 200, big: true }); add({ kind: 'burst', dur: 0.45, r: 105, big: true }); add({ kind: 'dust', dur: 0.7, r: 160 }); if (!reduced) this.shake = Math.max(this.shake, 0.006); break;
      default: break;
    }
    void pal;
  }
  /** Camera shake the scene applies (0 = none), consumed once. */
  /** Hit-stop (ms) the scene turns into skipped sim ticks: heavy Ren/Sora moments only, budgeted by the ImpactDirector. */
  takeHitstop() { return this.director.take(); }
  takeShake() { const v = this.shake; this.shake = 0; return v; }

  private reticle(c: HeroCast, s: GameState) {
    const pal = PAL.ren, fl0 = REN.r.windup, fl1 = REN.r.windup + REN.r.flight, R = REN.r.radius * s.mods.sphereRadius;
    if (c.t >= fl1) return; const u = Math.min(1, c.t / fl1), pulse = 0.5 + 0.5 * Math.sin(s.time * 18);
    // P03: the landing zone is the real radius, drawn as crimson rotating arc segments (not a plain white outline) with an inner ring that tightens onto the
    // impact moment and a dark core that deepens, so the coming crater reads as weight rather than a UI circle
    const cx = c.tx, cy = c.ty + 6, ry = 0.55, rot = s.time * 1.6;
    this.ground.fillStyle(pal.deep, 0.08 + 0.12 * u).fillEllipse(cx, cy, R * 2, R * 2 * ry);
    this.ground.fillStyle(pal.dark, 0.1 + 0.25 * u * u).fillEllipse(cx, cy, R * 0.9 * (0.6 + 0.4 * u), R * 0.9 * ry * (0.6 + 0.4 * u));
    for (let k = 0; k < 8; k++) { const a0 = rot + (k / 8) * Math.PI * 2, a1 = a0 + Math.PI / 8 * (0.7 + 0.25 * u); this.ground.lineStyle(2.5, pal.mid, 0.5 + 0.3 * pulse); this.ground.beginPath(); for (let t = 0; t <= 6; t++) { const a = a0 + (a1 - a0) * (t / 6); const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R * ry; if (t === 0) this.ground.moveTo(px, py); else this.ground.lineTo(px, py); } this.ground.strokePath(); }
    const k2 = 1 - 0.55 * u; this.glow.lineStyle(2 + 2 * u, pal.hot, 0.35 + 0.5 * u).strokeEllipse(cx, cy, R * 2 * k2, R * 2 * ry * k2);
    if (c.t >= fl0) this.ground.fillStyle(0x000000, 0.25).fillEllipse(s.player.x, c.ty + 10, 36, 14);
  }
  private aimLine(c: HeroCast, hw: number, s: GameState) {
    const o = hand(s, c.dirX, c.dirY, 26, 'lance'), len = 300 + 380 * Math.min(1, c.charge / SORA.e.maxCharge), a = 0.16 + 0.3 * Math.min(1, c.charge / 0.8);
    this.put('sl_beam2', o.x, o.y, len / 1572, a, { rot: Math.atan2(c.dirY, c.dirX), ox: 0, sy: (hw * 1.5) / 40, depth: 3.9 });   // the damage lane, drawn as faint beam art on the floor
  }
  private bolt(x: number, y: number, vx: number, vy: number, k: number, form: boolean) {
    const ang = Math.atan2(vy, vx), vol = k > 1; this.put(vol ? 'sm_volley' : 'sm_needle', x, y, (vol ? 118 : 64) / (vol ? 371 : 359) * (form ? 1.15 : 1), 1, { rot: ang, ox: 1, depth: 11.2 });
    if (!vol) { const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp; this.glow.lineStyle(5, PAL.sora.mid, 0.3).lineBetween(x - ux * 52, y - uy * 52, x - ux * 8, y - uy * 8); this.glow.lineStyle(2, PAL.sora.core, 0.8).lineBetween(x - ux * 30, y - uy * 30, x - ux * 4, y - uy * 4); }   // P03: a tapered light tail so a needle reads in motion at gameplay zoom
    if (vol) { const sp = Math.hypot(vx, vy) || 1, tl = 95, tx = x - (vx / sp) * tl, ty = y - (vy / sp) * tl; this.glow.lineStyle(9, PAL.sora.mid, 0.28).lineBetween(tx, ty, x, y); this.glow.lineStyle(3.5, PAL.sora.core, 0.85).lineBetween(tx + (x - tx) * 0.3, ty + (y - ty) * 0.3, x, y); this.put('sl_orb1', x, y, 34 / 161, 0.9, { depth: 11.3 }); }
    if (form) this.put('sm_afterimage', x, y, 46 / 392, 0.45, { rot: ang, ox: 1, depth: 11.1 });
  }
  private orb(x: number, y: number, k: number, hot: boolean, s: GameState, tx: number, ty: number) {
    const pulse = 0.9 + 0.1 * Math.sin(s.time * 20 + x);
    this.put('sl_orb1', x, y, (hot ? 74 : 58) * k * pulse / 161, 0.32, { depth: 11.25 });   // P03: soft halo, the orb reads as gathered energy rather than a dot
    this.put('sl_orb2', x, y, (hot ? 42 : 36) * k * pulse / 335, 1, { rot: s.time * 3 + x, depth: 11.3 });
    if (hot) { this.glow.lineStyle(1.5, PAL.sora.hot, 0.35).lineBetween(x, y, tx, ty); this.ground.lineStyle(1, PAL.sora.core, 0.6).strokeEllipse(tx, ty + 6, 26, 14); }
  }
  private lance(c: HeroCast, s: GameState, calm: boolean) {
    if (!c.released) {   // gather: an orb that grows through three ImageGen stages, with a vortex pulling light into the hands
      const o = hand(s, c.dirX, c.dirY, 24, 'lance'), u = Math.min(1, c.charge / SORA.e.maxCharge), pulse = 0.92 + 0.08 * Math.sin(s.time * 26);
      const stage = c.charge >= SORA.e.tiers[1] ? 'sl_orb3' : c.charge >= SORA.e.tiers[0] ? 'sl_orb2' : 'sl_orb1', px = 22 + 52 * u, w = stage === 'sl_orb3' ? 530 : stage === 'sl_orb2' ? 335 : 161;
      this.put('sl_vortex', o.x, o.y, (px * 2.1) / 407, (0.25 + 0.55 * u) * (calm ? 0.7 : 1), { rot: -s.time * 5, depth: 11.25 });
      this.put(stage, o.x, o.y, px * pulse / w, 1, { rot: stage === 'sl_orb3' ? 0 : s.time * 4, depth: 11.3 });
      if (c.charge >= SORA.e.tiers[0]) this.put('sl_muzzle', o.x, o.y, (px * 1.7) / 404, 0.35 + 0.3 * u, { rot: Math.atan2(c.dirY, c.dirX), depth: 11.28 });
      return;
    }
    const tf = c.t - SORA.e.maxCharge, life = SORA.e.fire + 0.14; if (tf > life) return;
    const a = 1 - Math.max(0, tf) / life, hw = lanceHalfWidth(s, c.tier, c.form === 1), L = c.len, x0 = c.sx, y0 = c.sy, x1 = x0 + c.dirX * L, y1 = y0 + c.dirY * L, ang = Math.atan2(c.dirY, c.dirX);
    const open = Math.min(1, 0.55 + Math.max(0, tf) / 0.05), wob = 1 + 0.05 * Math.sin(s.time * 70);   // snaps open, then thins as it fades
    const sy = (hw * 2.2 / 52) * open * wob * (0.55 + 0.45 * a);
    this.put('sl_beam', x0, y0, (L * 1.03) / 1618, Math.min(1, 1.15 * a + 0.2), { rot: ang, ox: 0, sy, depth: 11.25 });
    if (c.tier >= 1 || c.form === 1) this.put('sl_beam2', x0, y0, (L * 1.03) / 1572, Math.min(1, a), { rot: ang, ox: 0, sy: sy * (c.form === 1 ? 1.5 : 1.15), depth: 11.26 });
    this.put('sl_muzzle', x0, y0, (hw * 4.2) / 404, a, { rot: ang, ox: 0.08, depth: 11.35 });
    this.put('sl_cap', x1, y1, (hw * 5) / 292, 0.9 * a, { rot: ang, depth: 11.3 });
  }
  private jag(x0: number, y0: number, x1: number, y1: number, segs: number, core: number, edge: number, a: number, seed: number, amp = 8) {
    const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1; let px = x0, py = y0;
    for (let i = 1; i <= segs; i++) {
      const u = i / segs, off = i === segs ? 0 : (hash(seed * 7 + i) - 0.5) * 2 * amp, qx = x0 + (x1 - x0) * u + nx / nl * off, qy = y0 + (y1 - y0) * u + ny / nl * off;
      this.glow.lineStyle(5, edge, 0.35 * a).lineBetween(px, py, qx, qy); this.g.lineStyle(1.8, core, a).lineBetween(px, py, qx, qy); px = qx; py = qy;
    }
  }
  private flash(f: Flash, pal: typeof PAL.ren) {
    const u = f.t / f.dur, a = 1 - u, ren = this.hero === 'ren', ang = f.ang;
    void pal;
    if (f.kind === 'burst') this.put(ren ? 'rs_impact' : 'sm_hit', f.x, f.y, f.r * 2.4 / (ren ? 396 : 325) * (0.6 + 0.6 * ease(u * 1.5)), (ren || !f.big ? 0.95 : 0.55) * a, { rot: ren ? 0 : f.x, ...(f.big ? { depth: 9.5 } : {}) });
    else if (f.kind === 'flare') this.put(ren ? 'rs_fist' : 'sl_muzzle', f.x, f.y, f.r * (ren ? 2.2 / 309 : 2.6 / 404) * (0.7 + 0.5 * u), a, { rot: ren ? 0 : f.x });
    else if (f.kind === 'muzzle') this.put('sl_muzzle', f.x, f.y, f.r * 2.2 / 404 * (0.7 + 0.5 * u), a, { rot: ang, ox: 0.08, depth: 11.35 });   // the release flash blooms out of the hands along the beam, never around the body
    else if (f.kind === 'dust') this.put(ren ? 'dust_puff' : 'vfx_08', f.x, f.y + 8, f.r * 2.4 / 256 * (0.5 + 0.8 * ease(u)), 0.5 * a, { sy: 0.6, depth: 3.8 });
    else if (f.kind === 'crack') this.put(ren ? 'rs_fissure' : 'ground_crack', f.x, f.y + 6, f.r * 2.1 / (ren ? 353 : 256), Math.min(1, 1.6 * a), { sy: 0.55, depth: 3.7 });
    else if (f.kind === 'pillar') this.put(ren ? 'ra_pillar' : 'vfx_16', f.x, f.y + 4, (ren ? 0.8 : 0.85) * (0.8 + 0.3 * ease(u)), 0.5 * a, { oy: 0.95, sy: 1.35, depth: 5.95 });   // P03: the reveal pillar rises behind the body so the new figure stays visible
    else if (f.kind === 'slash' && f.q && this.coreBeat(f, u, a, ang)) { /* painted */ }
    else if (f.kind === 'slash' && f.vc && this.put('cut', f.x, f.y - 6, (f.r * 2.4 / 427) * (0.7 + 0.4 * ease(u * 1.6)), 0.95 * a, { rot: ang + (hash(f.x + f.y) - 0.5) * 0.8, depth: 11.35, core: true })) { if (f.big) this.put('flash', f.x, f.y - 6, (f.r * 1.6 / 426) * (0.5 + 0.6 * ease(u * 2)), 0.8 * a, { depth: 11.36, core: true }); }
    else if (f.kind === 'slash') {   // ImageGen crescent thrown toward the target; the finisher is the heavy double crescent
      const key = ren ? (f.big ? 'rs_finisher' : hash(f.x + f.y) > 0.5 ? 'rs_slash1' : 'rs_slash2') : 'sm_dashslash', w = ren ? (f.big ? 398 : 300) : 275;
      this.put(key, f.x - Math.cos(ang) * f.r * 0.5, f.y - Math.sin(ang) * f.r * 0.5, f.r * 2.3 / w * (0.75 + 0.35 * ease(u * 1.6)), 0.95 * a, { rot: ren && !f.big ? ang + Math.PI : ang, ox: ren && !f.big ? 0.65 : 0.35 });   // the Ren crescent art has its bulge on the left, so it is turned to put the bulge toward the target
    }
  }
  /** Crimson Break in P03 paintings: each jab is a flame cone blasting out of the fist toward the target with a hooked flame trail; the finisher is a starburst over a molten ground shock with a short flame geyser. False while the deferred set has not arrived. */
  private coreBeat(f: Flash, u: number, a: number, ang: number): boolean {
    const cx = Math.cos(ang), cy = Math.sin(ang), e = ease(u * 1.6);
    if (!f.big) {
      if (!this.put('jab', f.x - cx * f.r * 0.55, f.y - cy * f.r * 0.55, (f.r * 2.1 / 371) * (0.55 + 0.6 * e), 0.95 * a, { rot: ang, ox: 0.08, depth: 11.35, core: true })) return false;
      this.put('claw', f.x - cx * f.r * 0.15, f.y - cy * f.r * 0.15, (f.r * 1.5 / 422) * (0.7 + 0.4 * e), 0.7 * a, { rot: ang + Math.PI, ox: 0.6, depth: 11.3, core: true, flip: hash(f.x * 3 + f.y) > 0.5 });
      return true;
    }
    if (!this.put('smash', f.x, f.y - 6, (f.r * 1.75 / 444) * (0.45 + 0.75 * e), Math.min(0.9, 1.2 * a), { rot: hash(f.x) * 6, depth: 11.35, core: true })) return false;
    this.put('shock', f.x, f.y + 8, (f.r * 3 / 444) * (0.5 + 0.7 * ease(u * 1.2)), 0.9 * a, { depth: 3.75, core: true });
    this.put('flare', f.x, f.y + 6, (f.r * 1.5 / 374) * (0.6 + 0.6 * e), 0.85 * a * (u < 0.15 ? u / 0.15 : 1), { oy: 0.95, depth: 11.32, core: true });
    this.put('claw', f.x - cx * f.r * 0.2, f.y - cy * f.r * 0.2, (f.r * 2 / 422) * (0.7 + 0.4 * e), 0.8 * a, { rot: ang + Math.PI, ox: 0.6, depth: 11.3, core: true });
    return true;
  }
  /** B21.3: the aura is ImageGen art in layers (halo + flame/lightning wings BEHIND the body, a thin veil in front, a ground sigil, rising motes). It leans away from travel, tightens while charging, flares on release and settles afterwards. */
  private auraDraw(s: GameState, foot: { x: number; y: number }, calm: boolean, a: AuraSample) {
    const t = s.time, br = 0.9 + 0.1 * Math.sin(t * 3.2), fl = 0.85 + 0.15 * Math.sin(t * 9.1 + 1.3), ev = evolution(s, this.hero === 'ren' ? 2 : 1);
    const k = a.k * (0.9 + 0.2 * ev.build), tight = 1 - 0.18 * a.gather, lx = a.leanX * 16 * a.lean, ly = a.leanY * 8 * a.lean, stretch = 1 + 0.12 * a.lean + 0.2 * a.pulse;
    const bx = foot.x, by = foot.y + 6;
    if (this.hero === 'ren') {
      this.put('ra_ground', bx, foot.y + 5, 0.16 * br * (1 + 0.25 * a.pulse), 0.8 * k, { sy: 0.9, depth: 3.7 });
      this.put('ra_back1', bx + lx, by + ly, 0.31 * tight * (1 + 0.03 * Math.sin(t * 5)), Math.min(1, 0.72 * k * fl), { oy: 0.93, sy: (0.95 + 0.1 * Math.sin(t * 6.3)) * stretch, depth: 9.4, rot: a.leanX * 0.12 * a.lean });
      this.put('ra_back2', bx + lx * 1.6, foot.y - 8 + ly, 0.31 * br * tight, Math.min(1, 0.5 * k), { oy: 0.9, depth: 9.3, flip: Math.floor(t * 2) % 2 === 0 });
      this.put('ra_veil', bx, foot.y - 30, 0.17, Math.min(0.25, 0.14 * k * fl), { rot: Math.sin(t * 2) * 0.05, depth: 10.6 });
      if (!calm) this.put('ra_embersring', bx, foot.y - 36 - 10 * ((t * (0.5 + 0.8 * a.lean)) % 1), 0.2, 0.35 * k, { depth: 9.5 });
      if (a.pulse > 0.05 && !calm) this.put('rs_ring', bx, foot.y + 4, 0.2 * (1.3 - a.pulse), 0.6 * a.pulse, { sy: 0.5, depth: 3.75 });
    } else {
      this.put('sm_ground', bx, foot.y + 5, 0.2 * br * (1 + 0.25 * a.pulse), 0.8 * k, { sy: 0.95, depth: 3.7 });
      this.put('sm_back1', bx + lx, by + ly, 0.34 * tight * (1 + 0.03 * Math.sin(t * 5)), Math.min(1, 0.5 * k * fl), { oy: 0.9, sy: (0.95 + 0.1 * Math.sin(t * 6.3)) * stretch, depth: 9.4, rot: a.leanX * 0.1 * a.lean });
      this.put('sm_back2', bx + lx * 1.5, foot.y - 38 + ly, 0.3 * br * tight, Math.min(1, 0.4 * k), { depth: 9.3 });
      this.put('sm_arcs', bx, foot.y - 30, 0.34 * tight, (calm ? 0.2 : 0.3) * k * (a.phase === 'charge' ? 1.4 : 1) * (Math.floor(t * 14) % 3 === 0 ? 0.3 : 1), { rot: Math.floor(t * 10) * 1.3, depth: 10.6 });
      if (!calm) this.put('sm_motes', bx, foot.y - 34 - 8 * ((t * (0.6 + 0.8 * a.lean)) % 1), 0.4 * tierGain(ev.e), 0.55 * k, { depth: 9.5 });
      if (a.pulse > 0.05 && !calm) this.put('sm_ring', bx, foot.y + 4, 0.2 * (1.3 - a.pulse), 0.6 * a.pulse, { sy: 0.5, depth: 3.75 });
    }
  }
  private reveal(cin: NonNullable<GameState['cinema']>, s: GameState, foot: { x: number; y: number }, calm: boolean, reduced: boolean) {
    const pal = this.hero === 'ren' && cin.to === 2 ? PAL.ash : this.hero === 'sora' && cin.to === 2 ? PAL.sera : PAL[this.hero], t = cin.t, u = Math.min(1, t / cin.dur), commit = Math.min(1, t / cin.commitAt);
    this.zoom = reduced ? 1 : 1 + 0.2 * Math.sin(Math.min(1, t / (cin.dur * 0.8)) * Math.PI * 0.5) * (t < cin.commitAt + 0.5 ? 1 : 1 - Math.min(1, (t - cin.commitAt - 0.5) / 0.6));
    // gathering: spiralling motes pulled into the body, an escalating pulse, then the eruption column and shockwave at the break
    const n = calm ? 10 : 24; for (let i = 0; i < n; i++) { const ph = (t * 1.1 + i / n) % 1, a = (i / n) * Math.PI * 2 + t * 4 * (1 + commit), r = (1 - ph) * (90 - 30 * commit); this.glow.fillStyle(i % 2 ? pal.hot : pal.mid, 0.85 * ph).fillCircle(foot.x + Math.cos(a) * r, foot.y - 30 + Math.sin(a) * r * 0.75, 1.8 + 2 * ph); }
    const pulse = 0.5 + 0.5 * Math.sin(t * (6 + 14 * commit)); this.ground.fillStyle(pal.deep, 0.2 + 0.25 * commit).fillEllipse(foot.x, foot.y + 4, 70 + 50 * commit, 26 + 18 * commit);
    this.glow.lineStyle(3, pal.mid, 0.4 + 0.4 * pulse).strokeEllipse(foot.x, foot.y + 4, 64 + 40 * commit * pulse, 24 + 14 * commit * pulse); for (let i = 0; i < (calm ? 8 : 16); i++) { const an = (i / 16) * Math.PI * 2 + t * 0.8, r0 = (150 - 70 * commit) * (0.8 + 0.2 * hash(i)), r1 = r0 * 0.55; this.glow.lineStyle(1.6, i % 2 ? pal.core : pal.hot, (0.15 + 0.5 * commit) * (0.5 + 0.5 * pulse)).lineBetween(foot.x + Math.cos(an) * r0, foot.y - 30 + Math.sin(an) * r0 * 0.7, foot.x + Math.cos(an) * r1, foot.y - 30 + Math.sin(an) * r1 * 0.7); }   // thin converging rays, no filled body halo
    if (t >= cin.breakAt) { const b = (t - cin.breakAt) / (cin.dur - cin.breakAt + 0.001), a = Math.max(0, 1 - b * 1.4); const w0 = 22 * (1 - b * 0.4), a2 = Math.max(0, 1 - b * 2.2);   // P03: a tapered eruption column (wide at the feet, a thread at the top) that clears off the body fast, not two flat rectangles
      this.glow.fillStyle(pal.hot, 0.22 * a2).fillTriangle(foot.x - w0 * 2, foot.y + 4, foot.x + w0 * 2, foot.y + 4, foot.x, foot.y - 340); this.glow.fillStyle(pal.core, 0.32 * a2).fillTriangle(foot.x - w0 * 0.8, foot.y + 4, foot.x + w0 * 0.8, foot.y + 4, foot.x, foot.y - 300); for (let k = 0; k < 2; k++) { const rr = (ASCEND.knockRadius * 1.1) * ease(b - k * 0.12); if (rr > 0) this.ground.lineStyle(Math.max(2, 9 * a), pal.mid, 0.8 * a).strokeEllipse(foot.x, foot.y + 6, rr * 2, rr * 1.1); } }
    void u; void s;
  }
}
