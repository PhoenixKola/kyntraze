/** The Sky Arena over the pitch: clouds around a floor of light, a glowing rail, the two rings that count double and the boost orbs. Drawn in field units, on the upper floor. */
import { SKY_ORBS } from '../core/geometry';
import { TUNE } from '../content/kits';
import { FIELD, RING_BOT, RING_TOP, type Team } from '../core/types';
import type { ArenaImages } from './assets';
import { TAU, clamp, dyed, glowLine, light, type Brush } from './paint';

const { w: W, h: H } = FIELD,
  MID = H / 2,
  /** the ring picture: its size, where the mouth line sits and where the two tips stand */ RING = {
    w: 261,
    h: 640,
    mouth: 60,
    top: 50,
    bot: 602,
  };
/** colour of the rail, the lines and the air between the floors */
const AIR: Record<string, [string, string]> = {
  aetherfall: ['#ffe2a0', '#1a2c5c'],
  gloam: ['#8ff0ff', '#0a2440'],
  ashen: ['#ffb070', '#33101a'],
  paradox: ['#e9b4ff', '#25104a'],
};

/** the cloud picture with its borders faded out, so it can drift freely */
function soft(im: HTMLImageElement): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 576;
  const g = cv.getContext('2d')!;
  g.drawImage(im, 0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [
    [cv.width, 0],
    [0, cv.height],
  ]) {
    const l = g.createLinearGradient(0, 0, x, y);
    l.addColorStop(0, 'rgba(0,0,0,0)');
    l.addColorStop(0.24, '#000');
    l.addColorStop(0.76, '#000');
    l.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, cv.width, cv.height);
  }
  return cv;
}

