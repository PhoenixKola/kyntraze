/** Canvas renderer for the pitch. One camera (field units -> screen) serves the stage, the athletes, the core, the effects, the aim marks and pointer picking. Presentation only: it reads RView and never changes rules state. */
import { ArenaFx } from './view/ArenaFx';
import { ArenaGround } from './view/ArenaGround';
import { ArenaGuests } from './view/ArenaGuests';
import { ArenaActors } from './view/ArenaActors';
import { SkyStage } from './sky';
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
  aimHelp: boolean;
  regalia: boolean /** face pictures for the markers of athletes outside the picture */;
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
  alt: number;
  col: string;
  kind: 'spark' | 'ring' | 'conf' | 'burst' | 'img' | 'bloom' | 'slash' | 'word' | 'dust' | 'cone' | 'rise' | 'crack' | 'star';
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
  alt: number;
}
export interface DrawOpts {
  replay?: boolean;
  focus?: Pt | null;
  aimOf?: (p: PV) => Pt | null;
}
/** how close the camera may come, how far it backs off, and how far at supersonic speed */
const CLOSE = 1.2,
  FAR = 0.86,
  FAST = 0.78,
  /** the part of the pitch the resting camera shows */ SEEN = { w: 1850, h: 926 },
  /** how much smaller the pitch looks from the Sky Arena, and how far up the picture the Sky Arena hangs seen from the pitch */ DROP = 0.4,
  NEARER = 0.06,
  RAISE = 170;
