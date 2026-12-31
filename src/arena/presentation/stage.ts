/** Everything the match is played on: the stands and their crowd, the painted floor with its lines, the goals and the boost pads. Drawn in field units. */
import { FUEL_PADS, LAUNCH_PADS } from '../core/geometry';
import { TUNE } from '../content/kits';
import { FIELD, GOAL_BOT, GOAL_TOP, type Team } from '../core/types';
import type { ArenaImages } from './assets';
import { TAU, clamp, dyed, glowLine, light, type Brush } from './paint';

const { w: W, h: H } = FIELD,
  MID = H / 2;
/** the goal picture: its height, where the mouth line sits and where the two posts stand (parts of the picture) */
const ART = { mouth: 45, top: 105, bot: 748, h: 800 };
/** the empty walkway around the painted pitch goes under ours, so the stands reach right up to it */
const WALK = { x: 0.052, y: 0.066 };
const RIM: Record<string, string> = { aetherfall: '#ffd987', gloam: '#6fe9ff', ashen: '#ff9a4e', paradox: '#e3a4ff' };
interface Seat {
  x: number;
  y: number;
  rate: number;
  ph: number;
}
/** seats of the crowd: a band around the pitch, away from the corners of the picture */
const SEATS: Seat[] = Array.from({ length: 110 }, (_, i) => {
  const r = (n: number) => {
      const v = Math.sin((i + 1) * n) * 43758.5453;
      return v - Math.floor(v);
    },
    side = i % 4,
    d = 55 + r(12.9) * 190,
    t = r(78.2);
  return {
    x: side < 2 ? -120 + t * (W + 240) : side === 2 ? -d - 90 : W + d + 90,
    y: side === 0 ? -d : side === 1 ? H + d : -60 + t * (H + 120),
    rate: 0.5 + r(39.4) * 0.9,
    ph: r(94.6) * TAU,
  };
});

export class Stage {
  private floor: HTMLCanvasElement | null = null;
  private stands: HTMLCanvasElement | null = null;
  private goals: (HTMLCanvasElement | null)[] = [null, null];
  private made = '';
  /** 0..1: how loud the stands are, and in whose colour */
  private cheer = 0;
  private cheerCol = '#ffffff';
  private hitT = [9, 9];
  constructor(
    private readonly imgs: ArenaImages,
    private readonly arena: string,
  ) {}
  get rim() {
    return RIM[this.arena] ?? RIM.gloam;
  }
  /** someone scored in the goal that `team` attacks */
  goal(team: Team, col: string) {
    this.cheer = 1;
    this.cheerCol = col;
    this.hitT[team === 0 ? 1 : 0] = 0;
  }
  /** a save, a big hit: the stands notice */
  rouse(k: number, col: string) {
    if (k > this.cheer) {
      this.cheer = k;
      this.cheerCol = col;
    }
  }

