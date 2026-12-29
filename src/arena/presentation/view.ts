/** Canvas renderer for the pitch. One camera (field units -> screen) serves the stage, the athletes, the core, the effects, the aim marks and pointer picking. Presentation only: it reads RView and never changes rules state. */
import { ArenaFx } from './view/ArenaFx';
import { ArenaGround } from './view/ArenaGround';
import { ArenaActors } from './view/ArenaActors';
import { TEAM_COL } from './view/colours';
import { FIELD, type HeroId, type Team } from '../core/types';
import { imgNow, loadHeroPack, loadImg, type ArenaImages } from './assets';
import { TAU, clamp, light, type Brush } from './paint';
import type { PV, RView } from './snapshot';
import { Stage } from './stage';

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
export interface Particle {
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
export type Pt = { x: number; y: number };
export interface Rise {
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
/** how close the camera may come, and how large an athlete is drawn */
const CLOSE = 1.2;

export class ArenaView {
  readonly fx = new ArenaFx(this);
  readonly ground = new ArenaGround(this);
  readonly actors = new ArenaActors(this);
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
  readonly stage: Stage;
  parts: Particle[] = [];
  rises: Rise[] = [];
  ghosts: { x: number; y: number; idx: number; t: number }[] = [];
  /** one for each core in play */ trails: [Pt[], Pt[]] = [[], []];
  lastHit: Team | -1 = -1;
  squash = 0;
  private kick = 0;
  private shakeT = 0;
  private shakeMag = 0;
  clock = 0;
  private fresh = true;
  goalAt = 9;
  goalSide: Team = 0;
  rv: RView | null = null;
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
    return this.s * this.zoom * (1 + this.kick);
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
  /** the highest field line words may use without going under the scoreboard */
  clearTop() {
    return (this.safe.y + 30 - this.anchor().y) / this.k + this.camY;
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
  shake(mag: number, t: number) {
    if (!this.opts.shake || this.opts.reducedMotion || this.opts.reducedFx) return;
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, t);
  }
  /** the camera leans in for a moment as a strike lands */
  punch(k: number) {
    if (this.opts.shake && !this.opts.reducedMotion && !this.opts.reducedFx) this.kick = Math.max(this.kick, k);
  }
  clearFx() {
    this.parts = [];
    this.trails = [[], []];
    this.ghosts = [];
    this.rises = [];
  }

  // ------------------------------------------------------------------ frame
  draw(rv: RView, dt: number, o: DrawOpts = {}) {
    this.rv = rv;
    for (const p of rv.players) this.fx.warmHero(p.hero, p.form);
    const c = this.ctx,
      cb = this.opts.colorblind;
    this.clock += dt;
    this.goalAt += dt;
    this.kick *= Math.exp(-dt * 11);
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
    this.ground.drawZones(b, rv);
    this.ground.drawMarkers(b);
    this.ground.drawGround(b, rv, o);
    const both = rv.spare ? [{ ...rv, core: rv.spare, other: !rv.other }, rv] : [rv];
    for (const v of both) this.ground.drawCoreGround(b, v);
    this.actors.drawActors(b, rv, o);
    this.actors.drawFams(b, rv);
    this.fx.drawRises(b);
    this.fx.drawFx(b);
    for (const v of both) this.actors.drawCore(b, v);
    if (!o.replay) this.actors.drawCalls(b, rv);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.vignette();
    if (!o.replay && rv.phase !== 'ended') this.drawEdge(rv);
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
    for (const q of rv.spare ? [rv.spare, rv.core] : [rv.core])
      mark(q.x, q.y, -10, (x, y, a) => {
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
