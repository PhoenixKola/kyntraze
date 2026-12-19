/** Canvas renderer for the pitch. One projection (world units -> screen) is used by the plate, walls, goals, sprites, effects, aim marks and pointer picking. Presentation only: it reads RView and never changes rules state. */
import { CORE_R, FIELD, GOAL_BOT, GOAL_TOP, PLAYER_R, type Ev, type Team } from '../core/types';
import { PADS } from '../core/geometry';
import { HEROES } from '../content/kits';
import { FAM_KEYS, clipOf, hasClip, heroPack, loadFam, loadHeroPack, imgNow, arenaArt, loadImg, type ArenaImages, type Clip, type Dir, type FamSheet } from './assets';
import type { PV, RView } from './snapshot';
import { ASSET_BASE } from '../../app/assetBase';
import { bakeFloor, floorLook } from './floor';
import { accentLook, beatKeys, coreKey, coreUrl, type Beat } from '../../presentation/accents';

export interface ViewOpts { reducedMotion: boolean; reducedFx: boolean; shake: boolean; colorblind: boolean; coreSkin: number; trail: number; localSeats: number[]; showHints: boolean; follow: boolean }
export const TEAM_COL = (t: Team, cb: boolean) => (cb ? (t === 0 ? '#3b8dff' : '#ffa31a') : t === 0 ? '#2fe3d1' : '#ff4f9a');
const HERO_COL: Record<string, string> = { kai: '#eeb56c', ren: '#ff4a3d', sora: '#59b8ff', vex: '#a070ff', astra: '#e0b24a' };
/** a registered athlete without a shipped colour wears its kit accent */
const heroCol = (h: string) => HERO_COL[h] ?? HEROES[h]?.accent ?? '#ffffff';
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; col: string; add: boolean; kind: 'spark' | 'ring' | 'glow' | 'conf' | 'burst' | 'streak' | 'img' | 'bloom'; rot?: number; grow?: number; img?: HTMLImageElement; flat?: number }
interface Anim { clip: Clip; t0: number; dir: Dir; strikeAt: number; cast: { clip: Clip; until: number } | null; prevWind: boolean; prevForm: number; xform: number; joy: number }
const TRAIL_STYLES = ['#ffe9a8', '#ff8a4a', '#6ff0e4', '#c79cff'];
/** how close the follow camera may come */
const FOLLOW_MAX = 1.55;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class ArenaView {
  readonly ctx: CanvasRenderingContext2D; w = 1; h = 1; dpr = 1; s = 1; ox = 0; oy = 0; zoom = 1; camX = FIELD.w / 2; camY = FIELD.h / 2;
  private parts: Particle[] = []; private anims = new Map<number, Anim>(); private trail: { x: number; y: number }[] = []; private shakeT = 0; private shakeMag = 0; private famImg = new Map<string, { img: HTMLImageElement; meta: FamSheet } | null>();
  private ghosts: { x: number; y: number; pv: PV; t: number }[] = []; private frameClock = 0;
  private awk: { x: number; y: number; col: string; t: number; tier: number; boom: boolean; idx: number }[] = []; private motes: { x: number; y: number; z: number; sp: number; ph: number }[] = [];
  /** Practice markers in field units (drill beacons and target rings). */
  markers: { x: number; y: number; r: number; col: string; label?: string; on?: boolean }[] = [];
  /** P04: a light stadium floor (measured from its plate) turns additive light into white-out, so big glows there are painted in the athlete's colour instead */
  private light = false; private lightOf: unknown = null;
  private measureLight() {
    const im = this.bakedFloor(); if (im === this.lightOf) return; this.lightOf = im; this.light = false;
    try {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 16;
      const g = cv.getContext('2d')!;
      g.drawImage(im, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      let L = 0;
      for (let i = 0; i < d.length; i += 4) L += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      this.light = L / 256 / 255 > 0.55;
    } catch {
      /* tainted or not ready: treat as dark */
    }
  }
  private floor: { cv: HTMLCanvasElement; plate: unknown; cb: boolean } | null = null;
  private bakedFloor() {
    const { plate, rect } = this.imgs, cb = this.opts.colorblind;
    if (!this.floor || this.floor.plate !== plate || this.floor.cb !== cb) this.floor = { cv: bakeFloor(this.arena, plate, rect, [TEAM_COL(0, cb), TEAM_COL(1, cb)]), plate, cb };
    return this.floor.cv;
  }
  private glowOp(big = true): GlobalCompositeOperation { return this.light && big ? 'source-over' : 'lighter'; }
  /** a black-backed glow sprite as colour on transparency (its brightness becomes its alpha), made once per image, for painting over a light floor */
  private lumCache = new WeakMap<object, HTMLCanvasElement>();
  private onLight(img: HTMLImageElement | HTMLCanvasElement | ImageBitmap): CanvasImageSource {
    const hit = this.lumCache.get(img); if (hit) return hit;
    const w = 'naturalWidth' in img ? img.naturalWidth : img.width, h = 'naturalHeight' in img ? img.naturalHeight : img.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    try {
      const g = cv.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const id = g.getImageData(0, 0, w, h),
        d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const m = Math.max(d[i], d[i + 1], d[i + 2]);
        if (m <= 0) {
          d[i + 3] = 0;
          continue;
        }
        const k = 255 / m;
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k);
        d[i + 2] = Math.min(255, d[i + 2] * k);
        d[i + 3] = Math.min(d[i + 3], m);
      }
      g.putImageData(id, 0, 0);
    } catch {
      return img;
    }
    this.lumCache.set(img, cv); return cv;
  }
  constructor(readonly canvas: HTMLCanvasElement, public imgs: ArenaImages, public opts: ViewOpts, readonly arena = 'gloam') { this.ctx = canvas.getContext('2d')!; this.resize(); }

  /** Fit the field into the viewport with room for the scoreboard (top) and ability dock (bottom). */
  resize() {
    const r = this.canvas.getBoundingClientRect(); this.dpr = Math.min(2, window.devicePixelRatio || 1); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    const padX = this.w < 900 ? 0.02 : 0.05, topPad = Math.max(56, this.h * 0.095), botPad = Math.max(62, this.h * 0.12), gx = FIELD.goalD + 10;
    this.s = Math.min((this.w * (1 - padX * 2)) / (FIELD.w + gx * 2), (this.h - topPad - botPad) / FIELD.h);
    this.ox = (this.w - FIELD.w * this.s) / 2; this.oy = topPad + (this.h - topPad - botPad - FIELD.h * this.s) / 2;
  }
  /** screen point the camera's centre sits on: the middle of the fitted pitch */
  private anchor() { return { x: this.ox + (FIELD.w * this.s) / 2, y: this.oy + (FIELD.h * this.s) / 2 }; }
  toScreen(x: number, y: number) { const a = this.anchor(), k = this.s * this.zoom; return { x: a.x + (x - this.camX) * k, y: a.y + (y - this.camY) * k }; }
  toWorld(cx: number, cy: number) { const r = this.canvas.getBoundingClientRect(), a = this.anchor(), k = this.s * this.zoom; return { x: (cx - r.left - a.x) / k + this.camX, y: (cy - r.top - a.y) / k + this.camY }; }
  /** Follow camera: as close as keeps every local athlete and the core comfortably in frame, never showing more than the fitted view does. */
  private camera(rv: RView, dt: number, o: { replay?: boolean; focus?: { x: number; y: number } | null }) {
    let z = 1, tx = FIELD.w / 2, ty = FIELD.h / 2, rate = 2.6;
    if (o.replay) { z = 1.3; if (o.focus) { tx = o.focus.x; ty = o.focus.y; } rate = 4; }
    else if (this.opts.follow && !this.opts.reducedMotion && rv.phase !== 'ended' && !rv.so) {
      const mine = rv.players.filter(p => p.active && this.opts.localSeats.includes(p.idx)), lead = 0.18, pts = [{ x: rv.core.x + clamp(rv.core.vx * lead, -160, 160), y: rv.core.y + clamp(rv.core.vy * lead, -110, 110) }, ...mine.map(p => ({ x: p.x + p.vx * 0.12, y: p.y + p.vy * 0.12 - 30 }))];
      if (mine.length) {
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        z = clamp(Math.min(this.w / this.s / (x1 - x0 + 560), (FIELD.h + 60) / (y1 - y0 + 330)), 1, FOLLOW_MAX); tx = (x0 + x1) / 2; ty = (y0 + y1) / 2 + 24;
      }
    }
    const k = 1 - Math.exp(-dt * rate), jump = this.camFresh; this.camFresh = false;
    this.zoom += (z - this.zoom) * (jump ? 1 : k * 0.8); const hx = (this.w / this.s / 2) * (1 - 1 / this.zoom), hy = (this.h / this.s / 2) * (1 - 1 / this.zoom);
    this.camX += (tx - this.camX) * (jump ? 1 : k); this.camY += (ty - this.camY) * (jump ? 1 : k); this.camX = clamp(this.camX, FIELD.w / 2 - hx, FIELD.w / 2 + hx); const dock = this.zoom > 1 ? Math.min(1, (this.zoom - 1) * 4) * (96 / (this.s * this.zoom)) : 0; this.camY = clamp(this.camY, FIELD.h / 2 - hy, FIELD.h / 2 + hy + dock);   // the extra keeps an athlete on the bottom line clear of the ability dock
  }
  private camFresh = true;

  // ------------------------------------------------------------------ events -> effects
  event(e: Ev, rv: RView) {
    const fxOn = !this.opts.reducedFx, P = (i: number) => rv.players[i];
    switch (e.t) {
      case 'strike': { const p = P(e.p); if (!p) break; const col = heroCol(p.hero); this.ring(rv.core.x, rv.core.y, col, e.charged ? 90 : 55, 0.35); this.accent(
        p.hero,
        p.form,
        e.charged ? 'heavy' : 'contact',
        rv.core.x,
        rv.core.y,
        e.charged ? 170 : 100,
        e.charged ? 0.45 : 0.3,
        Math.atan2(rv.core.y - p.y, rv.core.x - p.x),
      ); if (fxOn) this.sparks(rv.core.x, rv.core.y, col, e.charged ? 18 : 9, 320); this.shake(e.charged ? 5 : 2, 0.16); break; }
      case 'wall': if (fxOn && e.speed > 380) this.sparks(e.x, e.y, '#fff2c0', 6, 200); break;
      case 'pad': { const pd = PADS[e.pad]; if (pd) this.ring(pd.x, pd.y, '#9cf6ff', pd.big ? 80 : 56, 0.5); break; }
      case 'dash': { const p = P(e.p); if (p) { this.ring(p.x, p.y, TEAM_COL(p.team, this.opts.colorblind), 70, 0.3); for (let i = 0; i < 4; i++) this.ghosts.push({ x: p.x, y: p.y, pv: p, t: 0.26 + i * 0.02 }); } break; }
      case 'ability': { const p = P(e.p); if (!p) break; const a = this.anim(p); const kind = e.kind; a.cast = {
        clip:
          kind.startsWith('sky') || kind === 'guardian_reversal'
            ? 'TxGuard'
            : kind === 'phoenix_lift' || kind === 'dragon_relay' || kind === 'nine_tail' || kind === 'leviathan_relay'
              ? 'Sphere'
              : kind === 'celestial_arc' || kind === 'fox_trail' || kind === 'void_anchor' || kind === 'orbital_field'
                ? 'Beam'
                : 'Dash',
        until: this.frameClock + 0.5,
      }; if (kind.endsWith('_hit')) { this.ring(rv.core.x, rv.core.y, heroCol(p.hero), 110, 0.4); this.accent(p.hero, p.form, 'heavy', rv.core.x, rv.core.y, 190, 0.5); if (fxOn) this.sparks(rv.core.x, rv.core.y, heroCol(p.hero), 16, 380); this.shake(4, 0.15); } else this.abilityFx(p, e.slot, kind); break; }
      case 'form': { const p = P(e.p); if (!p) break; const a = this.anim(p); if (e.on) { a.xform = this.frameClock + 0.9; this.awaken(p); } else this.ring(p.x, p.y, heroCol(p.hero), 70, 0.3); break; }
      case 'stagger': { const p = P(e.p); if (p) this.sparks(p.x, p.y, '#ffffff', 8, 220); break; }
      case 'goal': this.goalFx(e.team, rv); break;
      case 'save': { const p = P(e.p); if (p) { this.ring(rv.core.x, rv.core.y, '#8fffd0', 100, 0.45); if (fxOn) this.sparks(rv.core.x, rv.core.y, '#8fffd0', 14, 300); } break; }
      case 'pass': { const f = P(e.from), t = P(e.to); if (f && t) this.ring(t.x, t.y, '#ffffff', 60, 0.35); break; }
      default: break;
    }
  }
  private goalFx(team: Team, rv: RView) {
    const gx = team === 0 ? FIELD.w : 0, gy = FIELD.h / 2, col = TEAM_COL(team, this.opts.colorblind), fxOn = !this.opts.reducedFx, dir = team === 0 ? -1 : 1;
    this.parts.push({ x: gx, y: gy, vx: 0, vy: 0, life: 1.1, max: 1.1, size: 520, col, add: true, kind: 'burst' }); this.ring(gx, gy, '#ffffff', 260, 1.0); this.ring(gx, gy, col, 380, 1.3);
    if (fxOn) {
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * Math.PI * 2 + Math.random(),
          sp = 160 + Math.random() * 520;
        this.parts.push({
          x: gx + dir * 30,
          y: gy + (Math.random() - 0.5) * 220,
          vx: Math.cos(a) * sp + dir * 260,
          vy: Math.sin(a) * sp,
          life: 1.4 + Math.random(),
          max: 2.2,
          size: 5 + Math.random() * 6,
          col: i % 3 ? col : '#fff4c0',
          add: i % 2 === 0,
          kind: 'conf',
          rot: Math.random() * 6,
        });
      }
    }
    this.shake(9, 0.5); void rv;
  }
  /** Awakening: gather, flash, shockwave, pillar of light, rays and a lasting aura. All additive and cheap. */
  private awaken(p: PV) {
    const col = heroCol(p.hero); this.awk.push({ x: p.x, y: p.y, col, t: 0, tier: Math.max(1, p.form), boom: false, idx: p.idx });
    this.ring(p.x, p.y, col, 90, 0.5); this.warmHero(p.hero, p.form); if (this.opts.reducedFx) { this.bloom(p.x, p.y - 30, col, 200, 0.35); return; }
    this.accent(p.hero, p.form, 'gather', p.x, p.y - 30, 260, 0.4);
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, d = 170 + Math.random() * 120, v = d / 0.34; this.parts.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d - 20, vx: -Math.cos(a) * v * 0.22, vy: -Math.sin(a) * v * 0.22, life: 0.42, max: 0.42, size: 3 + Math.random() * 3, col: i % 3 ? col : '#ffffff', add: true, kind: 'spark' }); }
  }
  private awakenBoom(w: { x: number; y: number; col: string; tier: number; idx: number }) {
    const fx = !this.opts.reducedFx, pv = this.lastRv?.players.find(q => q.idx === w.idx); this.bloom(w.x, w.y - 30, w.col, 230, 0.3); this.shake(5 + w.tier, 0.35);
    if (pv) { this.accent(pv.hero, pv.form, 'ground', w.x, w.y + 4, 300, 0.8); this.accent(pv.hero, pv.form, 'finish', w.x, w.y - 40, 240, 0.7); }
    this.parts.push({ x: w.x, y: w.y, vx: 0, vy: 0, life: 0.9, max: 0.9, size: 300, col: w.col, add: true, kind: 'burst' });
    this.ring(w.x, w.y, this.light ? w.col : '#ffffff', 190, 0.55); this.ring(w.x, w.y, w.col, 330, 0.85); this.ring(w.x, w.y, w.col, 480, 1.2);
    if (fx) { for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2 + Math.random() * 0.2, v = 260 + Math.random() * 520; this.parts.push({ x: w.x, y: w.y - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 80, life: 0.5 + Math.random() * 0.7, max: 1.2, size: 3 + Math.random() * 5, col: i % 4 ? w.col : '#fff6d0', add: true, kind: 'spark' }); } }
  }
  private abilityFx(p: PV, slot: number, kind: string) {
    const col = heroCol(p.hero), big = slot === 2, fx = !this.opts.reducedFx; this.ring(p.x, p.y, col, big ? 190 : 100, big ? 0.7 : 0.45);
    this.accent(p.hero, p.form, big ? 'heavy' : 'cast', p.x + (p.fx ?? 0) * 30, p.y - 26 + (p.fy ?? 0) * 30, big ? 220 : 140, big ? 0.55 : 0.4, Math.atan2(p.fy ?? 0, p.fx ?? 1));
    if (big) { this.ring(p.x, p.y, '#ffffff', 120, 0.4); this.shake(4, 0.2); this.bloom(p.x, p.y - 30, col, 220, 0.3); this.accent(p.hero, p.form, 'ground', p.x, p.y + 4, 220, 0.6); }
    if (fx) {
      const n = big ? 34 : 16;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(p.fy ?? 0, p.fx ?? 1) + (Math.random() - 0.5) * (big ? 2.4 : 1.4),
          v = (big ? 520 : 360) * (0.4 + Math.random() * 0.8);
        this.parts.push({
          x: p.x,
          y: p.y - 20,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: 0.4 + Math.random() * 0.4,
          max: 0.8,
          size: 2.5 + Math.random() * 3.5,
          col: i % 3 ? col : '#ffffff',
          add: true,
          kind: 'spark',
        });
      }
    }
    void kind;
  }
  /** a soft local light where the moment happens (no whole-pitch flash: the core and the opposing aim stay readable) */
  private bloom(x: number, y: number, col: string, size: number, a: number) { this.parts.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size, col, add: true, kind: 'bloom', grow: this.opts.reducedMotion ? a * 0.5 : a }); }
  /** a hero's own Phase 03 element (Kai sparks and novas, Ren claws, Sora shards, Vex cuts, Astra blades and wells): loaded on first sight, skipped until it arrives */
  private accent(hero: string, form: number, beat: Beat, x: number, y: number, size: number, life: number, rot = 0) {
    if (this.opts.reducedFx) return; const l = accentLook(hero, beat), key = l && coreKey(hero, form, l.name); if (!l || !key) return; const url = `${ASSET_BASE}${coreUrl(key)}`, img = imgNow(url);
    if (!img) { void loadImg(url); return; } this.parts.push({ x, y, vx: 0, vy: 0, life, max: life, size, col: '', add: true, kind: 'img', img, rot, flat: l.flat ? 0.5 : 1, grow: beat === 'gather' ? -1 : 1 });
  }
  /** warms a hero's elements (current and next form) so the first ability and the first awakening already have them */
  private warm = new Set<string>();
  private warmHero(hero: string, form: number) { const k = `${hero}:${form}`; if (this.warm.has(k)) return; this.warm.add(k); for (const key of beatKeys(hero, [form, form + 1])) void loadImg(`${ASSET_BASE}${coreUrl(key)}`); }   // the next form too, so an awakening's first accent is already decoded
  private drawAwakenBack() {
    if (!this.awk.length) return; const c = this.ctx, s = this.s;
    for (const w of this.awk) {
      const u = w.t / 1.7, x = this.ox + w.x * s, y = this.oy + w.y * s, env = Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.6; if (env <= 0.01) continue;
      c.save(); const dim = c.createRadialGradient(x, y, 60 * s, x, y, 520 * s); dim.addColorStop(0, 'rgba(0,0,0,0)'); dim.addColorStop(1, `rgba(2,4,16,${0.3 * env})`); c.fillStyle = dim; c.fillRect(-this.w, -this.h, this.w * 3, this.h * 3);
      c.globalCompositeOperation = this.glowOp(); c.translate(x, y + 6 * s); c.scale(1, 0.5); const R = (60 + Math.min(1, u * 2.2) * 80) * s; c.globalAlpha = env * 0.9; c.strokeStyle = w.col; c.lineWidth = Math.max(2, 3 * s);
      c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(0, 0, R * 0.72, 0, Math.PI * 2); c.stroke(); c.rotate(w.t * 1.6);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72); c.lineTo(Math.cos(a + Math.PI * 2 / 3) * R * 0.72, Math.sin(a + Math.PI * 2 / 3) * R * 0.72); c.stroke(); }
      c.restore();
    }
  }
  private drawAwakenFront(dt: number) {
    if (!this.awk.length) return; const c = this.ctx, s = this.s, keep: typeof this.awk = [];
    for (const w of this.awk) {
      w.t += dt; if (!w.boom && w.t >= 0.34) { w.boom = true; this.awakenBoom(w); } if (w.t < 1.7) keep.push(w); if (!w.boom) continue;
      const u = (w.t - 0.34) / 1.36, x = this.ox + w.x * s, y = this.oy + w.y * s, grow = 1 - (1 - Math.min(1, u * 3)) ** 3, fade = Math.max(0, 1 - u) ** 1.4;
      c.save(); c.globalCompositeOperation = this.glowOp(); const lt = this.light;
      const H = (lt ? 360 : 560) * s * grow, W = (34 + 22 * w.tier) * s * (1 - u * 0.4), g = c.createLinearGradient(0, y - H, 0, y); g.addColorStop(0, w.col + '00'); g.addColorStop(0.55, w.col + (lt ? '77' : 'aa')); g.addColorStop(1, lt ? w.col + 'aa' : '#ffffffee'); c.globalAlpha = fade * (lt ? 0.75 : 1); c.fillStyle = g; c.fillRect(x - W / 2, y - H, W, H);
      c.fillStyle = w.col + '55'; c.fillRect(x - W * 1.4, y - H * 0.8, W * 2.8, H * 0.8);
      if (!this.opts.reducedFx) {
        c.translate(x, y - 34 * s);
        c.rotate(w.t * 0.9);
        c.globalAlpha = fade * 0.8;
        for (let i = 0; i < 14; i++) {
          c.rotate((Math.PI * 2) / 14);
          const L = (150 + (i % 2) * 90) * s * grow;
          const rg = c.createLinearGradient(0, 0, L, 0);
          rg.addColorStop(0, lt ? w.col + 'aa' : '#ffffffcc');
          rg.addColorStop(1, w.col + '00');
          c.fillStyle = rg;
          c.beginPath();
          c.moveTo(0, -3 * s);
          c.lineTo(L, 0);
          c.lineTo(0, 3 * s);
          c.fill();
        }
      }
      c.restore();
    }
    this.awk = keep;
  }
  private drawMotes(dt: number) {
    if (this.opts.reducedFx || this.opts.reducedMotion) return; const c = this.ctx, s = this.s; while (this.motes.length < 34) this.motes.push({ x: Math.random() * FIELD.w, y: Math.random() * FIELD.h, z: 0.4 + Math.random() * 0.9, sp: 8 + Math.random() * 16, ph: Math.random() * 6.28 });
    c.save(); c.globalCompositeOperation = 'lighter'; for (const m of this.motes) {
      m.y -= m.sp * dt;
      m.x += Math.sin(this.frameClock * 0.6 + m.ph) * 6 * dt;
      if (m.y < -10) {
        m.y = FIELD.h + 10;
        m.x = Math.random() * FIELD.w;
      }
      c.globalAlpha = 0.08 + 0.1 * Math.sin(this.frameClock * 1.3 + m.ph) ** 2;
      c.fillStyle = '#fff2c8';
      c.beginPath();
      c.arc(this.ox + m.x * s, this.oy + m.y * s, 1.6 * s * m.z + 0.6, 0, Math.PI * 2);
      c.fill();
    } c.restore();
  }
  private ring(x: number, y: number, col: string, size: number, life: number) { this.parts.push({ x, y, vx: 0, vy: 0, life, max: life, size, col, add: true, kind: 'ring' }); }
  private sparks(x: number, y: number, col: string, n: number, sp: number) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.65); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3, max: 0.65, size: 2.5 + Math.random() * 3, col, add: true, kind: 'spark' }); } }
  private shake(mag: number, t: number) { if (!this.opts.shake || this.opts.reducedMotion || this.opts.reducedFx) return; this.shakeMag = Math.max(this.shakeMag, mag); this.shakeT = Math.max(this.shakeT, t); }
  anim(p: PV): Anim { let a = this.anims.get(p.idx); if (!a) { a = { clip: 'Idle', t0: 0, dir: p.team === 0 ? 'east' : 'west', strikeAt: -9, cast: null, prevWind: false, prevForm: 0, xform: -9, joy: 0 }; this.anims.set(p.idx, a); } return a; }
  clearFx() { this.parts = []; this.trail = []; this.ghosts = []; }

  // ------------------------------------------------------------------ frame
  private lastRv: RView | null = null;
  draw(rv: RView, dt: number, o: { replay?: boolean; focus?: { x: number; y: number } | null; hints?: PV | null; aimOf?: (p: PV) => { x: number; y: number } | null } = {}) {
    this.lastRv = rv; this.measureLight(); for (const p of rv.players) this.warmHero(p.hero, p.form);
    const c = this.ctx; this.frameClock += dt; const k = this.dpr; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, this.w, this.h);
    let sx = 0, sy = 0; if (this.shakeT > 0) { this.shakeT -= dt; const m = this.shakeMag * Math.max(0, this.shakeT / 0.3); sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m; if (this.shakeT <= 0) this.shakeMag = 0; }
    this.camera(rv, dt, o); const at = this.anchor();
    c.save(); c.translate(at.x + sx, at.y + sy); c.scale(this.zoom, this.zoom); c.translate(-this.ox - this.camX * this.s, -this.oy - this.camY * this.s);
    this.drawPlate(); this.drawField(rv); this.drawMotes(dt); this.drawPads(rv); this.drawZones(rv); this.drawMarkers(); this.drawAwakenBack();
    this.drawActors(rv, dt, o); this.drawFams(rv); this.drawAwakenFront(dt); this.drawFx(dt); this.drawCore(rv, dt);
    c.restore(); this.vignette(); if (!o.replay) this.drawEdge(rv);
  }
  private drawPlate() {
    const c = this.ctx, im = this.imgs.plate, [x0, y0, x1, y1] = this.imgs.rect; c.fillStyle = '#05060c'; c.fillRect(-this.w, -this.h, this.w * 3, this.h * 3); if (!im) return;
    const fw = FIELD.w * this.s, fh = FIELD.h * this.s, kx = fw / ((x1 - x0) * im.width), ky = fh / ((y1 - y0) * im.height), iw = im.width * kx, ih = im.height * ky, ix = this.ox - x0 * im.width * kx, iy = this.oy - y0 * im.height * ky;
    for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) {
      const px = ix + gx * iw, py = iy + gy * ih; if (px > this.w * 1.2 || px + iw < -this.w * 0.2 || py > this.h * 1.2 || py + ih < -this.h * 0.2) continue;
      c.save(); c.translate(px + (gx % 2 ? iw : 0), py + (gy % 2 ? ih : 0)); c.scale(gx % 2 ? -1 : 1, gy % 2 ? -1 : 1); c.drawImage(im, 0, 0, iw, ih); c.restore();
    }
  }
  private drawField(rv: RView) {
    const c = this.ctx, s = this.s, X = (x: number) => this.ox + x * s, Y = (y: number) => this.oy + y * s, accent = floorLook(this.arena).inlay;
    c.drawImage(this.bakedFloor(), X(0), Y(0), FIELD.w * s, FIELD.h * s); this.drawFloorLight(rv);
    c.save(); c.strokeStyle = 'rgba(255,255,255,0.62)'; c.lineWidth = Math.max(2, 3 * s); c.setLineDash([]);
    c.beginPath(); c.moveTo(X(FIELD.w / 2), Y(0) + 4); c.lineTo(X(FIELD.w / 2), Y(FIELD.h) - 4); c.stroke(); c.beginPath(); c.arc(X(FIELD.w / 2), Y(FIELD.h / 2), 110 * s, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(X(FIELD.w / 2), Y(FIELD.h / 2), 7 * s, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fill();
    c.restore();
    // wall rim glow
    c.save(); c.lineWidth = Math.max(3, 6 * s); c.strokeStyle = 'rgba(255,240,200,0.8)'; c.shadowColor = accent; c.shadowBlur = 14 * s; this.wallPath(c); c.stroke(); c.restore(); this.drawRimRun(accent);
    for (const t of [0, 1] as const) this.drawGoal(t, rv);
  }
  /** the core and awakened athletes light the stone around them */
  private drawFloorLight(rv: RView) {
    const c = this.ctx, s = this.s, pool = (x: number, y: number, r: number, col: string, a: number) => {
      const px = this.ox + x * s, py = this.oy + y * s, g = c.createRadialGradient(px, py, 0, px, py, r * s); g.addColorStop(0, col); g.addColorStop(1, `${col}00`); c.globalAlpha = a; c.fillStyle = g; c.fillRect(px - r * s, py - r * s, r * 2 * s, r * 2 * s);
    };
    c.save(); c.globalCompositeOperation = 'lighter'; pool(rv.core.x, rv.core.y, 210, '#ffd98a', 0.26);
    for (const p of rv.players) if (p.active) pool(p.x, p.y, p.form > 0 ? 190 : 110, p.form > 0 ? heroCol(p.hero) : TEAM_COL(p.team, this.opts.colorblind), p.form > 0 ? 0.34 : 0.2);
    c.restore();
  }
  /** light running along the rim */
  private drawRimRun(col: string) {
    if (this.opts.reducedMotion || this.opts.reducedFx) return; const c = this.ctx, s = this.s, L = 260 * s;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineWidth = Math.max(2, 4 * s); c.strokeStyle = col; c.globalAlpha = 0.45; c.setLineDash([L * 0.35, L * 1.65]); c.lineDashOffset = -this.frameClock * 190 * s; this.wallPath(c); c.stroke(); c.restore();
  }
  /** what the close camera leaves out: an arrow at the screen edge for every athlete outside it */
  private drawEdge(rv: RView) {
    if (this.zoom < 1.04) return; const c = this.ctx, pad = 26, top = this.oy * 0.9, bot = this.h - 22;
    for (const p of rv.players) {
      if (!p.active) continue; const q = this.toScreen(p.x, p.y - 40); if (q.x > 0 && q.x < this.w && q.y > top - 20 && q.y < this.h) continue;
      const x = clamp(q.x, pad, this.w - pad), y = clamp(q.y, top, bot), col = TEAM_COL(p.team, this.opts.colorblind);
      c.save(); c.translate(x, y); c.fillStyle = 'rgba(6,8,20,0.82)'; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill(); c.stroke();
      c.save(); c.rotate(Math.atan2(q.y - y, q.x - x)); c.fillStyle = col; c.beginPath(); c.moveTo(21, 0); c.lineTo(14, -5); c.lineTo(14, 5); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#fff'; c.font = '800 12px Bahnschift, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(p.idx + 1), 0, 0.5); c.restore();
    }
  }
  private wallPath(c: CanvasRenderingContext2D) {
    const s = this.s, X = (x: number) => this.ox + x * s, Y = (y: number) => this.oy + y * s, R = FIELD.corner * s, { w, h } = FIELD;
    c.beginPath(); c.moveTo(X(R / s), Y(0)); c.lineTo(X(w - R / s), Y(0)); c.arcTo(X(w), Y(0), X(w), Y(R / s), R); c.lineTo(X(w), Y(GOAL_TOP));
    c.moveTo(X(w), Y(GOAL_BOT)); c.lineTo(X(w), Y(h - R / s)); c.arcTo(X(w), Y(h), X(w - R / s), Y(h), R); c.lineTo(X(R / s), Y(h)); c.arcTo(X(0), Y(h), X(0), Y(h - R / s), R); c.lineTo(X(0), Y(GOAL_BOT));
    c.moveTo(X(0), Y(GOAL_TOP)); c.lineTo(X(0), Y(R / s)); c.arcTo(X(0), Y(0), X(R / s), Y(0), R);
  }
  private drawGoal(team: Team, rv: RView) {
    const c = this.ctx, s = this.s, X = (x: number) => this.ox + x * s, Y = (y: number) => this.oy + y * s, col = TEAM_COL(team, this.opts.colorblind), d = team === 0 ? -1 : 1, gx = team === 0 ? 0 : FIELD.w, D = FIELD.goalD;
    const x0 = Math.min(gx, gx + d * D), w = D * s, y0 = GOAL_TOP, hh = FIELD.goalW;
    c.save(); const g = c.createLinearGradient(X(gx), 0, X(gx + d * D), 0); g.addColorStop(0, 'rgba(8,10,20,0.35)'); g.addColorStop(1, 'rgba(8,10,20,0.88)'); c.fillStyle = g; c.fillRect(X(x0), Y(y0), w, hh * s);
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i <= 6; i++) { const xx = x0 + (D / 6) * i; c.moveTo(X(xx), Y(y0)); c.lineTo(X(xx), Y(y0 + hh)); } for (let j = 0; j <= 10; j++) { const yy = y0 + (hh / 10) * j; c.moveTo(X(x0), Y(yy)); c.lineTo(X(x0 + D), Y(yy)); } c.stroke();
    c.strokeStyle = col; c.lineWidth = Math.max(3, 5 * s); c.shadowColor = col; c.shadowBlur = 16 * s; c.strokeRect(X(x0), Y(y0), w, hh * s); c.shadowBlur = 0;
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, 3 * s); c.beginPath(); c.moveTo(X(gx), Y(y0)); c.lineTo(X(gx), Y(y0 + hh)); c.stroke();
    const flash = rv.phase === 'goal' && rv.players.length && rv.score[team === 0 ? 1 : 0] > 0 && false; void flash;
    for (const py of [GOAL_TOP, GOAL_BOT]) { c.beginPath(); c.arc(X(gx), Y(py), FIELD.post * s, 0, Math.PI * 2); c.fillStyle = '#f6f2e6'; c.fill(); c.lineWidth = Math.max(2, 3 * s); c.strokeStyle = col; c.stroke(); }
    c.restore();
  }
  private drawPads(rv: RView) {
    const c = this.ctx, s = this.s, now = this.frameClock;
    for (const pd of PADS) {
      const t = rv.pads[pd.id] ?? 0, ready = t <= 0, r = (pd.big ? 38 : 26) * s, x = this.ox + pd.x * s, y = this.oy + pd.y * s, pulse = this.opts.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(now * 4 + pd.id);
      c.save(); c.globalAlpha = ready ? 0.9 : 0.35; c.lineWidth = Math.max(2, 3 * s); c.strokeStyle = '#8ff3ff'; c.shadowColor = '#4fe0ff'; c.shadowBlur = ready ? 14 * s : 0; c.beginPath(); c.arc(x, y, r * pulse, 0, Math.PI * 2); c.stroke();
      c.fillStyle = ready ? 'rgba(90,230,255,0.28)' : 'rgba(40,60,80,0.4)'; c.fill(); c.shadowBlur = 0; c.fillStyle = '#ddfbff'; c.beginPath(); const u = r * 0.5; c.moveTo(x - u, y + u * 0.5); c.lineTo(x, y - u * 0.6); c.lineTo(x + u, y + u * 0.5); c.lineTo(x, y + u * 0.15); c.closePath(); if (ready) c.fill();
      if (!ready) { const total = (pd.big ? 9 : 4) * 60, f = 1 - t / total; c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(x, y, r + 4 * s, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); c.stroke(); }
      c.restore();
    }
  }
  private drawMarkers() {
    const c = this.ctx, t = this.frameClock;
    for (const m of this.markers) {
      const p = { x: this.ox + m.x * this.s, y: this.oy + m.y * this.s },
        r = m.r * this.s,
        pulse = 1 + Math.sin(t * 4 + m.x) * 0.06;
      c.save();
      c.globalAlpha = m.on === false ? 0.35 : 1;
      c.lineWidth = Math.max(2, r * 0.12);
      c.strokeStyle = m.col;
      c.fillStyle = m.col + '33';
      c.beginPath();
      c.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.setLineDash([r * 0.3, r * 0.2]);
      c.lineDashOffset = -t * 20;
      c.beginPath();
      c.arc(p.x, p.y, r * 1.25, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      if (m.label) {
        c.fillStyle = '#fff';
        c.font = `800 ${Math.max(11, r * 0.9)}px Bahnschift, system-ui, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(m.label, p.x, p.y + 1);
      }
      c.restore();
    }
  }
  private drawZones(rv: RView) {
    const c = this.ctx, s = this.s, now = this.frameClock;
    for (const z of rv.zones) {
      const x = this.ox + z.x * s, y = this.oy + z.y * s, r = z.r * s, col = z.kind === 'anchor' ? '#b38aff' : z.kind === 'orbit' ? '#e0b24a' : '#ff8a4a', fade = Math.min(1, z.t / 40);
      c.save(); c.globalAlpha = 0.85 * fade; const g = c.createRadialGradient(x, y, r * 0.1, x, y, r); g.addColorStop(0, z.kind === 'anchor' ? 'rgba(120,70,220,0.5)' : z.kind === 'orbit' ? 'rgba(224,178,74,0.34)' : 'rgba(255,120,60,0.36)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = col; c.lineWidth = Math.max(2, 3 * s); c.setLineDash([10 * s, 8 * s]); c.lineDashOffset = this.opts.reducedMotion ? 0 : -now * 30 * s * (z.kind === 'anchor' ? -1 : 1); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      if (z.kind === 'anchor') { c.beginPath(); c.arc(x, y, r * 0.42, 0, Math.PI * 2); c.stroke(); } if (z.kind === 'orbit') {
        c.setLineDash([]);
        for (let i = 0; i < 3; i++) {
          const a = now * 2.2 * (z.team === 0 ? 1 : -1) + (i / 3) * Math.PI * 2;
          c.beginPath();
          c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, Math.max(3, 6 * s), 0, Math.PI * 2);
          c.fillStyle = '#fff2c0';
          c.fill();
        }
      } c.restore();
    }
    for (const f of rv.fields) {
      const x = this.ox + f.x * s, y = this.oy + f.y * s, tx = -f.ny, ty = f.nx, hl = f.half * s, col = f.kind === 'guard' ? '#7fd0ff' : '#b38aff', fade = Math.min(1, f.t / 20), tele = f.wind > 0;
      c.save(); c.globalAlpha = (tele ? 0.45 : 0.95) * fade; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 18 * s; c.lineWidth = Math.max(4, (tele ? 3 : 9) * s); c.lineCap = 'round'; if (tele) c.setLineDash([8 * s, 8 * s]);
      c.beginPath(); c.moveTo(x - tx * hl, y - ty * hl); c.lineTo(x + tx * hl, y + ty * hl); c.stroke(); c.setLineDash([]); c.globalAlpha *= 0.4; c.lineWidth = Math.max(10, 24 * s); c.stroke(); c.restore();
    }
  }
  private drawFams(rv: RView) {
    const c = this.ctx, s = this.s;
    for (const f of rv.fams) {
      const x0 = this.ox + f.px * s, y0 = this.oy + f.py * s, x1 = this.ox + f.ex * s, y1 = this.oy + f.ey * s, owner = rv.players[f.owner], col = owner ? heroCol(owner.hero) : '#fff', tele = f.wind > 0;
      if (tele || f.t < f.dur) {
        c.save(); c.globalAlpha = tele ? 0.5 + 0.2 * Math.sin(this.frameClock * 14) : 0.22; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 10 * s; c.lineWidth = Math.max(3, (f.kind === 'phoenix' ? f.width * 2 : 8) * s); c.lineCap = 'round'; if (tele) c.setLineDash([12 * s, 10 * s]);
        c.beginPath(); c.moveTo(x0, y0); if (f.kind === 'fox' || f.kind === 'serpent') c.quadraticCurveTo(this.ox + f.cx * s, this.oy + f.cy * s, x1, y1); else c.lineTo(x1, y1); c.stroke(); c.restore();
      }
      if (!tele && f.t < f.dur + 6 && owner) {
        const key = `${owner.hero}:${owner.tier}`; if (!this.famImg.has(key)) { this.famImg.set(key, null); void loadFam(owner.hero, owner.tier).then(v => this.famImg.set(key, v)); }
        const fam = this.famImg.get(key), x = this.ox + f.x * s, y = this.oy + f.y * s, ang = f.kind === 'phoenix' ? Math.atan2(f.dy, f.dx) : Math.atan2(f.dy, f.dx);
        c.save(); c.globalAlpha = Math.min(1, (f.dur + 6 - f.t) / 6);
        if (fam) { const m = fam.meta, fr = Math.floor(this.frameClock * 14) % m.cols, sc = (f.kind === 'phoenix' ? 0.62 : 0.5) * s * 1.6; c.translate(x, y); c.rotate(Math.cos(ang) < 0 ? ang - Math.PI : ang); if (Math.cos(ang) < 0) c.scale(-1, 1); c.drawImage(fam.img, fr * m.fw, 1 * m.fh, m.fw, m.fh, -m.px * sc, -m.py * sc, m.fw * sc, m.fh * sc); }
        else { c.fillStyle = col; c.beginPath(); c.arc(x, y, 14 * s, 0, Math.PI * 2); c.fill(); } c.restore();
      }
    }
  }
  private poseFor(p: PV, a: Anim, rv: RView): { clip: Clip; frame: number; loop: boolean } {
    const now = this.frameClock, sp = Math.hypot(p.vx, p.vy), pack = heroPack(p.hero, p.form);
    const fps = (n: number, f: number) => Math.floor((now - a.t0) * f) % Math.max(1, n); void fps;
    const goalCelebrate = (rv.phase === 'goal' || rv.phase === 'replay' || rv.phase === 'ended') && (rv.phase === 'ended' ? rv.winner === p.team : rv.score[p.team] > 0 && this.lastScorer === p.team);
    if (p.stagger > 0) return { clip: 'Hurt', frame: Math.floor((0.45 - p.stagger) * 20), loop: false };
    if (a.xform > now && pack && hasClip(pack, a.dir, 'Transform')) return { clip: 'Transform', frame: Math.floor((0.9 - (a.xform - now)) * 20), loop: false };
    if (p.abilT > 0 && (p.abilKind === 'solar_drive' || p.abilKind === 'ember_pounce' || p.abilKind === 'comet_feint' || p.abilKind === 'gravity_drive')) return { clip: p.abilKind === 'comet_feint' ? 'Dash' : 'Dash', frame: Math.floor(((now - a.strikeAt) * 22)), loop: false };
    if (a.cast && a.cast.until > now) return { clip: a.cast.clip, frame: Math.floor((0.5 - (a.cast.until - now)) * 40), loop: false };
    if (p.dashT > 0) return { clip: 'Dash', frame: Math.floor((8 - p.dashT) * 1.4), loop: false };
    if (p.windT > 0 || p.contactT > 0) { return { clip: 'BasicPunch', frame: 2 + Math.floor((now - a.strikeAt) * 38), loop: false }; }
    if (now - a.strikeAt < 0.3 && a.strikeAt > 0) return { clip: 'BasicPunch', frame: 2 + Math.floor((now - a.strikeAt) * 38), loop: false };
    if (p.charging) return { clip: 'TxWindup', frame: Math.floor(Math.min(1, p.charge / 0.7) * 7), loop: false };
    if (goalCelebrate && pack && hasClip(pack, a.dir, 'Victory')) return { clip: 'Victory', frame: Math.floor((now - a.joy) * 10), loop: true };
    if (sp > 45) return { clip: 'Run', frame: Math.floor(now * clamp(sp / 28, 8, 20)), loop: true };
    return { clip: 'Idle', frame: Math.floor(now * 9), loop: true };
  }
  lastScorer: Team | -1 = -1;
  private facing(p: PV, a: Anim): Dir {
    const sp = Math.hypot(p.vx, p.vy), busy = p.charging || p.windT > 0 || p.contactT > 0 || p.abilT > 0 || a.cast !== null;
    const vx = busy || sp < 60 ? p.fx : p.vx, vy = busy || sp < 60 ? p.fy : p.vy, ax = Math.abs(vx), ay = Math.abs(vy);
    const cur = a.dir, horiz = cur === 'east' || cur === 'west', next: Dir = horiz ? (ay > ax * 1.25 ? (vy < 0 ? 'north' : 'south') : vx < 0 ? 'west' : 'east') : ax > ay * 1.25 ? (vx < 0 ? 'west' : 'east') : vy < 0 ? 'north' : 'south';
    return next;
  }
  private drawActors(rv: RView, dt: number, o: { hints?: PV | null; aimOf?: (p: PV) => { x: number; y: number } | null }) {
    const c = this.ctx, s = this.s, cb = this.opts.colorblind; const list = rv.players.filter(p => p.active).sort((a, b) => a.y - b.y);
    for (const g of this.ghosts) g.t -= dt; this.ghosts = this.ghosts.filter(g => g.t > 0);
    for (const p of list) {
      const a = this.anim(p), now = this.frameClock, tc = TEAM_COL(p.team, cb), x = this.ox + p.x * s, y = this.oy + p.y * s, local = this.opts.localSeats.includes(p.idx);
      if ((p.windT > 0 || p.contactT > 0) && !a.prevWind) a.strikeAt = now; a.prevWind = p.windT > 0 || p.contactT > 0; if (p.abilT > 0 && a.strikeAt < now - 0.4) a.strikeAt = now; if (p.form !== a.prevForm) { a.prevForm = p.form; if (p.form > 0) void loadHeroPack(p.hero, p.form); }
      if (p.resonance >= (HEROES[p.hero].forms[p.tier + 1]?.threshold ?? 999) * 0.7) void loadHeroPack(p.hero, p.tier + 1);
      a.dir = this.facing(p, a); if (a.joy === 0 || rv.phase === 'live') a.joy = now;
      // contact shadow, ring and charge
      c.save(); c.fillStyle = 'rgba(0,0,0,0.34)'; c.beginPath(); c.ellipse(x, y + 4 * s, PLAYER_R * s * 1.05, PLAYER_R * s * 0.55, 0, 0, Math.PI * 2); c.fill();
      c.lineWidth = Math.max(3, 4.5 * s); c.strokeStyle = tc; c.shadowColor = tc; c.shadowBlur = local ? 14 * s : 6 * s; c.globalAlpha = p.stagger > 0 ? 0.55 : 1; if (p.team === 1) c.setLineDash([9 * s, 6 * s]); c.beginPath(); c.arc(x, y, PLAYER_R * s, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
      if (p.charging || p.charge > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(3, 4 * s); c.beginPath(); c.arc(x, y, (PLAYER_R + 9) * s, -Math.PI / 2, -Math.PI / 2 + Math.min(1, p.charge / 0.7) * Math.PI * 2); c.stroke(); }
      c.restore();
      // after-image on dash
      for (const g of this.ghosts) if (g.pv.idx === p.idx) { c.save(); c.globalAlpha = Math.max(0, g.t) * 1.6; this.sprite(p, a, rv, this.ox + g.x * s, this.oy + g.y * s, true); c.restore(); }
      // boost flame
      if (p.boosting && !this.opts.reducedFx) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const sp = Math.hypot(p.vx, p.vy) || 1,
          bx = -p.vx / sp,
          by = -p.vy / sp;
        const gr = c.createRadialGradient(x + bx * 26 * s, y + by * 26 * s, 2, x + bx * 26 * s, y + by * 26 * s, 34 * s);
        gr.addColorStop(0, 'rgba(255,230,140,0.9)');
        gr.addColorStop(1, 'rgba(255,120,40,0)');
        c.fillStyle = gr;
        c.beginPath();
        c.arc(x + bx * 26 * s, y + by * 26 * s, 34 * s, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // form aura
      if (p.form > 0) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const gr = c.createRadialGradient(x, y - 30 * s, 8, x, y - 30 * s, 70 * s);
        const col = heroCol(p.hero);
        gr.addColorStop(0, col + '66');
        gr.addColorStop(1, col + '00');
        c.fillStyle = gr;
        c.beginPath();
        c.arc(x, y - 30 * s, 70 * s, 0, Math.PI * 2);
        c.fill();
        c.translate(x, y + 5 * s);
        c.scale(1, 0.5);
        c.rotate(now * 1.2);
        c.strokeStyle = col;
        c.globalAlpha = 0.55 + 0.25 * Math.sin(now * 5);
        c.lineWidth = Math.max(2, 2.5 * s);
        c.setLineDash([14 * s, 10 * s]);
        c.beginPath();
        c.arc(0, 0, 46 * s, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        if (!this.opts.reducedFx && Math.random() < dt * (14 + p.form * 8))
          this.parts.push({
            x: p.x + (Math.random() - 0.5) * 36,
            y: p.y - 8,
            vx: (Math.random() - 0.5) * 30,
            vy: -90 - Math.random() * 80,
            life: 0.9,
            max: 0.9,
            size: 2.5 + Math.random() * 2.5,
            col: Math.random() < 0.3 ? '#ffffff' : col,
            add: true,
            kind: 'spark',
          });
      }
      this.sprite(p, a, rv, x, y, false);
      // marker and aim
      const my = y - 128 * s; c.save(); c.fillStyle = tc; c.strokeStyle = 'rgba(0,0,0,0.65)'; c.lineWidth = 2; c.beginPath(); if (p.team === 0) { c.moveTo(x, my + 9 * s); c.lineTo(x - 8 * s, my - 3 * s); c.lineTo(x + 8 * s, my - 3 * s); } else { c.moveTo(x, my + 11 * s); c.lineTo(x - 8 * s, my); c.lineTo(x, my - 11 * s + 11 * s); c.lineTo(x + 8 * s, my); } c.closePath(); c.fill(); c.stroke();
      c.font = `700 ${Math.max(10, 12 * s)}px system-ui, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.75)'; const tag = local ? `P${this.opts.localSeats.indexOf(p.idx) + 1}` : String(p.idx + 1); c.strokeText(tag, x, my - 6 * s); c.fillStyle = '#fff'; c.fillText(tag, x, my - 6 * s); c.restore();
      if (local && this.opts.showHints && rv.phase !== 'ended') {
        const aim = o.aimOf?.(p) ?? { x: p.aimX, y: p.aimY },
          L = 120;
        c.save();
        c.strokeStyle = tc;
        c.globalAlpha = 0.65;
        c.lineWidth = Math.max(2, 3 * s);
        c.setLineDash([7 * s, 7 * s]);
        c.beginPath();
        c.moveTo(x + aim.x * (PLAYER_R + 8) * s, y + aim.y * (PLAYER_R + 8) * s);
        c.lineTo(x + aim.x * (PLAYER_R + L) * s, y + aim.y * (PLAYER_R + L) * s);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        const ax = x + aim.x * (PLAYER_R + L + 4) * s,
          ay = y + aim.y * (PLAYER_R + L + 4) * s;
        c.moveTo(ax, ay);
        c.lineTo(ax - (aim.x * 10 - aim.y * 6) * s, ay - (aim.y * 10 + aim.x * 6) * s);
        c.lineTo(ax - (aim.x * 10 + aim.y * 6) * s, ay - (aim.y * 10 - aim.x * 6) * s);
        c.closePath();
        c.fillStyle = tc;
        c.fill();
        c.restore();
      }
    }
  }
  private sprite(p: PV, a: Anim, rv: RView, x: number, y: number, ghost: boolean) {
    const c = this.ctx, s = this.s, pack = heroPack(p.hero, p.form) ?? heroPack(p.hero, 0);
    if (!pack) { void loadHeroPack(p.hero, p.form); c.fillStyle = heroCol(p.hero); c.beginPath(); c.arc(x, y - 26 * s, 22 * s, 0, Math.PI * 2); c.fill(); return; }
    const pose = this.poseFor(p, a, rv), clip = clipOf(pack, a.dir, pose.clip); if (!clip) return; const { info, img } = clip, n = info.frames;
    const f = pose.loop ? ((pose.frame % n) + n) % n : clamp(pose.frame, 0, n - 1), sc = 0.74 * s * (p.form > 0 ? 1.04 : 1), fw = info.frame_width, fh = info.frame_height;
    c.save(); if (ghost) c.globalCompositeOperation = 'lighter'; c.imageSmoothingEnabled = true; c.drawImage(img, f * fw, 0, fw, fh, x - info.origin_px[0] * sc, y + 6 * s - info.origin_px[1] * sc, fw * sc, fh * sc); c.restore();
  }
  private drawCore(rv: RView, dt: number) {
    const c = this.ctx, s = this.s, x = this.ox + rv.core.x * s, y = this.oy + rv.core.y * s, sp = Math.hypot(rv.core.vx, rv.core.vy);
    this.trail.push({ x: rv.core.x, y: rv.core.y }); if (this.trail.length > 14) this.trail.shift(); if (sp < 60 && this.trail.length > 2) this.trail.splice(0, 2);
    if (this.trail.length > 2 && sp > 140) {
      c.save();
      c.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
      c.lineCap = 'round';
      const col = TRAIL_STYLES[this.opts.trail % 4];
      for (let i = 1; i < this.trail.length; i++) {
        const t = i / this.trail.length,
          a = this.trail[i - 1],
          b = this.trail[i];
        c.strokeStyle = col;
        c.globalAlpha = t * 0.55 * Math.min(1, sp / 900);
        c.lineWidth = Math.max(2, CORE_R * 1.5 * s * t);
        c.beginPath();
        c.moveTo(this.ox + a.x * s, this.oy + a.y * s);
        c.lineTo(this.ox + b.x * s, this.oy + b.y * s);
        c.stroke();
      }
      c.restore();
    }
    // ground marker: always visible
    c.save(); c.fillStyle = this.light ? 'rgba(10,8,24,0.5)' : 'rgba(0,0,0,0.38)'; c.beginPath(); c.ellipse(x, y + 5 * s, CORE_R * s * 1.1, CORE_R * s * 0.6, 0, 0, Math.PI * 2); c.fill(); c.restore();
    const img = this.imgs.core, r = CORE_R * s * 1.28;
    // P04: on a light floor the core sits on a dark halo, so it never melts into the stone
    if (this.light) { c.save(); const hg = c.createRadialGradient(x, y, r * 0.6, x, y, r * 1.75); hg.addColorStop(0, 'rgba(14,10,32,0.62)'); hg.addColorStop(1, 'rgba(14,10,32,0)'); c.fillStyle = hg; c.beginPath(); c.arc(x, y, r * 1.75, 0, Math.PI * 2); c.fill(); c.restore(); }
    c.save(); c.translate(x, y); c.rotate(this.opts.reducedMotion ? 0 : rv.core.spin);
    if (img) c.drawImage(img, -r, -r, r * 2, r * 2); else { c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); } c.restore();
    c.save(); c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(2, 2.6 * s); c.globalAlpha = 0.95; c.beginPath(); c.arc(x, y, CORE_R * s + 1, 0, Math.PI * 2); c.stroke(); c.strokeStyle = this.light ? 'rgba(10,8,24,0.9)' : 'rgba(0,0,0,0.7)'; c.lineWidth = Math.max(1, (this.light ? 2.4 : 1.6) * s); c.beginPath(); c.arc(x, y, CORE_R * s + 3.2, 0, Math.PI * 2); c.stroke(); c.restore(); void dt;
  }
  private drawFx(dt: number) {
    const c = this.ctx, s = this.s; const keep: Particle[] = [];
    for (const p of this.parts) {
      p.life -= dt; if (p.life <= 0) continue; keep.push(p); const u = 1 - p.life / p.max, x = this.ox + p.x * s, y = this.oy + p.y * s;
      // gradient blooms switch to the athlete's colour on a light floor; image glows (black-backed sprites) stay additive but at half strength there
      const onLight = this.light && p.add && (p.kind === 'img' || p.kind === 'burst');
      c.save(); c.globalCompositeOperation = p.add ? (onLight ? 'source-over' : this.glowOp(p.kind === 'bloom')) : 'source-over'; const dim = onLight ? 0.85 : 1; if (onLight) c.filter = 'saturate(1.5) brightness(0.9)';
      if (p.kind === 'ring') { c.globalAlpha = (1 - u) * 0.9; c.strokeStyle = p.col; c.lineWidth = Math.max(2, 5 * s * (1 - u)); c.beginPath(); c.arc(x, y, p.size * s * (0.25 + u * 0.75), 0, Math.PI * 2); c.stroke(); }
      else if (p.kind === 'img' && p.img) { const g = p.grow ?? 1,
        w = p.size * s * (g < 0 ? 1.5 - u * 1.1 : 0.55 + 0.45 * (1 - (1 - u) ** 3)),
        h = w * (p.img.height / Math.max(1, p.img.width)) * (p.flat ?? 1); c.globalAlpha = Math.min(1, (1 - u) * 1.4) * 0.92 * dim; c.translate(x, y); if (p.rot && (p.flat ?? 1) === 1) c.rotate(p.rot); c.drawImage(onLight ? this.onLight(p.img) : p.img, -w / 2, -h / 2, w, h); }
      else if (p.kind === 'bloom') { const r = p.size * s * (0.6 + u * 0.5), gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, this.light ? p.col + '66' : 'rgba(255,250,235,0.5)'); gr.addColorStop(0.35, p.col + (this.light ? '55' : '88')); gr.addColorStop(1, p.col + '00'); c.globalAlpha = (1 - u) * (p.grow ?? 0.5); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); }
      else if (p.kind === 'burst') { const im = this.imgs.burst; c.globalAlpha = (1 - u) * 0.7 * dim; if (im) { const r = p.size * s * (0.4 + u * 0.9); c.drawImage(onLight ? this.onLight(im) : im, x - r, y - r, r * 2, r * 2); } }
      else { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; if (p.kind === 'conf') { p.vy += 120 * dt; } c.globalAlpha = 1 - u; c.fillStyle = p.col; if (p.kind === 'conf') {
        c.translate(x, y);
        c.rotate((p.rot ?? 0) + u * 8);
        c.fillRect(-p.size * s * 0.5, -p.size * s * 0.25, p.size * s, p.size * s * 0.5);
      } else {
        c.beginPath();
        c.arc(x, y, p.size * s * (1 - u * 0.5), 0, Math.PI * 2);
        c.fill();
      } }
      c.restore();
    }
    this.parts = keep.length > 600 ? keep.slice(-600) : keep;
  }
  private vignette() {
    const c = this.ctx, g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.45, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)'); c.fillStyle = g; c.fillRect(0, 0, this.w, this.h);
  }
}
export const preloadHeroes = (heroes: { hero: import('../core/types').HeroId; form: number }[]) => Promise.all(heroes.map(h => loadHeroPack(h.hero, h.form)));
export { arenaArt, loadImg, imgNow, FAM_KEYS };
