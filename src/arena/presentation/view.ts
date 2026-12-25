/** Canvas renderer for the pitch. One camera (field units -> screen) serves the stage, the athletes, the core, the effects, the aim marks and pointer picking. Presentation only: it reads RView and never changes rules state. */
import { ASSET_BASE } from '../../app/assetBase';
import { accentLook, beatKeys, coreKey, coreUrl, type Beat } from '../../presentation/accents';
import { formIdOf } from '../../presentation/forms/forms';
import { UI_FONT } from '../../ui/fonts';
import { HEROES, TUNE, formMods } from '../content/kits';
import { helpAim, passTarget } from '../core/aim';
import { PADS } from '../core/geometry';
import { CORE_R, FIELD, PLAYER_R, STRIKE_KIND, type Ev, type HeroId, type Team } from '../core/types';
import {
  clipOf,
  hasClip,
  heroPack,
  imgNow,
  loadFam,
  loadHeroPack,
  loadImg,
  type ArenaImages,
  type Clip,
  type Dir,
  type FamSheet,
} from './assets';
import { TAU, clamp, glowLine, light, ribbon, type Brush } from './paint';
import type { PV, RView } from './snapshot';
import { Stage } from './stage';
import { Wear, formColour, markUrl, warmWear } from './wear';

export interface ViewOpts {
  reducedMotion: boolean;
  reducedFx: boolean;
  shake: boolean;
  colorblind: boolean;
  coreSkin: number;
  trail: number;
  localSeats: number[];
  showHints: boolean;
  follow: boolean;
  aimHelp: boolean /** face pictures for the markers of athletes outside the picture */;
  face: (p: PV) => string;
}
export const TEAM_COL = (t: Team, cb: boolean) => (cb ? (t === 0 ? '#3b8dff' : '#ffa31a') : t === 0 ? '#2fe3d1' : '#ff4f9a');
const heroCol = (h: string) => HEROES[h]?.accent ?? '#ffffff';
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  col: string;
  kind: 'spark' | 'ring' | 'conf' | 'burst' | 'img' | 'bloom' | 'slash' | 'word' | 'dust';
  rot: number;
  grow: number;
  flat: number;
  img?: HTMLImageElement;
  text?: string;
}
type Pt = { x: number; y: number };
interface Anim {
  dir: Dir;
  strikeAt: number;
  cast: { clip: Clip; until: number } | null;
  winding: boolean;
  form: number;
  xform: number;
  joy: number;
  path: Pt[];
  wear: Wear;
  fam: { x: number; y: number } | null;
}
interface Rise {
  idx: number;
  t: number;
  col: string;
  hot: string;
  tier: number;
  landed: boolean;
  x: number;
  y: number;
}
export interface DrawOpts {
  replay?: boolean;
  focus?: Pt | null;
  aimOf?: (p: PV) => Pt | null;
}
const CORE_COLS = ['#ffc24a', '#ff5a2e', '#4ec8ff', '#a56bff'],
  TRAIL_COLS = ['#ffe9a8', '#ff8a4a', '#6ff0e4', '#c79cff'];
/** how close the camera may come, and how large an athlete is drawn */
const CLOSE = 1.2,
  BODY = 0.94,
  STAGE_BODY = 1.08;

