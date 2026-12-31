import { UI_FONT } from '../../../ui/fonts';
import { ASSET_BASE } from '../../../app/assetBase';
import { GUEST, GUESTS, GUEST_TEXT, type GuestKind, type GuestS } from '../../core/guests';
import type { Ev } from '../../core/types';
import { imgNow, loadImg } from '../assets';
import { TAU, clamp, glowLine, light, type Brush } from '../paint';
import type { RView } from '../snapshot';
import type { ArenaView } from '../view';
import { GUEST_COL } from './colours';

type GuestEv = Extract<Ev, { t: 'guest' }>;
/** size of the drawn frame, its ground line, and the height over the ground of those that hover */
const CUT: Record<GuestKind | 'shardling', { w: number; h: number; ground: number; k: number; hover?: number }> = {
  cinder_mortar: { w: 186, h: 174, ground: 171, k: 0.98 },
  chain_warden: { w: 238, h: 185, ground: 180, k: 1 },
  shard_brood: { w: 212, h: 175, ground: 168, k: 0.98 },
  rift_burrower: { w: 224, h: 192, ground: 184, k: 0.95 },
  pulse_mender: { w: 180, h: 163, ground: 151, k: 0.9, hover: 16 },
  null_herald: { w: 266, h: 222, ground: 212, k: 1 },
  shardling: { w: 126, h: 103, ground: 99, k: 0.62 },
};
const url = (n: string) => `${ASSET_BASE}art/b22/${n}.png`;
const art = (n: string) => {
  const u = url(n),
    im = imgNow(u);
  if (!im) void loadImg(u);
  return im;
};
const part = (g: GuestS) => clamp(1 - g.t / Math.max(1, g.of), 0, 1);

/** The Rift host on the pitch: what each one is about to do on the ground, its body, and what follows. */
export class ArenaGuests {
  constructor(private readonly view: ArenaView) {}

  private warm = false;
  private readonly trail: { x: number; y: number; t: number }[] = [];