const smooth = (a: number, b: number, v: number) => {
  const u = clamp((v - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

export class ArenaView {
  readonly fx = new ArenaFx(this);
  readonly ground = new ArenaGround(this);
  readonly actors = new ArenaActors(this);
  readonly guests = new ArenaGuests(this);
  readonly ctx: CanvasRenderingContext2D;
  w = 1;
  h = 1;
  dpr = 1;
  /** height of the camera: 0 over the pitch, 1 in the Sky Arena */ up = 0; /** screen pixels per field unit at rest */
  s = 1;
  zoom = 1;
  camX = FIELD.w / 2;
  camY = FIELD.h / 2;
  /** the part of the screen no HUD covers: the whole pitch fits in it at rest, and the camera keeps the core and your athlete inside it */
  safe = { x: 0, y: 0, w: 1, h: 1 };
  readonly stage: Stage;
  readonly sky: SkyStage;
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
  goalSky = false;
  private jolt = { x: 0, y: 0 };
  rv: RView | null = null;
  /** Practice markers in field units (drill beacons and target rings). */
  markers: { x: number; y: number; r: number; col: string; label?: string; on?: boolean; alt?: number }[] = [];
  lastScorer: Team | -1 = -1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    public imgs: ArenaImages,
    public opts: ViewOpts,
    readonly arena = 'gloam',
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.stage = new Stage(imgs, arena);
    this.sky = new SkyStage(imgs, arena);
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
      bot = Math.max(64, this.h * 0.16),
      side = this.w * 0.012;
    this.safe = { x: side, y: top, w: this.w - side * 2, h: this.h - top - bot };
    this.s = Math.min(this.safe.w / SEEN.w, this.safe.h / SEEN.h);
  }
  /** the zoom that shows the whole pitch */
  private get whole() {
    return Math.min(this.safe.w / (FIELD.w + 250), this.safe.h / (FIELD.h + 26)) / this.s;
  }
  /** size and shift of the picture at a height, seen from where the camera is */
  private level(alt: number) {
    const d = alt - this.up;
    return d <= 0 ? { f: 1 + d * (this.opts.reducedMotion ? 0.1 : DROP), dy: 0 } : { f: 1 + d * NEARER, dy: -d * RAISE };
  }
  /** from here on everything is drawn at this height */
  lift(b: Brush, alt: number) {
    const { f, dy } = this.level(alt),
      at = this.anchor(),
      q = this.dpr * this.k * f;
    b.px = 1 / (this.k * f);
    b.c.setTransform(
      q,
      0,
      0,
      q,
      (at.x + this.jolt.x) * this.dpr - this.camX * q,
      (at.y + this.jolt.y) * this.dpr + dy * this.k * this.dpr - this.camY * q,
    );
  }
  /** where a point at one height appears for whoever draws at another */
  seen(x: number, y: number, from: number, on: number) {
    const a = this.level(from),
      b = this.level(on);
    return { x: this.camX + ((x - this.camX) * a.f) / b.f, y: this.camY + ((y - this.camY) * a.f + a.dy - b.dy) / b.f };
  }
  private get k() {
    return this.s * this.zoom * (1 + this.kick);
  }
  private anchor() {
    return { x: this.safe.x + this.safe.w / 2, y: this.safe.y + this.safe.h / 2 };
  }
  toScreen(x: number, y: number, alt = 0) {
    const a = this.anchor(),
      { f, dy } = this.level(alt);
    return { x: a.x + (x - this.camX) * this.k * f, y: a.y + ((y - this.camY) * f + dy) * this.k };
  }
  /** the field point under the pointer, on the floor the camera looks at */
  toWorld(cx: number, cy: number, alt = this.up) {
    const r = this.canvas.getBoundingClientRect(),
      a = this.anchor(),
      { f, dy } = this.level(alt);
    return { x: (cx - r.left - a.x) / (this.k * f) + this.camX, y: ((cy - r.top - a.y) / this.k - dy) / f + this.camY };
  }
  /** the highest field line words may use without going under the scoreboard */
  clearTop() {
    return (this.safe.y + 30 - this.anchor().y) / this.k + this.camY;
  }
  /** Follows your athlete and leans toward the core; closer in a tussle, back at speed, up into the Sky Arena with whoever flies. Out quickly, in slowly, so it never pumps. */
  private camera(rv: RView, dt: number, o: DrawOpts) {
    const mine = rv.players.filter(p => p.active && this.opts.localSeats.includes(p.idx));
    let z = this.whole,
      up = 0,
      tx = FIELD.w / 2,
      ty = FIELD.h / 2,
      rate = 3.2;
    const still = this.opts.reducedMotion || !this.opts.follow;
    if (o.replay) {
      up = rv.core.alt;
      if (!still) z = 1.35;
      if (o.focus && !still) {
        tx = o.focus.x;
        ty = o.focus.y;
      }
      rate = 5;
    } else if (this.goalAt < 1.5 && rv.phase === 'goal') {
      up = this.goalSky ? 1 : 0;
      if (!still) {
        z = 1.4;
        tx = this.goalSide === 0 ? FIELD.w - 300 : 300;
      }
      ty = FIELD.h / 2;
      rate = 5;
    } else if (rv.phase !== 'ended' && mine.length) {
      const c = rv.core;
      up = mine.reduce((n, p) => n + p.alt, 0) / mine.length;
      if (!still) {
        const own = mine.map(p => ({ x: p.x + p.vx * 0.16, y: p.y + p.vy * 0.12 - 40 })),
          pts = [{ x: c.x + clamp(c.vx * 0.2, -220, 220), y: c.y + clamp(c.vy * 0.2, -140, 140) }, ...own],
          span = (list: Pt[]) => {
            const xs = list.map(p => p.x),
              ys = list.map(p => p.y);
            return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
          },
          all = span(pts),
          us = span(own),
          fit = (e: typeof all, mx: number, my: number) =>
            Math.min(this.safe.w / this.s / (e.x1 - e.x0 + mx), this.safe.h / this.s / (e.y1 - e.y0 + my)),
          fast = Math.max(...mine.map(p => Math.hypot(p.vx, p.vy))),
          far = mine.some(p => p.sonic) ? FAST : FAR;
        // two on one screen must both stay in the picture, whatever that takes
        z = Math.max(
          this.whole,
          Math.min(clamp(fit(all, 620, 340), far, CLOSE) * (1 - 0.1 * clamp((fast - 450) / 400, 0, 1)), fit(us, 420, 330)),
        );
        const hw = this.safe.w / (this.s * z) / 2 - 190,
          hh = this.safe.h / (this.s * z) / 2 - 150;
        tx = clamp((all.x0 + all.x1) / 2, us.x1 - hw, Math.max(us.x1 - hw, us.x0 + hw));
        ty = clamp((all.y0 + all.y1) / 2, us.y1 - hh, Math.max(us.y1 - hh, us.y0 + hh));
        rate = 5;
      }
    }
    const jump = this.fresh;
    this.fresh = false;
    this.up += (up - this.up) * (jump ? 1 : 1 - Math.exp(-dt * 7));
    if (Math.abs(up - this.up) < 0.002) this.up = up;
    this.zoom += (z - this.zoom) * (jump ? 1 : 1 - Math.exp(-dt * (z < this.zoom ? 3 : o.replay || rv.phase === 'goal' ? 4 : 1.3)));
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
    this.jolt = { x: sx, y: sy };
    const b: Brush = { c, px: 1 / this.k, up: this.up, now: this.clock, dt, calm: this.opts.reducedMotion, plain: this.opts.reducedFx },
      cols: [string, string] = [TEAM_COL(0, cb), TEAM_COL(1, cb)],
      inSky = smooth(0.2, 0.95, this.up),
      both = rv.spare ? [{ ...rv, core: rv.spare, other: !rv.other }, rv] : [rv],
      aloft = both.some(v => v.core.alt > 0.02) || rv.players.some(p => p.active && p.alt > 0.02);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#05060f';
    c.fillRect(0, 0, this.w, this.h);
    this.lift(b, 0);
    this.stage.draw(b, cols, rv.pads);
    this.ground.drawZones(b, rv, false);
    this.ground.drawMarkers(b, false);
    this.floor(b, rv, both, o, false);
    this.fx.drawFx(b, false);
    if (inSky > 0) {
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.sky.haze(c, this.w, this.h, inSky);
      this.lift(b, 0.5);
      this.sky.under(b, inSky);
    }
    this.hint += ((aloft ? 0.62 : 0) - this.hint) * (1 - Math.exp(-dt * 5));
    this.lift(b, 1);
    this.sky.draw(b, cols, rv.pads, inSky, this.hint);
    this.ground.drawZones(b, rv, true);
    this.ground.drawMarkers(b, true);
    if (inSky > 0.3) this.ground.drawBelow(b, rv, both, inSky);
    this.floor(b, rv, both, o, true);
    this.fx.drawFx(b, true);
    this.lift(b, this.up);
    if (!o.replay) this.actors.drawCalls(b, rv);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.vignette();
    if (!o.replay && rv.phase !== 'ended') this.drawEdge(rv);
  }
  private hint = 0;
  /** everyone and everything on one of the two floors */
  private floor(b: Brush, rv: RView, both: RView[], o: DrawOpts, sky: boolean) {
    if (!sky) this.guests.drawGround(b, rv);
    this.ground.drawGround(b, rv, o, sky);
    if (!sky) this.lift(b, 0);
    for (const v of both) this.ground.drawCoreGround(b, v, sky);
    this.actors.drawActors(b, rv, o, sky);
    this.actors.drawFams(b, rv, sky);
    this.fx.drawRises(b, sky);
    if (!sky && rv.guest) {
      this.lift(b, 0);
      this.guests.drawAir(b, rv);
    }
    for (const v of both) if (v.core.alt >= 0.5 === sky) this.actors.drawCore(b, v);
  }
  /** what the close camera leaves out: a golden arrow for the core, a face for every athlete */
  private drawEdge(rv: RView) {
    const c = this.ctx,
      k = clamp(this.h / 720, 0.8, 1.6),
      r = 15 * k,
      x0 = r + 12,
      x1 = this.w - r - 12,
      y0 = this.safe.y + r + 6,
      y1 = this.safe.y + this.safe.h - r;
    const mark = (wx: number, wy: number, alt: number, slack: number, draw: (x: number, y: number, a: number) => void) => {
      const q = this.toScreen(wx, wy, alt);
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
        mark(p.x, p.y - 50, p.alt, 0, (x, y, a) => {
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
      mark(q.x, q.y, q.alt, -10, (x, y, a) => {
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