export class ArenaView {
  readonly ctx: CanvasRenderingContext2D;
  w = 1;
  h = 1;
  dpr = 1; /** screen pixels per field unit at rest */
  s = 1;
  zoom = 1;
  camX = FIELD.w / 2;
  camY = FIELD.h / 2;
  /** the part of the screen no HUD covers: the whole pitch fits in it at rest, and the camera keeps the core and your athlete inside it */
  safe = { x: 0, y: 0, w: 1, h: 1 };
  private readonly stage: Stage;
  private parts: Particle[] = [];
  private anims = new Map<number, Anim>();
  private rises: Rise[] = [];
  private ghosts: { x: number; y: number; idx: number; t: number }[] = [];
  private trail: Pt[] = [];
  private lastHit: Team | -1 = -1;
  private squash = 0;
  private shakeT = 0;
  private shakeMag = 0;
  private clock = 0;
  private fresh = true;
  private goalAt = 9;
  private goalSide: Team = 0;
  private famImg = new Map<string, { img: HTMLImageElement; meta: FamSheet } | null>();
  private warm = new Set<string>();
  private rv: RView | null = null;
  /** Practice markers in field units (drill beacons and target rings). */
  markers: { x: number; y: number; r: number; col: string; label?: string; on?: boolean }[] = [];
  lastScorer: Team | -1 = -1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    public imgs: ArenaImages,
    public opts: ViewOpts,
    readonly arena = 'gloam',
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.stage = new Stage(imgs, arena);
    this.resize();
  }

  // ------------------------------------------------------------------ camera
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const top = Math.max(46, this.h * 0.1),
      bot = Math.max(60, this.h * 0.135),
      side = this.w * 0.012;
    this.safe = { x: side, y: top, w: this.w - side * 2, h: this.h - top - bot };
    this.s = Math.min(this.safe.w / (FIELD.w + 250), this.safe.h / (FIELD.h + 26));
  }
  private get k() {
    return this.s * this.zoom;
  }
  private anchor() {
    return { x: this.safe.x + this.safe.w / 2, y: this.safe.y + this.safe.h / 2 };
  }
  toScreen(x: number, y: number) {
    const a = this.anchor();
    return { x: a.x + (x - this.camX) * this.k, y: a.y + (y - this.camY) * this.k };
  }
  toWorld(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect(),
      a = this.anchor();
    return { x: (cx - r.left - a.x) / this.k + this.camX, y: (cy - r.top - a.y) / this.k + this.camY };
  }
  /** As close as keeps every local athlete and the core comfortably inside the safe area; out quickly, in slowly, so it never pumps. */
  private camera(rv: RView, dt: number, o: DrawOpts) {
    let z = 1,
      tx = FIELD.w / 2,
      ty = FIELD.h / 2,
      rate = 3.2;
    const still = this.opts.reducedMotion || !this.opts.follow;
    if (o.replay) {
      z = still ? 1 : 1.5;
      if (o.focus && !still) {
        tx = o.focus.x;
        ty = o.focus.y;
      }
      rate = 5;
    } else if (!still && this.goalAt < 1.5 && rv.phase === 'goal') {
      z = 1.55;
      tx = this.goalSide === 0 ? FIELD.w - 190 : 190;
      ty = FIELD.h / 2;
      rate = 5;
    } else if (!still && rv.phase !== 'ended' && !rv.so) {
      const mine = rv.players.filter(p => p.active && this.opts.localSeats.includes(p.idx)),
        c = rv.core;
      if (mine.length) {
        const pts = [
            { x: c.x, y: c.y },
            { x: c.x + clamp(c.vx * 0.22, -190, 190), y: c.y + clamp(c.vy * 0.22, -120, 120) },
            ...mine.map(p => ({ x: p.x + p.vx * 0.14, y: p.y + p.vy * 0.14 - 40 })),
          ],
          xs = pts.map(p => p.x),
          ys = pts.map(p => p.y),
          x0 = Math.min(...xs),
          x1 = Math.max(...xs),
          y0 = Math.min(...ys),
          y1 = Math.max(...ys);
        z = clamp(Math.min(this.safe.w / this.s / (x1 - x0 + 620), this.safe.h / this.s / (y1 - y0 + 330)), 1, CLOSE);
        tx = (x0 + x1) / 2;
        ty = (y0 + y1) / 2;
      }
    }
    const jump = this.fresh;
    this.fresh = false;
    this.zoom += (z - this.zoom) * (jump ? 1 : 1 - Math.exp(-dt * (z < this.zoom ? 4.2 : o.replay || rv.phase === 'goal' ? 4 : 1.3)));
    const f = jump ? 1 : 1 - Math.exp(-dt * rate);
    this.camX += (tx - this.camX) * f;
    this.camY += (ty - this.camY) * f;
    const hw = this.safe.w / this.k / 2,
      hh = this.safe.h / this.k / 2,
      edgeX = FIELD.w / 2 + 125,
      edgeY = FIELD.h / 2 + 13,
      rx = Math.max(0, edgeX - hw),
      ry = Math.max(0, edgeY - hh);
    this.camX = clamp(this.camX, FIELD.w / 2 - rx, FIELD.w / 2 + rx);
    this.camY = clamp(this.camY, FIELD.h / 2 - ry, FIELD.h / 2 + ry);
  }

  // ------------------------------------------------------------------ events -> effects
  event(e: Ev, rv: RView) {
    const P = (i: number) => rv.players[i],
      core = rv.core,
      cb = this.opts.colorblind;
    switch (e.t) {
      case 'touch': {
        const p = P(e.p);
        if (p) this.lastHit = p.team;
        if (e.speed > 260) this.squash = Math.max(this.squash, 0.5);
        break;
      }
      case 'strike': {
        const p = P(e.p);
        if (!p) break;
        this.lastHit = p.team;
        this.impact(p, e.kind ?? (e.charged ? STRIKE_KIND.charged : STRIKE_KIND.quick), core);
        break;
      }
      case 'whiff': {
        const p = P(e.p);
        if (p) this.slash(p, 0.35);
        break;
      }
      case 'wall':
        this.squash = Math.max(this.squash, clamp(e.speed / 1100, 0, 1));
        if (e.speed > 380) {
          this.sparks(e.x, e.y, '#fff2c0', 7, 230);
          this.ring(e.x, e.y, this.stage.rim, 60, 0.3);
        }
        break;
      case 'pad': {
        const d = PADS[e.pad];
        if (d) {
          this.ring(d.x, d.y, '#9cf6ff', d.big ? 90 : 60, 0.45);
          this.bloom(d.x, d.y, '#46dcff', d.big ? 130 : 90);
          this.sparks(d.x, d.y, '#c8f8ff', d.big ? 14 : 8, 220);
        }
        break;
      }
      case 'dash': {
        const p = P(e.p);
        if (!p) break;
        const a = Math.atan2(p.vy, p.vx);
        this.ring(p.x, p.y, TEAM_COL(p.team, cb), 74, 0.28, 0.6);
        for (let i = 0; i < 4; i++) this.ghosts.push({ x: p.x, y: p.y, idx: p.idx, t: 0.2 + i * 0.03 });
        this.dust(p.x, p.y, a + Math.PI, 7);
        break;
      }
      case 'ability': {
        const p = P(e.p);
        if (!p) break;
        const k = e.kind,
          hit = k.endsWith('_hit');
        this.anim(p).cast = {
          clip:
            k.startsWith('sky') || k === 'guardian_reversal'
              ? 'TxGuard'
              : /phoenix_lift|dragon_relay|nine_tail|leviathan_relay/.test(k)
                ? 'Sphere'
                : /celestial_arc|fox_trail|void_anchor|orbital_field/.test(k)
                  ? 'Beam'
                  : 'Dash',
          until: this.clock + 0.5,
        };
        if (hit) {
          this.lastHit = p.team;
          this.squash = 1;
          this.ring(core.x, core.y, heroCol(p.hero), 120, 0.4);
          this.accent(p, 'heavy', core.x, core.y, 200, 0.5);
          this.sparks(core.x, core.y, heroCol(p.hero), 18, 420);
          this.shake(5, 0.18);
        } else this.abilityFx(p, e.slot);
        break;
      }
      case 'form': {
        const p = P(e.p);
        if (!p) break;
        const a = this.anim(p);
        if (e.on) {
          a.xform = this.clock + 0.9;
          this.awaken(p);
        } else {
          this.ring(p.x, p.y, heroCol(p.hero), 80, 0.35, 0.6);
          this.sparks(p.x, p.y - 40, heroCol(p.hero), 12, 160);
        }
        break;
      }
      case 'stagger': {
        const p = P(e.p);
        if (p) {
          this.sparks(p.x, p.y - 40, '#ffffff', 9, 240);
          this.shake(2, 0.1);
        }
        break;
      }
      case 'goal':
        this.goalFx(e.team);
        break;
      case 'save': {
        const p = P(e.p);
        if (!p) break;
        const col = TEAM_COL(p.team, cb);
        this.ring(core.x, core.y, col, 120, 0.45);
        this.ring(core.x, core.y, '#ffffff', 80, 0.3);
        this.sparks(core.x, core.y, col, 16, 340);
        this.word(p.x, p.y - 150, 'SAVE', col);
        this.stage.rouse(0.4, col);
        break;
      }
      case 'pass': {
        const t = P(e.to);
        if (t) this.ring(t.x, t.y, TEAM_COL(t.team, cb), 70, 0.4, 0.6);
        break;
      }
      default:
        break;
    }
  }
  /** a strike meets the core: a flash at the contact, a crescent of the swing and sparks thrown along the shot */
  private impact(p: PV, kind: number, core: Pt) {
    const col = heroCol(p.hero),
      big = kind === STRIKE_KIND.charged || kind === STRIKE_KIND.dash || kind === STRIKE_KIND.ability,
      a = Math.atan2(p.aimY, p.aimX),
      pass = kind === STRIKE_KIND.pass;
    this.squash = big ? 1 : 0.6;
    this.slash(p, big ? 1 : 0.7);
    this.ring(core.x, core.y, pass ? '#ffffff' : col, big ? 120 : 62, big ? 0.38 : 0.26);
    this.bloom(core.x, core.y, col, big ? 150 : 80);
    if (!pass) this.accent(p, big ? 'heavy' : 'contact', core.x, core.y, big ? 190 : 105, big ? 0.42 : 0.28, a);
    if (!this.opts.reducedFx)
      for (let i = 0; i < (big ? 20 : 8); i++) {
        const q = a + (Math.random() - 0.5) * (big ? 1.1 : 0.8),
          v = (big ? 760 : 420) * (0.35 + Math.random() * 0.8);
        this.add({
          x: core.x,
          y: core.y,
          vx: Math.cos(q) * v,
          vy: Math.sin(q) * v,
          life: 0.22 + Math.random() * 0.26,
          size: 2.4 + Math.random() * (big ? 3 : 1.6),
          col: i % 3 ? col : '#ffffff',
          kind: 'spark',
        });
      }
    if (big) {
      this.ring(core.x, core.y, '#ffffff', 80, 0.22);
      this.shake(6, 0.2);
    } else if (!pass) this.shake(1.6, 0.1);
  }
  private slash(p: PV, k: number) {
    this.add({
      x: p.x,
      y: p.y - 14,
      life: 0.18 + 0.08 * k,
      size: PLAYER_R + 40 + 22 * k,
      col: heroCol(p.hero),
      kind: 'slash',
      rot: Math.atan2(p.aimY, p.aimX),
      grow: k,
    });
  }
  private goalFx(team: Team) {
    const gx = team === 0 ? FIELD.w : 0,
      gy = FIELD.h / 2,
      col = TEAM_COL(team, this.opts.colorblind),
      d = team === 0 ? -1 : 1;
    this.goalAt = 0;
    this.goalSide = team;
    this.stage.goal(team, col);
    this.add({ x: gx, y: gy, life: 1.1, size: 560, col, kind: 'burst' });
    this.ring(gx, gy, '#ffffff', 280, 0.9);
    this.ring(gx, gy, col, 430, 1.2);
    this.shake(11, 0.5);
    if (this.opts.reducedFx) return;
    for (let i = 0; i < 70; i++) {
      const a = (Math.random() - 0.5) * 2.6 + (d > 0 ? 0 : Math.PI),
        v = 220 + Math.random() * 760;
      this.add({
        x: gx + d * 20,
        y: gy + (Math.random() - 0.5) * 170,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.8,
        size: 3 + Math.random() * 4,
        col: i % 3 ? col : '#fff4c0',
        kind: 'spark',
      });
    }
    if (!this.opts.reducedMotion)
      for (let i = 0; i < 90; i++)
        this.add({
          x: gx + d * Math.random() * 760,
          y: -260 - Math.random() * 320,
          vx: (Math.random() - 0.5) * 90,
          vy: 210 + Math.random() * 190,
          life: 2.6 + Math.random(),
          size: 9 + Math.random() * 8,
          col: i % 4 === 0 ? '#fff4c0' : i % 4 === 1 ? '#ffffff' : col,
          kind: 'conf',
          rot: Math.random() * TAU,
        });
  }
  private awaken(p: PV) {
    const id = formIdOf(p.hero, p.form),
      col = id ? formColour(id) : heroCol(p.hero);
    this.rises.push({ idx: p.idx, t: 0, col, hot: '#ffffff', tier: Math.max(1, p.form), landed: false, x: p.x, y: p.y });
    this.warmHero(p.hero, p.form);
    this.accent(p, 'gather', p.x, p.y - 40, 300, 0.4);
    if (this.opts.reducedFx) return;
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU,
        d = 190 + Math.random() * 170;
      this.add({
        x: p.x + Math.cos(a) * d,
        y: p.y - 40 + Math.sin(a) * d,
        vx: -Math.cos(a) * d * 3.4,
        vy: -Math.sin(a) * d * 3.4,
        life: 0.34,
        size: 3 + Math.random() * 3,
        col: i % 3 ? col : '#ffffff',
        kind: 'spark',
      });
    }
  }
  /** the form arrives: everything around it is thrown back */
  private landForm(r: Rise) {
    const p = this.rv?.players.find(q => q.idx === r.idx);
    if (p) {
      r.x = p.x;
      r.y = p.y;
      this.accent(p, 'ground', r.x, r.y + 4, 360, 0.9);
      this.accent(p, 'finish', r.x, r.y - 50, 300, 0.7);
    }
    this.bloom(r.x, r.y - 40, r.col, 380);
    this.add({ x: r.x, y: r.y - 30, life: 0.8, size: 330 + 60 * r.tier, col: r.col, kind: 'burst' });
    this.ring(r.x, r.y, '#ffffff', 230, 0.45, 0.6);
    this.ring(r.x, r.y, r.col, 420, 0.75, 0.6);
    this.ring(r.x, r.y, r.col, 620, 1.1, 0.6);
    this.shake(6 + r.tier * 2, 0.4);
    this.stage.rouse(0.5, r.col);
    if (!this.opts.reducedFx)
      for (let i = 0; i < 80; i++) {
        const a = (i / 80) * TAU + Math.random() * 0.2,
          v = 300 + Math.random() * 640;
        this.add({
          x: r.x,
          y: r.y - 24,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.7 - 90,
          life: 0.5 + Math.random() * 0.7,
          size: 3 + Math.random() * 5,
          col: i % 4 ? r.col : '#ffffff',
          kind: 'spark',
        });
      }
  }
  private abilityFx(p: PV, slot: number) {
    const col = heroCol(p.hero),
      big = slot === 2,
      a = Math.atan2(p.fy ?? 0, p.fx ?? 1);
    this.ring(p.x, p.y, col, big ? 200 : 105, big ? 0.6 : 0.4, 0.6);
    this.accent(p, big ? 'heavy' : 'cast', p.x + Math.cos(a) * 34, p.y - 34 + Math.sin(a) * 34, big ? 250 : 150, big ? 0.55 : 0.4, a);
    if (big) {
      this.ring(p.x, p.y, '#ffffff', 130, 0.35, 0.6);
      this.shake(5, 0.22);
      this.bloom(p.x, p.y - 34, col, 260);
      this.accent(p, 'ground', p.x, p.y + 4, 250, 0.6);
      this.stage.rouse(0.25, col);
    }
    if (this.opts.reducedFx) return;
    for (let i = 0; i < (big ? 34 : 16); i++) {
      const q = a + (Math.random() - 0.5) * (big ? 2.4 : 1.4),
        v = (big ? 560 : 380) * (0.4 + Math.random() * 0.8);
      this.add({
        x: p.x,
        y: p.y - 24,
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v,
        life: 0.35 + Math.random() * 0.4,
        size: 2.5 + Math.random() * 3.5,
        col: i % 3 ? col : '#ffffff',
        kind: 'spark',
      });
    }
  }
  /** a hero's own element (Kai sparks and novas, Ren claws, Sora shards, Vex cuts, Astra blades and wells): loaded on first sight, skipped until it arrives */
  private accent(p: PV, beat: Beat, x: number, y: number, size: number, life: number, rot = 0) {
    if (this.opts.reducedFx) return;
    const l = accentLook(p.hero, beat),
      key = l && coreKey(p.hero, p.form, l.name);
    if (!l || !key) return;
    const url = `${ASSET_BASE}${coreUrl(key)}`,
      img = imgNow(url);
    if (!img) {
      void loadImg(url);
      return;
    }
    this.add({ x, y, life, size, col: '#ffffff', kind: 'img', img, rot, flat: l.flat ? 0.5 : 1, grow: beat === 'gather' ? -1 : 1 });
  }
  /** a hero's elements, current and next form, so the first ability and the first awakening already have them */
  private warmHero(hero: string, form: number) {
    const k = `${hero}:${form}`;
    if (this.warm.has(k)) return;
    this.warm.add(k);
    warmWear(hero);
    for (const key of beatKeys(hero, [form, form + 1])) void loadImg(`${ASSET_BASE}${coreUrl(key)}`);
  }
  private add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'life' | 'size' | 'col' | 'kind'>) {
    this.parts.push({ vx: 0, vy: 0, rot: 0, grow: 1, flat: 1, max: p.life, ...p });
  }
  private ring(x: number, y: number, col: string, size: number, life: number, flat = 1) {
    this.add({ x, y, life, size, col, kind: 'ring', flat });
  }
  private bloom(x: number, y: number, col: string, size: number) {
    this.add({ x, y, life: 0.32, size, col, kind: 'bloom' });
  }
  private word(x: number, y: number, text: string, col: string) {
    this.add({ x, y: Math.max(40, y), vy: -34, life: 0.95, size: 34, col, kind: 'word', text });
  }
  private sparks(x: number, y: number, col: string, n: number, sp: number) {
    if (this.opts.reducedFx) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = sp * (0.35 + Math.random() * 0.65);
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.3 + Math.random() * 0.3,
        size: 2.2 + Math.random() * 2.6,
        col,
        kind: 'spark',
      });
    }
  }
  private dust(x: number, y: number, a: number, n: number) {
    if (this.opts.reducedFx) return;
    for (let i = 0; i < n; i++) {
      const q = a + (Math.random() - 0.5) * 1.2,
        v = 90 + Math.random() * 190;
      this.add({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v * 0.6,
        life: 0.3 + Math.random() * 0.25,
        size: 7 + Math.random() * 9,
        col: '#cfdcf2',
        kind: 'dust',
      });
    }
  }
  private shake(mag: number, t: number) {
    if (!this.opts.shake || this.opts.reducedMotion || this.opts.reducedFx) return;
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, t);
  }
  private anim(p: PV): Anim {
    let a = this.anims.get(p.idx);
    if (!a) {
      a = {
        dir: p.team === 0 ? 'east' : 'west',
        strikeAt: -9,
        cast: null,
        winding: false,
        form: 0,
        xform: -9,
        joy: 0,
        path: [],
        wear: new Wear(),
        fam: null,
      };
      this.anims.set(p.idx, a);
    }
    return a;
  }
  clearFx() {
    this.parts = [];
    this.trail = [];
    this.ghosts = [];
    this.rises = [];
  }

  // ------------------------------------------------------------------ frame
  draw(rv: RView, dt: number, o: DrawOpts = {}) {
    this.rv = rv;
    for (const p of rv.players) this.warmHero(p.hero, p.form);
    const c = this.ctx,
      cb = this.opts.colorblind;
    this.clock += dt;
    this.goalAt += dt;
    this.camera(rv, dt, o);
    let sx = 0,
      sy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const m = this.shakeMag * Math.max(0, this.shakeT / 0.3) * Math.min(1.3, this.h / 720);
      sx = Math.sin(this.clock * 91) * m;
      sy = Math.cos(this.clock * 73) * m;
      if (this.shakeT <= 0) this.shakeMag = 0;
    }
    const at = this.anchor(),
      q = this.dpr * this.k,
      b: Brush = { c, px: 1 / this.k, now: this.clock, dt, calm: this.opts.reducedMotion, plain: this.opts.reducedFx };
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#05060f';
    c.fillRect(0, 0, this.w, this.h);
    c.setTransform(q, 0, 0, q, (at.x + sx) * this.dpr - this.camX * q, (at.y + sy) * this.dpr - this.camY * q);
    this.stage.draw(b, [TEAM_COL(0, cb), TEAM_COL(1, cb)], rv.pads);
    this.drawZones(b, rv);
    this.drawMarkers(b);
    this.drawGround(b, rv, o);
    this.drawCoreGround(b, rv);
    this.drawActors(b, rv, o);
    this.drawFams(b, rv);
    this.drawRises(b);
    this.drawFx(b);
    this.drawCore(b, rv);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.vignette();
    if (!o.replay && rv.phase !== 'ended') this.drawEdge(rv);
  }
  private drawMarkers({ c, now, px }: Brush) {
    for (const m of this.markers) {
      c.save();
      c.globalAlpha = m.on === false ? 0.35 : 1;
      light(c, m.x, m.y, m.r * 1.8, m.col, 0.35);
      c.fillStyle = `${m.col}33`;
      c.beginPath();
      c.arc(m.x, m.y, m.r * (1 + Math.sin(now * 4 + m.x) * 0.06), 0, TAU);
      c.fill();
      glowLine(c, Math.max(2.5, px * 2), m.col);
      c.strokeStyle = m.col;
      c.lineWidth = Math.max(2, px * 1.6);
      c.setLineDash([m.r * 0.3, m.r * 0.2]);
      c.lineDashOffset = -now * 20;
      c.beginPath();
      c.arc(m.x, m.y, m.r * 1.25, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      if (m.label) {
        c.fillStyle = '#fff';
        c.font = `800 ${Math.max(11 * px, m.r * 0.9)}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(m.label, m.x, m.y + 1);
      }
      c.restore();
    }
  }
  private drawZones({ c, now, calm }: Brush, rv: RView) {
    for (const z of rv.zones) {
      const col = z.kind === 'anchor' ? '#b38aff' : z.kind === 'orbit' ? '#e0b24a' : '#ff8a4a',
        a = Math.min(1, z.t / 40),
        dir = z.kind === 'anchor' ? -1 : 1;
      light(c, z.x, z.y, z.r * 1.15, col, 0.62 * a);
      c.save();
      c.globalAlpha = a;
      c.beginPath();
      c.arc(z.x, z.y, z.r, 0, TAU);
      glowLine(c, 3, col);
      c.strokeStyle = col;
      c.lineWidth = 2.5;
      c.translate(z.x, z.y);
      c.rotate(calm ? 0 : now * 0.9 * dir);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        c.beginPath();
        for (let j = 0; j <= 12; j++) {
          const u = j / 12,
            r = z.r * (0.94 - u * 0.72),
            t = u * 2 * dir;
          c.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        }
        c.globalAlpha = a * 0.6;
        c.stroke();
        if (z.kind === 'orbit') {
          c.globalAlpha = a;
          c.fillStyle = '#fff2c0';
          c.beginPath();
          c.arc(z.r * 0.62, 0, 7, 0, TAU);
          c.fill();
        }
      }
      c.restore();
    }
    for (const f of rv.fields) {
      const tx = -f.ny * f.half,
        ty = f.nx * f.half,
        col = f.kind === 'guard' ? '#7fd0ff' : '#b38aff',
        a = Math.min(1, f.t / 20),
        tele = f.wind > 0;
      c.save();
      c.globalAlpha = (tele ? 0.5 : 1) * a;
      c.lineCap = 'round';
      if (tele) c.setLineDash([10, 12]);
      if (!tele) light(c, f.x, f.y, f.half * 1.3, col, 0.5 * a);
      c.beginPath();
      c.moveTo(f.x - tx, f.y - ty);
      c.quadraticCurveTo(f.x + f.nx * 26, f.y + f.ny * 26, f.x + tx, f.y + ty);
      glowLine(c, tele ? 3 : 9, col);
      if (!tele) {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.stroke();
      }
      c.restore();
    }
  }
  /** flat things under the athletes: shadows, team rings, the ring of boost, form marks, ribbons and the local aim */
  private drawGround(b: Brush, rv: RView, o: DrawOpts) {
    const { c, px, now, plain, calm } = b,
      cb = this.opts.colorblind,
      live = rv.phase === 'live' || rv.phase === 'so_live',
      me = rv.players[this.opts.localSeats[0]];
    for (const p of rv.players) {
      if (!p.active) continue;
      const a = this.anim(p),
        tc = TEAM_COL(p.team, cb),
        hc = heroCol(p.hero),
        local = this.opts.localSeats.includes(p.idx),
        sp = Math.hypot(p.vx, p.vy),
        id = p.form > 0 ? formIdOf(p.hero, p.form) : null;
      const last = a.path[a.path.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) > 150) a.path = [];
      if (b.dt > 0) {
        a.path.push({ x: p.x, y: p.y });
        while (a.path.length > (p.boosting || p.dashT > 0 ? 16 : 5)) a.path.shift();
      }
      if (sp > 430 && !plain) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        ribbon(c, a.path, p.form > 0 ? 62 : 46, id ? formColour(id) : tc, clamp((sp - 430) / 260, 0, 1) * 0.55);
        ribbon(c, a.path, 16, '#ffffff', clamp((sp - 430) / 260, 0, 1) * 0.4);
        c.restore();
        if (Math.random() < b.dt * 22) this.dust(p.x, p.y + 8, Math.atan2(-p.vy, -p.vx), 1);
      }
      if (id) {
        const im = imgNow(markUrl(id)),
          g = a.wear.open;
        light(c, p.x, p.y, 210 * g, formColour(id), 0.5, 0.7);
        if (im) {
          const w = 250 * (0.7 + 0.3 * Math.min(1, g)) * (calm ? 1 : 1 + 0.03 * Math.sin(now * 3));
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = (plain ? 0.35 : 0.6) * Math.min(1, g);
          c.drawImage(im, p.x - w / 2, p.y - w / 4, w, w / 2);
          c.restore();
        }
      } else light(c, p.x, p.y, local ? 115 : 90, tc, local ? 0.32 : 0.2, 0.75);
      c.save();
      c.globalAlpha = 0.42;
      c.fillStyle = '#000';
      c.beginPath();
      c.ellipse(p.x, p.y + 5, PLAYER_R * 1.15, PLAYER_R * 0.6, 0, 0, TAU);
      c.fill();
      c.restore();
      c.save();
      c.translate(p.x, p.y + 3);
      c.scale(1, 0.78);
      c.globalAlpha = p.stagger > 0 ? 0.5 : 1;
      if (p.team === 1) {
        c.setLineDash([15, 9]);
        c.lineDashOffset = 5;
      }
      c.beginPath();
      c.arc(0, 0, PLAYER_R + 2, 0, TAU);
      glowLine(c, Math.max(local ? 4.5 : 3.4, px * 2), tc, local ? 1 : 0.85);
      c.setLineDash([]);
      if (local) {
        // the outer ring is the boost that is left
        const R = PLAYER_R + 13,
          u = clamp(p.energy / 100, 0, 1),
          low = p.energy < 20,
          col = low ? '#ff6a4a' : p.boosting ? '#ffffff' : '#6ee8ff';
        c.lineCap = 'round';
        c.globalAlpha = 0.5;
        c.strokeStyle = '#060a18';
        c.lineWidth = 8;
        c.beginPath();
        c.arc(0, 0, R, 0, TAU);
        c.stroke();
        c.globalAlpha = low && !calm ? 0.6 + 0.4 * Math.sin(now * 12) : 1;
        if (u > 0.01) {
          c.strokeStyle = col;
          c.lineWidth = 5;
          c.beginPath();
          c.arc(0, 0, R, TAU / 4 - u * Math.PI, TAU / 4 + u * Math.PI);
          c.stroke();
        }
        if (p.charging && p.charge > 0) {
          const f = clamp(p.charge / TUNE.chargeMax, 0, 1),
            full = f >= 1;
          c.globalAlpha = 1;
          c.beginPath();
          c.arc(0, 0, R + 11, -TAU / 4, -TAU / 4 + f * TAU);
          glowLine(c, full ? 7 : 5, full ? '#ffffff' : '#ffd36a');
        }
      } else if (p.charging && p.charge > 0) {
        c.beginPath();
        c.arc(0, 0, PLAYER_R + 13, -TAU / 4, -TAU / 4 + clamp(p.charge / TUNE.chargeMax, 0, 1) * TAU);
        glowLine(c, 4, hc);
      }
      c.restore();
      if (local && live && this.opts.showHints) this.drawAim(b, rv, p, o.aimOf?.(p) ?? { x: p.aimX, y: p.aimY }, tc);
      if (p !== me && p.disconnected) {
        c.save();
        c.globalAlpha = 0.8;
        c.fillStyle = '#fff';
        c.font = `700 ${12 * px}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.fillText('AWAY', p.x, p.y + 52);
        c.restore();
      }
    }
  }
  /** where you aim, how far a held strike has grown, and, once the core is in reach, exactly where it would go and who a pass would find */
  private drawAim(b: Brush, rv: RView, p: PV, aim: Pt, tc: string) {
    const { c, px } = b,
      d = Math.hypot(aim.x, aim.y) || 1,
      ax = aim.x / d,
      ay = aim.y / d,
      core = rv.core,
      dx = core.x - p.x,
      dy = core.y - p.y,
      gap = Math.hypot(dx, dy),
      near =
        gap <= PLAYER_R + CORE_R + TUNE.reach + formMods(p.hero, p.form).reach &&
        (dx * ax + dy * ay) / (gap || 1) >= (this.opts.aimHelp ? TUNE.helpArc : TUNE.arcCos),
      hot = p.charging ? clamp(p.charge / TUNE.chargeMax, 0, 1) : 0;
    const beam = (x: number, y: number, ux: number, uy: number, from: number, len: number, w: number, col: string, a: number) => {
      const g = c.createLinearGradient(x + ux * from, y + uy * from, x + ux * (from + len), y + uy * (from + len));
      g.addColorStop(0, col);
      g.addColorStop(1, `${col}00`);
      c.save();
      c.globalAlpha = a;
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + ux * from - uy * w, y + uy * from + ux * w);
      c.lineTo(x + ux * (from + len), y + uy * (from + len));
      c.lineTo(x + ux * from + uy * w, y + uy * from - ux * w);
      c.closePath();
      c.fill();
      c.restore();
    };
    const R = PLAYER_R + 24,
      tipx = p.x + ax * R,
      tipy = p.y + 3 + ay * R * 0.86,
      col = hot >= 1 ? '#ffffff' : hot > 0 ? '#ffd36a' : tc;
    beam(p.x, p.y, ax, ay, R, 130 + hot * 170, 5 + hot * 7, col, 0.42 + hot * 0.3);
    c.save();
    c.translate(tipx, tipy);
    c.rotate(Math.atan2(ay, ax));
    c.fillStyle = col;
    c.strokeStyle = 'rgba(4,6,18,0.75)';
    c.lineWidth = Math.max(2, px * 1.4);
    c.beginPath();
    c.moveTo(17, 0);
    c.lineTo(-5, -10);
    c.lineTo(0, 0);
    c.lineTo(-5, 10);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
    const to = passTarget(rv.players, p, ax, ay, core),
      mate = to >= 0 ? rv.players[to] : null;
    if (mate) {
      c.save();
      c.translate(mate.x, mate.y + 3);
      c.scale(1, 0.78);
      c.globalAlpha = near ? 1 : 0.45;
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(2.6, px * 1.8);
      for (let i = 0; i < 4; i++) {
        const q = (i / 4) * TAU + TAU / 8 + (b.calm ? 0 : b.now * 1.4);
        c.beginPath();
        c.arc(0, 0, PLAYER_R + 15, q - 0.36, q + 0.36);
        c.stroke();
      }
      c.restore();
    }
    if (!near) return;
    const [ux, uy] = this.opts.aimHelp ? helpAim(p.team, ax, ay, core) : [ax, ay];
    beam(core.x, core.y, ux, uy, CORE_R + 6, 330 + hot * 260, 8, '#fff1b8', 0.6);
    c.save();
    c.beginPath();
    c.arc(core.x, core.y, CORE_R + 11, 0, TAU);
    glowLine(c, 3, '#fff1b8');
    c.restore();
  }
  private poseFor(p: PV, a: Anim, rv: RView): { clip: Clip; frame: number; loop: boolean } {
    const now = this.clock,
      sp = Math.hypot(p.vx, p.vy),
      pack = heroPack(p.hero, p.form),
      won =
        (rv.phase === 'goal' || rv.phase === 'replay' || rv.phase === 'ended') &&
        (rv.phase === 'ended' ? rv.winner === p.team : rv.score[p.team] > 0 && this.lastScorer === p.team),
      since = now - a.strikeAt;
    if (p.stagger > 0) return { clip: 'Hurt', frame: Math.floor((0.45 - p.stagger) * 20), loop: false };
    if (a.xform > now && pack && hasClip(pack, a.dir, 'Transform'))
      return { clip: 'Transform', frame: Math.floor((0.9 - (a.xform - now)) * 20), loop: false };
    if (p.abilT > 0 && /solar_drive|ember_pounce|comet_feint|gravity_drive/.test(p.abilKind))
      return { clip: 'Dash', frame: Math.floor(since * 22), loop: false };
    if (a.cast && a.cast.until > now) return { clip: a.cast.clip, frame: Math.floor((0.5 - (a.cast.until - now)) * 40), loop: false };
    const swing: Clip = p.strikeKind === STRIKE_KIND.dash && pack && hasClip(pack, a.dir, 'Lunge') ? 'Lunge' : 'BasicPunch';
    if (p.windT > 0 || p.contactT > 0 || (since < 0.3 && a.strikeAt > 0))
      return { clip: swing, frame: 2 + Math.floor(since * 38), loop: false };
    if (p.dashT > 0) return { clip: 'Dash', frame: Math.floor((8 - p.dashT) * 1.4), loop: false };
    if (p.charging) return { clip: 'TxWindup', frame: Math.floor(Math.min(1, p.charge / 0.7) * 7), loop: false };
    if (won && pack && hasClip(pack, a.dir, 'Victory')) return { clip: 'Victory', frame: Math.floor((now - a.joy) * 10), loop: true };
    if (sp > 45) return { clip: 'Run', frame: Math.floor(now * clamp(sp / 28, 8, 20)), loop: true };
    return { clip: 'Idle', frame: Math.floor(now * 9), loop: true };
  }
  private facing(p: PV, a: Anim): Dir {
    const sp = Math.hypot(p.vx, p.vy),
      busy = p.charging || p.windT > 0 || p.contactT > 0 || p.abilT > 0 || a.cast !== null,
      vx = busy || sp < 60 ? p.fx : p.vx,
      vy = busy || sp < 60 ? p.fy : p.vy,
      ax = Math.abs(vx),
      ay = Math.abs(vy),
      horiz = a.dir === 'east' || a.dir === 'west';
    return horiz
      ? ay > ax * 1.25
        ? vy < 0
          ? 'north'
          : 'south'
        : vx < 0
          ? 'west'
          : 'east'
      : ax > ay * 1.25
        ? vx < 0
          ? 'west'
          : 'east'
        : vy < 0
          ? 'north'
          : 'south';
  }
  private drawActors(b: Brush, rv: RView, _o: DrawOpts) {
    const { c, now, px } = b,
      cb = this.opts.colorblind,
      list = rv.players.filter(p => p.active).sort((x, y) => x.y - y.y);
    for (const g of this.ghosts) g.t -= b.dt;
    this.ghosts = this.ghosts.filter(g => g.t > 0);
    for (const p of list) {
      const a = this.anim(p),
        local = this.opts.localSeats.includes(p.idx),
        tc = TEAM_COL(p.team, cb),
        id = p.form > 0 ? formIdOf(p.hero, p.form) : null,
        winding = p.windT > 0 || p.contactT > 0;
      if (winding && !a.winding) a.strikeAt = now;
      a.winding = winding;
      if (p.abilT > 0 && a.strikeAt < now - 0.4) a.strikeAt = now;
      if (a.cast && a.cast.until <= now) a.cast = null;
      if (p.form !== a.form) {
        a.form = p.form;
        if (p.form > 0) void loadHeroPack(p.hero, p.form);
      }
      if (p.resonance >= (HEROES[p.hero].forms[p.tier + 1]?.threshold ?? 999) * 0.7) void loadHeroPack(p.hero, p.tier + 1);
      a.dir = this.facing(p, a);
      if (a.joy === 0 || rv.phase === 'live') a.joy = now;
      const k = BODY * (id ? STAGE_BODY : 1),
        dur = Math.max(1, (HEROES[p.hero].forms[p.form]?.mods.dur ?? 10) * 60),
        gathering = this.rises.some(r => r.idx === p.idx && !r.landed);
      a.wear.update({
        dt: b.dt,
        id: gathering ? null : id,
        left: p.formT / dur,
        x: p.x,
        y: p.y + 6,
        k,
        dir: a.dir,
        vx: p.vx,
        vy: p.vy,
        dashing: p.dashT > 0,
        striking: winding,
        calm: b.calm,
      });
      if (local || p.form > 0) this.drawCompanion(b, p, a);
      a.wear.draw(c, false);
      for (const g of this.ghosts)
        if (g.idx === p.idx) {
          c.save();
          c.globalAlpha = Math.min(0.55, g.t * 2.4);
          this.sprite(c, p, a, rv, g.x + (p.x - g.x) * (1 - g.t / 0.3) * 0.7, g.y + (p.y - g.y) * (1 - g.t / 0.3) * 0.7, k, true);
          c.restore();
        }
      this.sprite(c, p, a, rv, p.x, p.y, k, false);
      a.wear.draw(c, true);
      if (id && !b.plain && Math.random() < b.dt * (16 + p.form * 8))
        this.add({
          x: p.x + (Math.random() - 0.5) * 60,
          y: p.y - 8,
          vx: (Math.random() - 0.5) * 30,
          vy: -100 - Math.random() * 90,
          life: 0.9,
          size: 2.5 + Math.random() * 2.5,
          col: Math.random() < 0.3 ? '#ffffff' : formColour(id),
          kind: 'spark',
        });
      const y = p.y - 150 * k - (b.calm || !local ? 0 : 3 * Math.sin(now * 4)),
        z = Math.max(local ? 11 : 7, px * (local ? 8 : 5));
      c.save();
      c.translate(p.x, y);
      c.fillStyle = tc;
      c.strokeStyle = 'rgba(4,6,18,0.8)';
      c.lineWidth = Math.max(2.5, px * 2);
      c.lineJoin = 'round';
      c.globalAlpha = local ? 1 : 0.85;
      c.beginPath();
      if (p.team === 0) {
        c.moveTo(0, z);
        c.lineTo(-z, -z * 0.5);
        if (local) c.lineTo(0, -z * 0.1);
        c.lineTo(z, -z * 0.5);
      } else {
        c.moveTo(0, z);
        c.lineTo(-z * 0.85, 0);
        c.lineTo(0, -z);
        c.lineTo(z * 0.85, 0);
      }
      c.closePath();
      c.stroke();
      c.fill();
      if (this.opts.localSeats.length > 1 && local) {
        c.font = `800 ${Math.max(17, 13 * px)}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.lineWidth = 5;
        c.strokeText(`P${this.opts.localSeats.indexOf(p.idx) + 1}`, 0, -z - 4);
        c.fillStyle = '#fff';
        c.fillText(`P${this.opts.localSeats.indexOf(p.idx) + 1}`, 0, -z - 4);
      }
      c.restore();
    }
  }
  /** the companion keeps to its hero's shoulder; the signature moves borrow it (drawFams) */
  private drawCompanion(b: Brush, p: PV, a: Anim) {
    const fam = this.famOf(p.hero, p.form),
      side = a.dir === 'west' ? 1 : -1,
      tx = p.x + side * 58,
      ty = p.y - 128,
      f = (a.fam ??= { x: tx, y: ty });
    if (Math.hypot(tx - f.x, ty - f.y) > 260) {
      f.x = tx;
      f.y = ty;
    }
    const e = 1 - Math.exp(-b.dt * 7);
    f.x += (tx - f.x) * e;
    f.y += (ty - f.y) * e;
    if (!fam || this.rv?.fams.some(q => q.owner === p.idx && q.t < q.dur + 6)) return;
    const m = fam.meta,
      c = b.c,
      k = 0.42 * (256 / Math.max(m.fw, m.fh)),
      fr = Math.floor(b.now * 7) % m.cols;
    c.save();
    c.translate(f.x, f.y + (b.calm ? 0 : Math.sin(b.now * 2.6 + p.idx) * 5));
    if (side > 0) c.scale(-1, 1);
    c.drawImage(fam.img, fr * m.fw, 0, m.fw, m.fh, -m.px * k, -m.py * k, m.fw * k, m.fh * k);
    c.restore();
  }
  private famOf(hero: HeroId, form: number) {
    const k = `${hero}:${form}`;
    if (!this.famImg.has(k)) {
      this.famImg.set(k, null);
      void loadFam(hero, form).then(v => this.famImg.set(k, v));
    }
    return this.famImg.get(k) ?? null;
  }
  private sprite(c: CanvasRenderingContext2D, p: PV, a: Anim, rv: RView, x: number, y: number, k: number, ghost: boolean) {
    const pack = heroPack(p.hero, p.form) ?? heroPack(p.hero, 0);
    if (!pack) {
      void loadHeroPack(p.hero, p.form);
      c.fillStyle = heroCol(p.hero);
      c.beginPath();
      c.arc(x, y - 30, 24, 0, TAU);
      c.fill();
      return;
    }
    const pose = this.poseFor(p, a, rv),
      clip = clipOf(pack, a.dir, pose.clip);
    if (!clip) return;
    const { info, img } = clip,
      n = info.frames,
      f = pose.loop ? ((pose.frame % n) + n) % n : clamp(pose.frame, 0, n - 1),
      w = info.frame_width,
      h = info.frame_height;
    c.save();
    if (ghost) c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true;
    c.drawImage(img, f * w, 0, w, h, x - info.origin_px[0] * k, y + 6 - info.origin_px[1] * k, w * k, h * k);
    c.restore();
  }
  private drawFams(b: Brush, rv: RView) {
    const c = b.c;
    for (const f of rv.fams) {
      const own = rv.players[f.owner],
        col = own ? heroCol(own.hero) : '#ffffff',
        tele = f.wind > 0;
      if (tele || f.t < f.dur) {
        c.save();
        c.globalAlpha = tele ? 0.55 + 0.25 * Math.sin(b.now * 14) : 0.3;
        c.lineCap = 'round';
        if (tele) c.setLineDash([16, 13]);
        c.beginPath();
        c.moveTo(f.px, f.py);
        if (f.kind === 'fox' || f.kind === 'serpent') c.quadraticCurveTo(f.cx, f.cy, f.ex, f.ey);
        else c.lineTo(f.ex, f.ey);
        glowLine(c, f.kind === 'phoenix' ? f.width * 0.9 : 8, col);
        c.restore();
      }
      if (tele || f.t >= f.dur + 6 || !own) continue;
      const fam = this.famOf(own.hero, own.tier),
        ang = Math.atan2(f.dy, f.dx),
        back = Math.cos(ang) < 0;
      light(c, f.x, f.y, 150, col, 0.7);
      c.save();
      c.globalAlpha = Math.min(1, (f.dur + 6 - f.t) / 6);
      if (fam) {
        const m = fam.meta,
          k = (f.kind === 'phoenix' ? 1.1 : 0.95) * (256 / Math.max(m.fw, m.fh)),
          fr = Math.floor(b.now * 14) % m.cols;
        c.translate(f.x, f.y);
        c.rotate(back ? ang - Math.PI : ang);
        if (back) c.scale(-1, 1);
        c.drawImage(fam.img, fr * m.fw, m.fh, m.fw, m.fh, -m.px * k, -m.py * k, m.fw * k, m.fh * k);
      } else {
        c.fillStyle = col;
        c.beginPath();
        c.arc(f.x, f.y, 18, 0, TAU);
        c.fill();
      }
      c.restore();
    }
  }
  private drawCoreGround(b: Brush, rv: RView) {
    const c = b.c,
      q = rv.core;
    light(c, q.x, q.y, 190, CORE_COLS[this.opts.coreSkin % 4], 0.42);
    c.save();
    c.fillStyle = 'rgba(2,4,12,0.55)';
    c.beginPath();
    c.ellipse(q.x, q.y + 6, CORE_R * 1.35, CORE_R * 0.95, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  private drawCore(b: Brush, rv: RView) {
    const { c, px } = b,
      q = rv.core,
      sp = Math.hypot(q.vx, q.vy),
      ang = Math.atan2(q.vy, q.vx),
      skin = this.opts.coreSkin % 4,
      tail = this.lastHit >= 0 ? TEAM_COL(this.lastHit as Team, this.opts.colorblind) : CORE_COLS[skin],
      last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) > 190) this.trail = [];
    if (b.dt > 0) this.trail.push({ x: q.x, y: q.y });
    while (this.trail.length > (sp > 120 ? 20 : 2)) this.trail.shift();
    this.squash = Math.max(0, this.squash - b.dt * 6.5);
    if (sp > 120) {
      const a = clamp((sp - 120) / 420, 0, 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      ribbon(c, this.trail, CORE_R * 2.5, tail, a * 0.6);
      ribbon(c, this.trail, CORE_R * 1.25, TRAIL_COLS[this.opts.trail % 4], a * 0.85);
      ribbon(c, this.trail, CORE_R * 0.5, '#ffffff', a * 0.8);
      const im = this.imgs.trails[this.opts.trail % 4];
      if (im && sp > 560 && !b.plain) {
        const L = 110 + Math.min(230, (sp - 560) * 0.28),
          h = L * 0.5;
        c.globalAlpha = clamp((sp - 560) / 420, 0, 1) * 0.9;
        c.translate(q.x, q.y);
        c.rotate(ang + Math.PI);
        c.drawImage(im, -CORE_R, -h / 2, L, h);
      }
      c.restore();
    }
    const run = b.calm ? 1 : 1 + Math.min(0.34, sp / 3600),
      s = b.calm ? 1 : run * (1 - 0.34 * this.squash),
      r = CORE_R * 1.2,
      im = this.imgs.cores[skin];
    light(c, q.x, q.y, 58 + Math.min(40, sp / 24), CORE_COLS[skin], 0.75);
    c.save();
    c.translate(q.x, q.y);
    c.rotate(ang);
    c.scale(s, 1 / s);
    c.beginPath();
    c.arc(0, 0, r + 4.5, 0, TAU);
    c.fillStyle = 'rgba(4,5,16,0.85)';
    c.fill();
    c.save();
    c.rotate(-ang + (b.calm ? 0 : q.spin));
    if (im) c.drawImage(im, -r, -r, r * 2, r * 2);
    else {
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
    }
    c.restore();
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(2.6, px * 1.8);
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
    c.restore();
  }
  private drawRises(b: Brush) {
    const c = b.c,
      keep: Rise[] = [];
    for (const r of this.rises) {
      const p = this.rv?.players.find(q => q.idx === r.idx);
      if (p && r.t < 0.5) {
        r.x = p.x;
        r.y = p.y;
      }
      r.t += b.dt;
      if (!r.landed && r.t >= 0.32) {
        r.landed = true;
        this.landForm(r);
      }
      if (r.t < 1.6) keep.push(r);
      if (!r.landed) {
        light(c, r.x, r.y - 50, 60 + r.t * 420, r.col, 0.9);
        continue;
      }
      const u = clamp((r.t - 0.32) / 1.28, 0, 1),
        fade = (1 - u) ** 1.5,
        H = 900 * (1 - (1 - Math.min(1, u * 4)) ** 3),
        w = (44 + 26 * r.tier) * (1 - u * 0.55),
        g = c.createLinearGradient(0, r.y - H, 0, r.y);
      g.addColorStop(0, `${r.col}00`);
      g.addColorStop(0.5, `${r.col}99`);
      g.addColorStop(1, '#ffffff');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = fade * 0.4;
      c.fillStyle = g;
      c.fillRect(r.x - w * 1.5, r.y - H, w * 3, H);
      c.globalAlpha = fade * 0.85;
      c.fillRect(r.x - w / 2, r.y - H, w, H);
      c.beginPath();
      c.ellipse(r.x, r.y, w * 1.5, w * 0.5, 0, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
      if (!b.plain) {
        c.translate(r.x, r.y - 50);
        c.rotate(b.calm ? 0 : r.t * 0.5);
        c.globalAlpha = fade * 0.55;
        c.fillStyle = r.col;
        for (let i = 0; i < 16; i++) {
          c.rotate(TAU / 16);
          const L = (240 + (i % 2) * 190) * Math.min(1, u * 5);
          c.beginPath();
          c.moveTo(0, -5);
          c.lineTo(L, 0);
          c.lineTo(0, 5);
          c.fill();
        }
      }
      c.restore();
    }
    this.rises = keep;
  }
  private drawFx(b: Brush) {
    const { c, dt, px } = b,
      keep: Particle[] = [];
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      keep.push(p);
      const u = 1 - p.life / p.max;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.save();
      switch (p.kind) {
        case 'ring':
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = (1 - u) ** 1.4;
          c.beginPath();
          {
            const r = p.size * (0.2 + 0.8 * (1 - (1 - u) ** 2.4));
            c.ellipse(p.x, p.y, r, r * p.flat, 0, 0, TAU);
          }
          glowLine(c, Math.max(px * 1.4, 7 * (1 - u)), p.col);
          break;
        case 'bloom':
          light(c, p.x, p.y, p.size * (0.7 + u * 0.5), p.col, (1 - u) * 0.85);
          break;
        case 'img':
          if (p.img) {
            const w = p.size * (p.grow < 0 ? 1.5 - u * 1.1 : 0.55 + 0.45 * (1 - (1 - u) ** 3)),
              h = w * (p.img.height / Math.max(1, p.img.width)) * p.flat;
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = Math.min(1, (1 - u) * 1.4) * 0.92;
            c.translate(p.x, p.y);
            if (p.rot && p.flat === 1) c.rotate(p.rot);
            c.drawImage(p.img, -w / 2, -h / 2, w, h);
          }
          break;
        case 'burst':
          if (this.imgs.burst) {
            const r = p.size * (0.4 + u * 0.9);
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = (1 - u) * 0.75;
            c.drawImage(this.imgs.burst, p.x - r, p.y - r, r * 2, r * 2);
          }
          break;
        case 'slash': {
          const r = p.size,
            sweep = 1.05 * (0.5 + 0.5 * p.grow),
            open = Math.min(1, u * 3);
          c.globalCompositeOperation = 'lighter';
          c.translate(p.x, p.y);
          c.scale(1, 0.86);
          c.rotate(p.rot);
          c.globalAlpha = (1 - u) * (0.35 + 0.65 * p.grow);
          c.fillStyle = p.col;
          c.beginPath();
          c.arc(0, 0, r, -sweep, -sweep + sweep * 2 * open);
          c.arc(-r * 0.28, 0, r * 0.92, -sweep * 0.86 + sweep * 1.72 * open, -sweep * 0.86, true);
          c.closePath();
          c.fill();
          c.strokeStyle = '#ffffff';
          c.lineWidth = 3.5;
          c.beginPath();
          c.arc(0, 0, r, -sweep * 0.8, -sweep * 0.8 + sweep * 1.6 * open);
          c.stroke();
          break;
        }
        case 'conf':
          p.vx += Math.sin(this.clock * 3 + p.rot) * 90 * dt;
          c.globalAlpha = Math.min(1, (1 - u) * 3);
          c.translate(p.x, p.y);
          c.rotate(p.rot + u * 9);
          c.scale(1, Math.cos(u * 16 + p.rot));
          c.fillStyle = p.col;
          c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          break;
        case 'dust':
          p.vx *= 0.93;
          p.vy *= 0.93;
          c.globalAlpha = (1 - u) * 0.2;
          c.fillStyle = p.col;
          c.beginPath();
          c.ellipse(p.x, p.y, p.size * (0.6 + u), p.size * (0.4 + u * 0.6), 0, 0, TAU);
          c.fill();
          break;
        case 'word': {
          const pop = b.calm ? 1 : u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 1.2),
            z = Math.max(p.size, 17 * px);
          c.globalAlpha = Math.min(1, (1 - u) * 2.6);
          c.translate(p.x, p.y);
          c.transform(pop, 0, -0.2 * pop, pop, 0, 0);
          c.font = `800 italic ${z}px ${UI_FONT}`;
          c.textAlign = 'center';
          c.lineJoin = 'round';
          c.lineWidth = z * 0.24;
          c.strokeStyle = 'rgba(4,6,18,0.9)';
          c.strokeText(p.text ?? '', 0, 0);
          c.fillStyle = p.col;
          c.fillText(p.text ?? '', 0, 0);
          break;
        }
        default: {
          p.vx *= 1 - 4.2 * dt;
          p.vy *= 1 - 4.2 * dt;
          const v = Math.hypot(p.vx, p.vy),
            len = clamp(v * 0.045, p.size, 46),
            ux = v ? p.vx / v : 1,
            uy = v ? p.vy / v : 0;
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = Math.min(1, (1 - u) * 1.6);
          c.strokeStyle = p.col;
          c.lineCap = 'round';
          c.lineWidth = Math.max(px, p.size * (1 - u * 0.6));
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(p.x - ux * len, p.y - uy * len);
          c.stroke();
        }
      }
      c.restore();
    }
    this.parts = keep.length > 600 ? keep.slice(-600) : keep;
  }
  /** what the close camera leaves out: a golden arrow for the core, a face for every athlete */
  private drawEdge(rv: RView) {
    if (this.zoom < 1.04) return;
    const c = this.ctx,
      k = clamp(this.h / 720, 0.8, 1.6),
      r = 15 * k,
      x0 = r + 12,
      x1 = this.w - r - 12,
      y0 = this.safe.y + r + 6,
      y1 = this.safe.y + this.safe.h - r;
    const mark = (wx: number, wy: number, slack: number, draw: (x: number, y: number, a: number) => void) => {
      const q = this.toScreen(wx, wy);
      if (q.x > -slack && q.x < this.w + slack && q.y > this.safe.y - 30 && q.y < this.h + slack) return;
      const x = clamp(q.x, x0, x1),
        y = clamp(q.y, y0, y1);
      draw(x, y, Math.atan2(q.y - y, q.x - x));
    };
    const tip = (a: number, col: string, d: number) => {
      c.save();
      c.rotate(a);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(d + 9 * k, 0);
      c.lineTo(d, -6 * k);
      c.lineTo(d, 6 * k);
      c.closePath();
      c.fill();
      c.restore();
    };
    for (const p of rv.players)
      if (p.active)
        mark(p.x, p.y - 50, 0, (x, y, a) => {
          const col = TEAM_COL(p.team, this.opts.colorblind),
            im = imgNow(this.opts.face(p));
          if (!im) void loadImg(this.opts.face(p));
          c.save();
          c.translate(x, y);
          c.globalAlpha = 0.92;
          c.fillStyle = '#0a0e20';
          c.beginPath();
          c.arc(0, 0, r, 0, TAU);
          c.fill();
          if (im) {
            c.save();
            c.clip();
            c.drawImage(im, -r, -r, r * 2, r * 2);
            c.restore();
          }
          c.strokeStyle = col;
          c.lineWidth = 2.5 * k;
          if (p.team === 1) c.setLineDash([6 * k, 3 * k]);
          c.stroke();
          c.setLineDash([]);
          tip(a, col, r + 3 * k);
          c.restore();
        });
    mark(rv.core.x, rv.core.y, -10, (x, y, a) => {
      c.save();
      c.translate(x, y);
      const im = this.imgs.cores[this.opts.coreSkin % 4];
      light(c, 0, 0, r * 2.4, '#ffd36a', 0.8);
      if (im) c.drawImage(im, -r, -r, r * 2, r * 2);
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      tip(a, '#ffd36a', r + 4 * k);
      c.restore();
    });
  }
  private vig: { cv: HTMLCanvasElement; k: string } | null = null;
  private vignette() {
    const k = `${Math.round(this.w)}x${Math.round(this.h)}`;
    if (this.vig?.k !== k) {
      const cv = document.createElement('canvas');
      cv.width = 320;
      cv.height = 180;
      const g = cv.getContext('2d')!,
        r = g.createRadialGradient(160, 90, 80, 160, 90, 190);
      r.addColorStop(0, 'rgba(2,3,12,0)');
      r.addColorStop(1, 'rgba(2,3,12,0.34)');
      g.fillStyle = r;
      g.fillRect(0, 0, 320, 180);
      const t = g.createLinearGradient(0, 0, 0, 26);
      t.addColorStop(0, 'rgba(2,3,12,0.35)');
      t.addColorStop(1, 'rgba(2,3,12,0)');
      g.fillStyle = t;
      g.fillRect(0, 0, 320, 26);
      const d = g.createLinearGradient(0, 180, 0, 146);
      d.addColorStop(0, 'rgba(2,3,12,0.5)');
      d.addColorStop(1, 'rgba(2,3,12,0)');
      g.fillStyle = d;
      g.fillRect(0, 146, 320, 34);
      this.vig = { cv, k };
    }
    this.ctx.drawImage(this.vig.cv, 0, 0, this.w, this.h);
  }
}
export const preloadHeroes = (heroes: { hero: HeroId; form: number }[]) => Promise.all(heroes.map(h => loadHeroPack(h.hero, h.form)));