  /** every picture is asked for before the first guest comes */
  private load() {
    if (this.warm) return;
    this.warm = true;
    for (const k of [...GUESTS, 'shardling'])
      for (let i = 0; i < 8; i++) {
        void loadImg(url(`${k}_f${i}`));
        if (i < 6) void loadImg(url(`${k}_d${i}`));
      }
    for (const n of ['shell', 'hook', 'link', 'mound', 'crater']) void loadImg(url(`rift_${n}`));
  }
  // ------------------------------------------------------------------ ground
  drawGround(b: Brush, rv: RView) {
    if (rv.rule !== 'guests') return;
    this.load();
    const { c, now, calm } = b,
      g = rv.guest;
    for (const t of this.trail) t.t -= b.dt;
    while (this.trail.length && this.trail[0].t <= 0) this.trail.shift();
    const mound = art('rift_mound');
    for (const t of this.trail)
      if (mound) {
        c.save();
        c.globalAlpha = Math.min(1, t.t * 2) * 0.85;
        c.drawImage(mound, t.x - 34, t.y - 22, 68, (68 * mound.height) / mound.width);
        c.restore();
      }
    for (const q of rv.cubs ?? []) this.shade(b, q.x, q.y, 24);
    if (!g) return;
    const col = GUEST_COL[g.kind],
      u = part(g);
    if (g.st === 'come' || g.st === 'go')
      this.gate(b, g.x, g.y, g.st === 'come' ? Math.sin(Math.min(1, u * 1.25) * Math.PI) : Math.sin(u * Math.PI));
    if (g.under) {
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(g.x - last.x, g.y - last.y) > 26) this.trail.push({ x: g.x, y: g.y, t: 1.1 });
    } else if (g.st !== 'fall') this.shade(b, g.x, g.y, 56);
    if (g.st !== 'warn') return;
    c.save();
    if (g.kind === 'chain_warden') {
      const a = Math.atan2(g.ty - g.y, g.tx - g.x);
      c.translate(g.x, g.y);
      c.rotate(a);
      c.fillStyle = `${col}2e`;
      c.fillRect(50, -GUEST.hookWide, GUEST.hook - 50, GUEST.hookWide * 2);
      c.fillStyle = `${col}55`;
      c.fillRect(50, -GUEST.hookWide, (GUEST.hook - 50) * u, GUEST.hookWide * 2);
      c.strokeStyle = col;
      c.lineWidth = Math.max(3, b.px * 2.2);
      c.setLineDash([24, 16]);
      c.lineDashOffset = calm ? 0 : -now * 90;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(50, s * GUEST.hookWide);
        c.lineTo(GUEST.hook, s * GUEST.hookWide);
      }
      c.stroke();
    } else {
      const [x, y, r] =
        g.kind === 'cinder_mortar'
          ? [g.tx, g.ty, GUEST.blast]
          : [
              g.x,
              g.y,
              g.kind === 'rift_burrower'
                ? GUEST.burst
                : g.kind === 'pulse_mender'
                  ? GUEST.ring
                  : g.kind === 'null_herald'
                    ? GUEST.hush
                    : 90,
            ];
      this.circle(b, x, y, r, col, u, g.kind === 'pulse_mender');
    }
    c.restore();
  }
  /** the outer line is where it strikes, the filling shows when */
  private circle({ c, now, px, calm }: Brush, x: number, y: number, r: number, col: string, u: number, kind: boolean) {
    light(c, x, y, r * 1.2, col, 0.4);
    c.save();
    c.translate(x, y);
    c.fillStyle = `${col}22`;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fill();
    c.fillStyle = `${col}${kind ? '3c' : '50'}`;
    c.beginPath();
    c.arc(0, 0, r * u, 0, TAU);
    c.fill();
    if (!kind) c.setLineDash([26, 14]);
    c.rotate(calm ? 0 : now * (kind ? 0.2 : 0.8));
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    glowLine(c, Math.max(4, px * 2.6), col);
    c.setLineDash([]);
    if (kind) {
      // a plus in the middle: this one is a gift
      c.rotate(calm ? 0 : -now * 0.2);
      c.beginPath();
      c.moveTo(-26, 0);
      c.lineTo(26, 0);
      c.moveTo(0, -26);
      c.lineTo(0, 26);
      c.lineCap = 'round';
      glowLine(c, 9, '#ffffff', 0.75);
    }
    c.restore();
  }
  private shade({ c }: Brush, x: number, y: number, r: number) {
    c.save();
    c.globalAlpha = 0.42;
    c.fillStyle = '#000';
    c.beginPath();
    c.ellipse(x, y + 4, r, r * 0.42, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  /** the tear in the ground they come out of and go back into */
  private gate({ c, now, calm }: Brush, x: number, y: number, k: number) {
    if (k <= 0) return;
    light(c, x, y, 170 * k, '#8a6bff', 0.85, 0.5);
    c.save();
    c.translate(x, y);
    c.scale(1, 0.42);
    c.fillStyle = '#0b0618';
    c.beginPath();
    c.arc(0, 0, 92 * k, 0, TAU);
    c.fill();
    for (let i = 0; i < 3; i++) {
      c.rotate((calm ? 0.4 : now * (1.6 + i * 0.5)) + i);
      c.beginPath();
      c.arc(0, 0, (64 + i * 18) * k, 0, 4.2);
      glowLine(c, 5 - i, i % 2 ? '#ffffff' : '#a98bff');
    }
    c.restore();
  }
  // ------------------------------------------------------------------ bodies, sorted with the athletes by the caller
  bodies(b: Brush, rv: RView): { y: number; draw: () => void }[] {
    if (rv.rule !== 'guests') return [];
    const list = (rv.cubs ?? []).map((q, i) => ({
      y: q.y,
      draw: () =>
        this.sprite(
          b,
          'shardling',
          `f${b.calm ? 0 : Math.floor(b.now * 13 + i) % 4}`,
          q.x,
          q.y,
          q.vx < 0 ? -1 : 1,
          1,
          1,
          Math.min(1, q.t / 20),
        ),
    }));
    const g = rv.guest;
    if (g && !g.under) list.push({ y: g.y, draw: () => this.body(b, g) });
    return list;
  }
  private body(b: Brush, g: GuestS) {
    const { now, calm } = b,
      cut = CUT[g.kind],
      u = part(g),
      loop = calm ? 0 : Math.floor(now * 8) % 4;
    let f = `f${g.moving || cut.hover ? loop : 0}`,
      sx = 1,
      sy = 1,
      alpha = 1,
      lift = cut.hover && !calm ? 5 * Math.sin(now * 2.6) : 0;
    if (g.st === 'come') {
      const k = clamp((u - 0.25) / 0.6, 0, 1);
      f = 'f5';
      alpha = clamp(k * 2, 0, 1);
      sy = 0.3 + 0.7 * k;
      lift += Math.sin(k * Math.PI) * 60;
    } else if (g.st === 'go') {
      sx = 1 - u * 0.6;
      sy = 1 - u * 0.9;
      alpha = 1 - u;
    } else if (g.st === 'fall') f = `d${Math.min(5, Math.floor(u * 6))}`;
    else if (g.imm > 18) f = 'f6';
    else if (g.st === 'warn') {
      f = 'f4';
      sy = 1 - 0.08 * u;
      sx = 1 + 0.06 * u;
    } else if (g.st === 'act') {
      f = 'f5';
      sy = 1.08 - 0.08 * u;
    } else if (g.st === 'rest') f = u < 0.6 ? 'f7' : f;
    const jolt = g.imm > 18 && !calm ? Math.sin(now * 70) * 4 : 0;
    this.sprite(b, g.kind, f, g.x + jolt, g.y - lift - (cut.hover ?? 0), g.face, sx, sy, alpha);
    if (g.st === 'fall' || g.st === 'come' || g.st === 'go') return;
    this.plate(b, g);
  }
  private sprite(
    { c }: Brush,
    kind: GuestKind | 'shardling',
    f: string,
    x: number,
    y: number,
    face: number,
    sx: number,
    sy: number,
    alpha: number,
  ) {
    const im = art(`${kind}_${f}`),
      cut = CUT[kind];
    if (!im) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.scale(face * cut.k * sx, cut.k * sy);
    c.drawImage(im, -im.width / 2, -cut.ground, im.width, im.height);
    c.restore();
  }
  /** its name and the hits it still takes */
  private plate({ c, px }: Brush, g: GuestS) {
    const size = Math.max(16, 12 * px),
      cut = CUT[g.kind],
      name = GUEST_TEXT[g.kind].name,
      col = GUEST_COL[g.kind];
    c.save();
    c.font = `800 ${size}px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(name).width + size * 1.4 + size * 1.5,
      h = size * 1.6,
      y = g.y - cut.ground * cut.k - (cut.hover ?? 0) - h - 14;
    c.fillStyle = 'rgba(6,8,20,0.88)';
    c.strokeStyle = col;
    c.lineWidth = Math.max(2, 1.6 * px);
    c.beginPath();
    c.roundRect(g.x - w / 2, y, w, h, h * 0.3);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffffff';
    c.fillText(name, g.x - size * 0.75, y + h * 0.54);
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      const X = g.x + w / 2 - size * (0.75 + (1 - i) * 0.85),
        Y = y + h / 2,
        r = size * 0.32;
      c.moveTo(X, Y - r);
      c.lineTo(X + r, Y);
      c.lineTo(X, Y + r);
      c.lineTo(X - r, Y);
      c.closePath();
      c.fillStyle = i < g.hp ? col : 'rgba(255,255,255,0.18)';
      c.fill();
    }
    c.restore();
  }
  /** what flies: the shell on its way down and the hook on its chain */
  drawAir(b: Brush, rv: RView) {
    const g = rv.guest;
    if (rv.rule !== 'guests' || !g) return;
    const { c } = b,
      u = part(g);
    if (g.kind === 'cinder_mortar' && g.st === 'warn') {
      const im = art('rift_shell'),
        x = g.x + (g.tx - g.x) * u,
        y = g.y - 130 + (g.ty - g.y + 130) * u - Math.sin(u * Math.PI) * 420;
      light(c, x, y, 70, '#ffa04a', 0.8);
      if (im) {
        c.save();
        c.translate(x, y);
        c.rotate(b.calm ? 0 : u * 9);
        c.drawImage(im, -26, -26, 52, 52);
        c.restore();
      }
    }
    if (g.kind === 'chain_warden' && g.st === 'act') {
      const link = art('rift_link'),
        hook = art('rift_hook'),
        out = Math.sin(clamp(u * 1.15, 0, 1) * Math.PI),
        a = Math.atan2(g.ty - g.y, g.tx - g.x),
        L = GUEST.hook * Math.max(0.05, out);
      c.save();
      c.translate(g.x, g.y - 60 * (1 - out));
      c.rotate(a);
      if (link) for (let d = 40; d < L - 18; d += 24) c.drawImage(link, d, -9, 26, 18);
      if (hook) c.drawImage(hook, L - 30, -30, 66, 60);
      c.restore();
    }
  }
  // ------------------------------------------------------------------ events
  event(e: GuestEv, rv: RView) {
    const fx = this.view.fx,
      kind = GUESTS[e.kind],
      col = GUEST_COL[kind],
      me = this.view.opts.localSeats.includes(e.p),
      { x, y } = e;
    fx.alt = 0;
    switch (e.what) {
      case 'come':
        fx.ring(x, y, '#a98bff', 170, 0.6, 0.5);
        fx.word(x, y - 230, GUEST_TEXT[kind].name.toUpperCase(), col, 36);
        this.view.stage.rouse(0.45, col);
        break;
      case 'act':
        this.acted(kind, x, y, rv.guest);
        break;
      case 'gift':
        fx.bloom(x, y - 40, '#ffffff', 110);
        fx.sparks(x, y - 40, col, 12, 240);
        if (me) fx.word(x, y - 190, '+35 BOOST', col, 30);
        break;
      case 'hurt':
        fx.ring(x, y - 40, col, 90, 0.3);
        fx.sparks(x, y - 60, col, 14, 380);
        if (kind === 'null_herald' && me) fx.word(x, y - 190, 'SILENCED', col, 30);
        break;
      case 'fall':
        fx.ring(x, y - 40, '#ffffff', 230, 0.45);
        fx.ring(x, y - 40, col, 160, 0.6);
        fx.bloom(x, y - 60, col, 230);
        fx.sparks(x, y - 60, col, 34, 620);
        fx.add({ x, y: y + 4, life: 1.2, size: 110, col, kind: 'crack', rot: x % TAU });
        fx.word(x, y - 210, 'SENT HOME', col, 40);
        this.view.shake(me ? 9 : 5, 0.28);
        this.view.stage.rouse(0.8, col);
        if (me) this.view.punch(0.03);
        break;
      case 'pop':
        fx.sparks(x, y - 16, GUEST_COL.shard_brood, 14, 320);
        fx.ring(x, y - 10, GUEST_COL.shard_brood, 60, 0.28);
        if (me) fx.word(x, y - 90, '+12', GUEST_COL.shard_brood, 26);
        break;
      case 'cub':
        fx.sparks(x, y - 20, '#ffd1e4', 10, 260);
        if (me) {
          fx.word(x, y - 180, '-14 BOOST', GUEST_COL.shard_brood, 28);
          this.view.shake(3, 0.14);
        }
        break;
      case 'go':
        fx.ring(x, y, '#a98bff', 130, 0.5, 0.5);
        break;
    }
  }
  private acted(kind: GuestKind, tx: number, ty: number, g: GuestS | undefined) {
    const fx = this.view.fx,
      col = GUEST_COL[kind],
      x = kind === 'cinder_mortar' ? tx : (g?.x ?? tx),
      y = kind === 'cinder_mortar' ? ty : (g?.y ?? ty);
    if (kind === 'cinder_mortar' || kind === 'rift_burrower') {
      const r = kind === 'cinder_mortar' ? GUEST.blast : GUEST.burst;
      fx.bloom(x, y - 10, '#ffffff', r * 1.3);
      fx.bloom(x, y - 10, col, r * 1.9);
      fx.ring(x, y, '#ffffff', r, 0.32, 0.8);
      fx.ring(x, y, col, r * 1.35, 0.5, 0.8);
      fx.sparks(x, y - 10, col, 30, 640);
      fx.add({ x, y: y + 4, life: 1.6, size: r * 0.95, col, kind: 'crack', rot: x % TAU });
      for (const a of [0, 1.2, 2.4, 3.6, 4.8]) fx.dust(x, y, a, 4);
      this.view.shake(7, 0.26);
    } else if (kind === 'null_herald') {
      for (const [i, r] of [GUEST.hush, GUEST.hush * 0.72, GUEST.hush * 0.45].entries())
        fx.ring(x, y - 20, i % 2 ? '#ffffff' : col, r, 0.5 + i * 0.12);
      this.view.shake(4, 0.2);
    } else if (kind === 'pulse_mender') {
      fx.ring(x, y, '#ffffff', GUEST.ring, 0.4);
      fx.ring(x, y, col, GUEST.ring * 0.8, 0.6);
      fx.bloom(x, y - 40, col, 200);
    } else if (kind === 'chain_warden') {
      this.view.shake(3, 0.16);
      fx.sparks(tx, ty, col, 12, 320);
    } else {
      fx.ring(x, y, col, 110, 0.4, 0.6);
      fx.sparks(x, y - 20, col, 16, 320);
    }
  }
}