export class SkyStage {
  private rings: (HTMLCanvasElement | null)[] = [null, null];
  private bank: HTMLCanvasElement | null = null;
  private made = '';
  private hitT = [9, 9];
  constructor(
    private readonly imgs: ArenaImages,
    private readonly arena: string,
  ) {}
  private get air() {
    return AIR[this.arena] ?? AIR.gloam;
  }
  goal(team: Team) {
    this.hitT[team === 0 ? 1 : 0] = 0;
  }
  /** the haze between the floors, over everything on the pitch */
  haze(c: CanvasRenderingContext2D, w: number, h: number, a: number) {
    if (a < 0.01) return;
    const g = c.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
    g.addColorStop(0, `${this.air[1]}70`);
    g.addColorStop(1, `${this.air[1]}d8`);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  /** a second, wider bank of clouds below the floor: it slides against the first as the camera rises */
  under(b: Brush, a: number) {
    if (!this.imgs.sky || a < 0.02 || b.plain) return;
    const im = (this.bank ??= soft(this.imgs.sky));
    const c = b.c,
      k = 1.3,
      drift = b.calm ? 0 : b.now * 14;
    c.save();
    // the banks at the edges of the picture meet over the middle of the pitch
    for (const side of [-1, 1]) {
      const x = ((drift + W * (side > 0 ? 2.1 : 0.9)) % (W * 3)) - W;
      c.save();
      c.globalAlpha = a * 0.5;
      c.translate(x, MID + side * 130);
      c.scale(side, -side);
      c.drawImage(im, (-W * k) / 2, (-H * k) / 2, W * k, H * k);
      c.restore();
    }
    c.restore();
  }
  /** `a` is how much of the Sky Arena shows, `hint` how much of its rings while you look up from the pitch */
  draw(b: Brush, cols: [string, string], pads: readonly number[], a: number, hint: number) {
    const key = cols.join();
    if (this.made !== key && this.imgs.ring) {
      this.made = key;
      this.rings = cols.map(q => dyed(this.imgs.ring!, q, 0.42));
    }
    const c = b.c,
      [rail] = this.air;
    this.hitT[0] += b.dt;
    this.hitT[1] += b.dt;
    if (a > 0.02) {
      c.save();
      c.globalAlpha = a;
      this.floor(b, cols, rail);
      this.drawOrbs(b, pads);
      const im = this.imgs.sky,
        k = 1.36,
        drift = b.calm ? 0 : Math.sin(b.now * 0.05 + 1) * 26;
      if (im) c.drawImage(im, W / 2 - (W * k) / 2 + drift, MID - (H * k) / 2, W * k, H * k);
      c.restore();
    }
    const show = Math.max(a, hint);
    if (show > 0.02) for (const t of [0, 1] as const) this.ring(b, t, cols[t], show);
  }
  private floor(b: Brush, cols: [string, string], rail: string) {
    const c = b.c,
      R = FIELD.corner;
    c.beginPath();
    c.roundRect(0, 0, W, H, R);
    const g = c.createRadialGradient(W / 2, MID, 100, W / 2, MID, W * 0.6);
    g.addColorStop(0, 'rgba(210,232,255,0.03)');
    g.addColorStop(1, 'rgba(210,232,255,0.13)');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    // threads of light run from ring to ring, like the strings of the rings themselves
    c.lineWidth = 2;
    for (let i = -4; i <= 4; i++) {
      const off = Math.sign(i) * Math.abs(i) ** 1.35 * 92,
        l = c.createLinearGradient(0, 0, W, 0);
      l.addColorStop(0, `${cols[0]}66`);
      l.addColorStop(0.5, `${rail}38`);
      l.addColorStop(1, `${cols[1]}66`);
      c.strokeStyle = l;
      c.beginPath();
      c.moveTo(0, MID + i * 22);
      c.quadraticCurveTo(W / 2, MID + off * 2, W, MID + i * 22);
      c.stroke();
    }
    for (const t of [0, 1] as const) {
      const x = t ? W : 0;
      c.strokeStyle = `${cols[t]}99`;
      c.lineWidth = 3.5;
      for (const r of [210, 236]) {
        c.beginPath();
        c.arc(x, MID, r, 0, TAU);
        c.stroke();
        c.lineWidth = 1.6;
      }
    }
    c.strokeStyle = 'rgba(240,248,255,0.4)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(W / 2, 0);
    c.lineTo(W / 2, MID - 130);
    c.moveTo(W / 2, MID + 130);
    c.lineTo(W / 2, H);
    c.moveTo(W / 2 + 130, MID);
    c.arc(W / 2, MID, 130, 0, TAU);
    c.stroke();
    c.restore();
    this.railPath(c);
    c.strokeStyle = 'rgba(6,10,26,0.75)';
    c.lineWidth = 13;
    c.stroke();
    glowLine(c, 5, rail);
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.6, b.px);
    c.stroke();
    if (!b.calm && !b.plain) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      c.strokeStyle = '#ffffff';
      c.globalAlpha *= 0.7;
      c.lineWidth = 6;
      c.setLineDash([60, 520]);
      c.lineDashOffset = b.now * 240;
      this.railPath(c);
      c.stroke();
      c.restore();
    }
  }
  private railPath(c: CanvasRenderingContext2D) {
    const R = FIELD.corner;
    c.beginPath();
    c.moveTo(0, RING_TOP);
    c.lineTo(0, R);
    c.arcTo(0, 0, R, 0, R);
    c.lineTo(W - R, 0);
    c.arcTo(W, 0, W, R, R);
    c.lineTo(W, RING_TOP);
    c.moveTo(W, RING_BOT);
    c.lineTo(W, H - R);
    c.arcTo(W, H, W - R, H, R);
    c.lineTo(R, H);
    c.arcTo(0, H, 0, H - R, R);
    c.lineTo(0, RING_BOT);
  }
  private ring(b: Brush, t: Team, col: string, a: number) {
    const c = b.c,
      im = this.rings[t],
      x = t ? W : 0,
      k = (RING_BOT - RING_TOP + 26) / (RING.bot - RING.top),
      h = this.hitT[t],
      jolt = h < 1.2 && !b.calm ? 1 + Math.sin(h * 24) * Math.exp(-h * 4) * 0.14 : 1;
    c.save();
    c.globalAlpha = a;
    light(c, x, MID, 230, col, (0.4 + (h < 1.6 ? (1 - h / 1.6) * 0.6 : 0)) * a, 0.9);
    c.translate(x, MID);
    c.scale(t ? jolt : -jolt, jolt);
    if (im) c.drawImage(im, -RING.mouth * k, (-(RING.top + RING.bot) / 2) * k, RING.w * k, RING.h * k);
    c.beginPath();
    c.moveTo(0, RING_TOP - MID + 8);
    c.lineTo(0, RING_BOT - MID - 8);
    glowLine(c, 5, col);
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.8, b.px);
    c.stroke();
    if (h < 1.1 && !b.plain) {
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = '#ffffff';
      c.globalAlpha = (1 - h / 1.1) * 0.9 * a;
      c.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.ellipse(20 + h * 60, 0, (h * 120 + i * 24) * 0.4, h * 260 + i * 30, 0, 0, TAU);
        c.stroke();
      }
    }
    c.restore();
  }
  private drawOrbs(b: Brush, pads: readonly number[]) {
    const c = b.c,
      base = c.globalAlpha;
    for (const o of SKY_ORBS) {
      const left = pads[o.id] ?? 0,
        on = left <= 0,
        bob = b.calm ? 0 : Math.sin(b.now * 2.2 + o.id) * 5,
        r = 21;
      c.save();
      c.translate(o.x, o.y + (on ? bob : 0));
      c.globalAlpha = base * (on ? 1 : 0.55);
      if (on) light(c, 0, 0, 74, '#6ff0ff', 0.75 * base);
      const g = c.createRadialGradient(-6, -7, 2, 0, 0, r);
      g.addColorStop(0, on ? '#ffffff' : '#7f93a8');
      g.addColorStop(0.45, on ? '#8df4ff' : '#33475c');
      g.addColorStop(1, on ? '#1b7fb4' : '#142030');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      if (on) {
        glowLine(c, 2.5, '#c8fbff');
        c.fillStyle = '#073049';
        c.beginPath();
        const q = 11;
        c.moveTo(q * 0.2, -q);
        c.lineTo(-q * 0.62, q * 0.14);
        c.lineTo(-q * 0.06, q * 0.14);
        c.lineTo(-q * 0.2, q);
        c.lineTo(q * 0.62, -q * 0.18);
        c.lineTo(q * 0.06, -q * 0.18);
        c.closePath();
        c.fill();
      } else {
        c.strokeStyle = '#bff4ff';
        c.lineWidth = 3.5;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, r + 7, -TAU / 4, -TAU / 4 + clamp(1 - left / (TUNE.orbCd * 60), 0, 1) * TAU);
        c.stroke();
      }
      c.restore();
    }
  }
}