  private make(cols: [string, string]) {
    const key = cols.join();
    if (this.made === key) return;
    this.made = key;
    const K = 1.1,
      f = document.createElement('canvas');
    f.width = W * K;
    f.height = H * K;
    const g = f.getContext('2d')!;
    g.scale(K, K);
    g.beginPath();
    g.roundRect(0, 0, W, H, FIELD.corner);
    g.clip();
    g.fillStyle = '#141a2c';
    g.fillRect(0, 0, W, H);
    if (this.imgs.pitch) g.drawImage(this.imgs.pitch, 0, 0, W, H);
    const m = g.createRadialGradient(W / 2, MID, 0, W / 2, MID, 480);
    m.addColorStop(0, 'rgba(5,8,22,0.62)');
    m.addColorStop(0.6, 'rgba(5,8,22,0.42)');
    m.addColorStop(1, 'rgba(5,8,22,0)');
    g.fillStyle = m;
    g.fillRect(0, 0, W, H); // the emblem in the middle must not outshine the core
    for (const t of [0, 1] as const) {
      const x = t ? W : 0,
        d = t ? -1 : 1,
        e = g.createLinearGradient(x, 0, x + d * 760, 0);
      e.addColorStop(0, `${cols[t]}4d`);
      e.addColorStop(0.45, `${cols[t]}1f`);
      e.addColorStop(1, `${cols[t]}00`);
      g.fillStyle = e;
      g.fillRect(t ? W - 760 : 0, 0, 760, H);
      g.strokeStyle = cols[t];
      g.globalAlpha = 0.6;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x, MID, 300, 0, TAU);
      g.stroke();
      g.globalAlpha = 0.22;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, MID, 324, 0, TAU);
      g.stroke();
      g.globalAlpha = 1;
      for (const y of [225, H - 225]) {
        g.save();
        g.translate(x + d * 370, y);
        g.scale(d, 1);
        g.strokeStyle = cols[t];
        g.globalAlpha = 0.2;
        g.lineWidth = 7;
        g.lineJoin = 'miter';
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(-14 + i * 24, -20);
          g.lineTo(6 + i * 24, 0);
          g.lineTo(-14 + i * 24, 20);
          g.stroke();
        }
        g.restore();
      }
    }
    g.strokeStyle = 'rgba(240,246,255,0.5)';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(W / 2, 0);
    g.lineTo(W / 2, MID - 165);
    g.moveTo(W / 2, MID + 165);
    g.lineTo(W / 2, H);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, MID, 165, 0, TAU);
    g.stroke();
    const v = g.createRadialGradient(W / 2, MID, 560, W / 2, MID, 1460);
    v.addColorStop(0, 'rgba(4,6,16,0)');
    v.addColorStop(1, 'rgba(4,6,16,0.5)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    this.floor = f;
    const im = this.imgs.plate;
    if (im && !this.stands) {
      const s = document.createElement('canvas');
      s.width = im.width;
      s.height = im.height;
      const q = s.getContext('2d')!;
      q.drawImage(im, 0, 0);
      q.fillStyle = 'rgba(5,7,20,0.3)';
      q.fillRect(0, 0, s.width, s.height);
      this.stands = s;
    }
    this.goals = this.imgs.goal ? cols.map(c => dyed(this.imgs.goal!, c, 0.5)) : [null, null];
  }
  draw(b: Brush, cols: [string, string], pads: readonly number[]) {
    this.make(cols);
    const c = b.c;
    this.cheer = Math.max(0, this.cheer - b.dt * 0.32);
    this.hitT[0] += b.dt;
    this.hitT[1] += b.dt;
    this.drawStands(b);
    this.drawCrowd(b);
    c.save();
    c.globalAlpha = 0.5;
    c.fillStyle = '#02030a';
    c.beginPath();
    c.roundRect(-22, -16, W + 44, H + 44, FIELD.corner + 18);
    c.fill();
    c.restore();
    if (this.floor) c.drawImage(this.floor, 0, 0, W, H);
    this.drawRim(b);
    for (const t of [0, 1] as const) this.drawGoal(b, t, cols[t]);
    this.drawPads(b, pads);
    this.drawLaunch(b, pads);
  }
  private drawStands(b: Brush) {
    const c = b.c,
      im = this.stands,
      [l, t, r, d] = this.imgs.rect,
      x0 = l - WALK.x,
      y0 = t - WALK.y,
      x1 = r + WALK.x,
      y1 = d + WALK.y;
    if (!im) return;
    const w = W / (x1 - x0),
      h = H / (y1 - y0),
      x = -x0 * w,
      y = -y0 * h;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        c.save();
        c.translate(x + i * w + (i ? w : 0), y + j * h + (j ? h : 0));
        c.scale(i ? -1 : 1, j ? -1 : 1);
        c.drawImage(im, 0, 0, w + 0.5, h + 0.5);
        c.restore();
      }
    if (this.cheer > 0.02 && !b.plain && this.imgs.plate) {
      // the house lights come up and the stands jump
      const e = this.cheer,
        hop = b.calm ? 0 : Math.abs(Math.sin(b.now * 9)) * 7 * e;
      c.save();
      c.globalAlpha = e * 0.6;
      c.drawImage(this.imgs.plate, x, y - hop, w, h);
      c.globalCompositeOperation = 'overlay';
      c.globalAlpha = e * 0.4;
      c.fillStyle = this.cheerCol;
      c.fillRect(x, y, w, h);
      c.restore();
    }
  }
  private drawCrowd(b: Brush) {
    if (b.plain || b.calm) return;
    const c = b.c,
      e = this.cheer;
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (e < 0.5) {
      const at = ((b.now * 0.09) % 1.6) * (W + 900) - 700,
        g = c.createLinearGradient(at, 0, at + 420, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.09)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(at, -420, 420, H + 840);
    }
    c.fillStyle = '#ffffff';
    for (const s of SEATS) {
      const u = Math.sin(b.now * s.rate * (1 + e * 2.2) + s.ph),
        k = u > 0 ? u ** (e > 0.2 ? 14 : 46) : 0;
      if (k < 0.06) continue;
      const r = (5 + 7 * e) * k;
      c.globalAlpha = k * 0.95;
      c.beginPath();
      c.moveTo(s.x, s.y - r * 2);
      c.quadraticCurveTo(s.x, s.y, s.x + r * 2, s.y);
      c.quadraticCurveTo(s.x, s.y, s.x, s.y + r * 2);
      c.quadraticCurveTo(s.x, s.y, s.x - r * 2, s.y);
      c.quadraticCurveTo(s.x, s.y, s.x, s.y - r * 2);
      c.fill();
    }
    c.restore();
  }
  private rimPath(c: CanvasRenderingContext2D) {
    const R = FIELD.corner;
    c.beginPath();
    c.moveTo(0, GOAL_TOP);
    c.lineTo(0, R);
    c.arcTo(0, 0, R, 0, R);
    c.lineTo(W - R, 0);
    c.arcTo(W, 0, W, R, R);
    c.lineTo(W, GOAL_TOP);
    c.moveTo(W, GOAL_BOT);
    c.lineTo(W, H - R);
    c.arcTo(W, H, W - R, H, R);
    c.lineTo(R, H);
    c.arcTo(0, H, 0, H - R, R);
    c.lineTo(0, GOAL_BOT);
  }
  private drawRim(b: Brush) {
    const c = b.c,
      col = this.rim;
    c.save();
    this.rimPath(c);
    c.strokeStyle = 'rgba(8,10,24,0.9)';
    c.lineWidth = 15;
    c.stroke();
    glowLine(c, 5, col);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = Math.max(1.4, b.px);
    c.stroke();
    if (!b.calm && !b.plain) {
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      c.strokeStyle = this.cheer > 0.1 ? this.cheerCol : col;
      c.lineWidth = 7 + 6 * this.cheer;
      c.globalAlpha = 0.6;
      c.setLineDash([100, 460]);
      c.lineDashOffset = -b.now * (170 + 700 * this.cheer);
      this.rimPath(c);
      c.stroke();
    }
    c.restore();
  }
  private drawGoal(b: Brush, t: Team, col: string) {
    const c = b.c,
      im = this.goals[t],
      x = t ? W : 0,
      k = FIELD.goalW / (ART.bot - ART.top),
      h = this.hitT[t],
      jolt = h < 1.2 && !b.calm ? Math.sin(h * 26) * Math.exp(-h * 4) * 0.16 : 0;
    light(c, x, MID, 320, col, 0.24 + (h < 1.6 ? (1 - h / 1.6) * 0.7 : 0), 0.8);
    c.save();
    c.translate(x, 0);
    c.scale(t ? 1 : -1, 1);
    if (im) c.drawImage(im, -ART.mouth * k, GOAL_TOP - ART.top * k, im.width * k * (1 + jolt), ART.h * k);
    else {
      c.fillStyle = 'rgba(8,10,20,0.85)';
      c.fillRect(0, GOAL_TOP, FIELD.goalD, FIELD.goalW);
    }
    if (h < 1.1 && !b.plain) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (1 - h / 1.1) * 0.8;
      c.strokeStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        const r = (h * 290 + i * 36) % 180;
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(46, MID, r * 0.42, r, 0, 0, TAU);
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(0, GOAL_TOP + 8);
    c.lineTo(0, GOAL_BOT - 8);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    glowLine(c, 4, col);
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.6, b.px);
    c.stroke();
    c.restore();
  }
  /** the pads that throw a rolling core, and whoever arrives with it, into the Sky Arena */
  private drawLaunch(b: Brush, pads: readonly number[]) {
    const c = b.c,
      im = this.imgs.pad,
      r = TUNE.launchR * 1.32;
    for (const p of LAUNCH_PADS) {
      const left = pads[p.id] ?? 0,
        on = left <= 0;
      if (on) light(c, p.x, p.y, r * 2.2, '#8fe6ff', b.calm ? 0.4 : 0.36 + 0.1 * Math.sin(b.now * 3 + p.id));
      c.save();
      c.translate(p.x, p.y);
      c.globalAlpha = on ? 1 : 0.45;
      if (im) c.drawImage(im, -r, -r, r * 2, r * 2);
      c.globalAlpha = 1;
      if (on && !b.calm && !b.plain) {
        // rings of light leave the pad upward
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#d8f7ff';
        c.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const u = (b.now * 0.7 + i / 3 + p.id * 0.17) % 1;
          c.globalAlpha = Math.sin(u * Math.PI) * 0.5;
          c.beginPath();
          c.ellipse(0, -u * 74, r * (0.62 - u * 0.2), r * (0.42 - u * 0.14), 0, 0, TAU);
          c.stroke();
        }
      } else if (!on) {
        c.strokeStyle = '#bff4ff';
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, r + 6, -TAU / 4, -TAU / 4 + clamp(1 - left / (TUNE.launchCd * 60), 0, 1) * TAU);
        c.stroke();
      }
      c.restore();
    }
  }
  private drawPads(b: Brush, pads: readonly number[]) {
    const c = b.c;
    for (const p of FUEL_PADS) {
      const left = pads[p.id] ?? 0,
        on = left <= 0,
        big = p.big,
        r = big ? 38 : 26,
        beat = b.calm ? 1 : 1 + 0.05 * Math.sin(b.now * 3.4 + p.id);
      if (on) light(c, p.x, p.y, r * 2.1, '#46dcff', 0.42);
      c.save();
      c.translate(p.x, p.y);
      c.lineJoin = 'round';
      const hex = (q: number) => {
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + TAU / 12;
          c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        }
        c.closePath();
      };
      hex(r);
      c.fillStyle = on ? 'rgba(12,58,84,0.85)' : 'rgba(10,16,30,0.7)';
      c.fill();
      if (on) glowLine(c, big ? 4 : 3, '#7deaff');
      else {
        c.strokeStyle = 'rgba(140,190,215,0.35)';
        c.lineWidth = 2;
        c.stroke();
      }
      if (!on) {
        const u = 1 - left / ((big ? TUNE.padBigCd : TUNE.padSmallCd) * 60);
        c.strokeStyle = '#bff4ff';
        c.lineWidth = 3.5;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, r + 7, -TAU / 4, -TAU / 4 + clamp(u, 0, 1) * TAU);
        c.stroke();
      }
      const q = r * 0.62 * (on ? beat : 0.9);
      c.globalAlpha = on ? 1 : 0.3;
      c.fillStyle = on ? '#ecfdff' : '#9cc3d2';
      c.beginPath();
      c.moveTo(q * 0.2, -q);
      c.lineTo(-q * 0.62, q * 0.14);
      c.lineTo(-q * 0.06, q * 0.14);
      c.lineTo(-q * 0.2, q);
      c.lineTo(q * 0.62, -q * 0.18);
      c.lineTo(q * 0.06, -q * 0.18);
      c.closePath();
      c.fill();
      c.restore();
    }
  }
}
