/** The pieces a transformed athlete wears (presentation/forms/regalia.ts places them) for the canvas pitch: they unfold when the form lands, trail behind speed, flare on a strike, fray as it runs out and scatter when it ends. */
import { ASSET_BASE } from '../../app/assetBase';
import { FORMS, formArtUrl, formsOf, type FormId } from '../../presentation/forms/forms';
import { PIECES, type PieceId } from '../../presentation/forms/pieces';
import { REGALIA, layoutRegalia, type Item, type Sway } from '../../presentation/forms/regalia';
import { imgNow, loadImg, type Dir } from './assets';
import { clamp } from './paint';

const at = (p: string) => `${ASSET_BASE}${p.replace(/^\//, '')}`,
  pieceUrl = (id: PieceId) => at(`art/forms/${id}.webp`);
export const markUrl = (id: FormId) => at(formArtUrl(id, 'mark'));
/** loads what a hero's transformations put on the pitch, before the first one is needed */
export function warmWear(hero: string, pieces: boolean) {
  for (const id of formsOf(hero)) {
    void loadImg(markUrl(id));
    if (pieces) for (const p of REGALIA[id]) void loadImg(pieceUrl(p.art));
  }
}
const dark = new Map<string, HTMLCanvasElement>();
/** the piece itself, or a copy darkened in five steps */
function shaded(id: PieceId, shade: number): CanvasImageSource | null {
  const im = imgNow(pieceUrl(id));
  if (!im) {
    void loadImg(pieceUrl(id));
    return null;
  }
  const n = Math.round(shade * 10);
  if (n <= 0) return im;
  const k = `${id}:${n}`;
  let cv = dark.get(k);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const g = cv.getContext('2d')!;
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(0,0,0,${n / 10})`;
    g.fillRect(0, 0, cv.width, cv.height);
    dark.set(k, cv);
  }
  return cv;
}
interface Loose extends Item {
  vx: number;
  vy: number;
  vr: number;
  t: number;
  x0: number;
  y0: number;
}
export interface WearIn {
  dt: number;
  id: FormId | null /** 0..1 of the form's time left */;
  left: number;
  x: number;
  y: number;
  k: number;
  dir: Dir;
  vx: number;
  vy: number;
  dashing: boolean;
  striking: boolean;
  calm: boolean;
  /** without them the form shows in the athlete, the glow and the ring alone */ pieces: boolean;
}

export class Wear {
  private readonly items: Item[] = [];
  private loose: Loose[] = [];
  private readonly w: Sway = { t: 0, side: 0, away: false, lean: 0, fold: 0, open: 0, burn: 0, air: 0 };
  private leanV = 0;
  private openV = 0;
  private id: FormId | null = null;
  private strike = 0;
  private x = 0;
  private y = 0;
  private k = 1;
  private calm = false;
  get open() {
    return this.w.open;
  }
  update(i: WearIn) {
    const w = this.w,
      dt = Math.min(0.05, i.dt);
    this.calm = i.calm;
    if (i.id !== this.id) {
      if (this.id && !i.calm) this.scatter();
      this.id = i.id;
      w.open = 0;
      this.openV = 0;
      w.lean = 0;
      this.leanV = 0;
      this.items.length = 0;
    }
    this.x = i.x;
    this.y = i.y;
    this.k = i.k;
    for (const q of this.loose) {
      q.t += dt;
      q.vy += 90 * dt;
      q.x0 += q.vx * dt;
      q.y0 += q.vy * dt;
      q.rot += q.vr * dt;
    }
    this.loose = this.loose.filter(q => q.t < 0.8);
    if (!i.id) return;
    const sp = Math.min(1.2, Math.hypot(i.vx, i.vy) / 560);
    w.t += dt * (i.calm ? 0.4 : 1);
    w.side = i.dir === 'east' ? 1 : i.dir === 'west' ? -1 : 0;
    w.away = i.dir === 'north';
    this.strike = i.striking ? Math.min(1, this.strike + dt * 9) : Math.max(0, this.strike - dt * 3.5);
    const fold = (i.dashing ? 1 : 0.42 * sp) - 0.38 * this.strike,
      lean = i.calm ? 0 : clamp((-i.vx / 560) * (i.dashing ? 0.42 : 0.17), -0.45, 0.45);
    w.fold += (fold - w.fold) * (1 - Math.exp(-dt * (i.dashing ? 22 : 8)));
    this.leanV += ((lean - w.lean) * 95 - this.leanV * 9) * dt;
    w.lean += this.leanV * dt;
    if (i.calm) w.open = Math.min(1, w.open + dt * 4);
    else {
      this.openV += ((1 - w.open) * 130 - this.openV * 11.5) * dt;
      w.open = Math.max(0, w.open + this.openV * dt);
    }
    w.burn = i.left < 0.22 ? 1 - i.left / 0.22 : 0;
    if (i.pieces) layoutRegalia(i.id, w, this.items);
    else this.items.length = 0;
  }
  draw(c: CanvasRenderingContext2D, front: boolean) {
    if (!front) for (const q of this.loose) this.piece(c, q, q.x0, q.y0, 1 - q.t / 0.8);
    if (!this.id) return;
    const flick =
      this.w.burn > 0 && !this.calm ? 1 - this.w.burn * (0.3 + 0.35 * Math.max(0, Math.sin(this.w.t * 31) * Math.sin(this.w.t * 13.7))) : 1;
    for (const q of this.items) if (q.front === front) this.piece(c, q, this.x + q.x * this.k, this.y + q.y * this.k, q.a * flick);
  }
  private piece(c: CanvasRenderingContext2D, q: Item, x: number, y: number, a: number) {
    const im = shaded(q.art, q.shade),
      p = PIECES[q.art];
    if (!im || a <= 0.02) return;
    c.save();
    c.globalAlpha *= a;
    c.translate(x, y);
    c.rotate(q.rot);
    c.scale(q.sx * this.k, q.sy * this.k);
    c.drawImage(im, q.frame * p.w, 0, p.w, p.h, -p.ox * p.w, -p.oy * p.h, p.w, p.h);
    c.restore();
  }
  private scatter() {
    for (const q of this.items)
      if (this.loose.length < 14) {
        const out = q.sx < 0 ? 1 : -1;
        this.loose.push({
          ...q,
          x0: this.x + q.x * this.k,
          y0: this.y + q.y * this.k,
          vx: out * (30 + Math.random() * 50),
          vy: -56 - Math.random() * 44,
          vr: out * (0.5 + Math.random()),
          t: 0,
        });
      }
  }
}
export const formColour = (id: FormId) => FORMS[id].main;
