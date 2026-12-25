/** One look for every hostile warning: ordinary enemies, bosses, arena hazards and realm hazards all draw through here, so danger always reads the same on any floor.
 *  - a red rim over a dark seam, drawn in normal blend (additive light alone vanishes on bright floors), with the attack's own colour inside
 *  - a front that reaches the rim at the moment of the hit, and a white beat on the rim for the last stretch: that beat is the time to dash
 *  - a thin copy of the rim above fighters and their effects, so an ultimate cannot hide it
 *  Shapes are exactly the hit shapes passed in. */
import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
export const DANGER = 0xff2d48;
const SEAM = 0x16030a,
  HOT = 0xffe3dc,
  BEAT = 0.2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** `left`: seconds until the hit (drives the dodge beat). `harmless`: a marker that deals no damage keeps its own colour and gets no red rim. */
export interface TeleLook {
  c: number;
  prog: number;
  fired: boolean;
  flash: number;
  clock: number;
  left?: number;
  reduced?: boolean;
  alpha?: number;
  harmless?: boolean /** a lane that ends in a point (a lunge or a shot) instead of a square edge */;
  tip?: boolean /** a shot's narrow lane: a lighter rim, so a volley does not become a wall of boxes */;
  thin?: boolean;
}

export const hotOf = (c: number, k = 0.3) => {
  const m = (v: number) => Math.round(v + (255 - v) * k);
  return (m((c >> 16) & 255) << 16) | (m((c >> 8) & 255) << 8) | m(c & 255);
};
/** 0 until the last moments, then up to 1 at the hit */
export const dodgeBeat = (left: number | undefined) => (left === undefined ? 0 : clamp01(1 - left / BEAT));

export interface TeleLayers {
  base: G;
  glow: G;
  top: G;
}
const LAYERS = new WeakMap<Phaser.Scene, TeleLayers & { frame: number }>();
/** The scene's shared warning layers. Every renderer asks for them each frame; the first one to ask clears them. */
export function teleLayers(scene: Phaser.Scene): TeleLayers {
  let l = LAYERS.get(scene);
  if (!l || !l.base.scene) {
    l = {
      base: scene.add.graphics().setDepth(5.55),
      glow: scene.add.graphics().setDepth(5.56).setBlendMode(Phaser.BlendModes.ADD),
      top: scene.add.graphics().setDepth(12.2),
      frame: -1,
    };
    LAYERS.set(scene, l);
  }
  const f = scene.game.loop.frame;
  if (l.frame !== f) {
    l.frame = f;
    l.base.clear();
    l.glow.clear();
    l.top.clear();
  }
  return l;
}

/** Strokes the rim of any shape; `outline` draws its path on the given layer, grown outward by `by` pixels. */
function rim(T: TeleLayers, L: TeleLook, outline: (g: G, by: number) => void) {
  const A = L.alpha ?? 1,
    p = clamp01(L.prog),
    b = L.harmless ? 0 : dodgeBeat(L.left),
    c = L.harmless ? L.c : DANGER,
    w = L.harmless || L.thin ? 2 : 3.5,
    t = L.thin ? 0.55 : 1;
  if (!L.harmless) {
    T.base.lineStyle(L.thin ? 5 : 9, SEAM, 0.55 * A);
    outline(T.base, 1);
  }
  T.base.lineStyle(w, c, (0.75 + 0.25 * p) * A);
  outline(T.base, 0);
  T.glow.lineStyle(9, c, 0.2 * t * A);
  outline(T.glow, 0);
  T.glow.lineStyle(1.3, hotOf(c, 0.55), (0.4 + 0.4 * p) * A);
  outline(T.glow, 0);
  if (b > 0) {
    T.base.lineStyle(w + 2.5 * b * t, 0xffffff, b * A);
    outline(T.base, 0);
  }
  if (!L.harmless) {
    T.top.lineStyle(b > 0 ? 3 : 2, b > 0 ? HOT : DANGER, (0.22 + 0.16 * p + 0.5 * b) * t * A);
    outline(T.top, 0);
  }
}
const bodyAlpha = (p: number) => 0.1 + 0.06 * p,
  frontAlpha = (p: number) => 0.1 + 0.16 * p;
/** the front line that travels to the rim */
function front(T: TeleLayers, L: TeleLook, p: number, draw: (g: G) => void) {
  const A = L.alpha ?? 1,
    c = L.harmless ? L.c : DANGER;
  T.glow.lineStyle(10, c, 0.2 * A);
  draw(T.glow);
  T.base.lineStyle(2, hotOf(c, 0.5), (0.5 + 0.4 * p) * A);
  draw(T.base);
}

/** A straight lane from (x, y) along `ang`, `len` long and `w` wide. `dir` adds chevrons flowing toward the tip and a front sweeping from the origin; otherwise the fill closes in from both ends. */
export function teleLane(T: TeleLayers, x: number, y: number, ang: number, len: number, w: number, L: TeleLook, dir = true) {
  const cs = Math.cos(ang),
    sn = Math.sin(ang),
    h2 = w / 2,
    A = L.alpha ?? 1,
    p = clamp01(L.prog),
    { base, glow } = T,
    H = hotOf(L.c, 0.45);
  const P = (u: number, v: number) => V(x + cs * u - sn * v, y + sn * u + cs * v),
    quad = (u0: number, u1: number, v0: number, v1: number) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const seg = (g: G, u0: number, v0: number, u1: number, v1: number) => {
    const a = P(u0, v0),
      b = P(u1, v1);
    g.lineBetween(a.x, a.y, b.x, b.y);
  };
  const tip = L.tip ? Math.min(w * 0.7, len * 0.4) : 0,
    shape = (by: number) =>
      tip
        ? [P(-by, -h2 - by), P(len - tip, -h2 - by), P(len + by * 1.5, 0), P(len - tip, h2 + by), P(-by, h2 + by)]
        : quad(-by, len + by, -h2 - by, h2 + by),
    all = shape(0);
  const half = (u: number) => (tip && u > len - tip ? (h2 * (len - u)) / tip : h2); // the front narrows with the point
  if (L.fired) {
    base.fillStyle(L.c, 0.3 * L.flash * A).fillPoints(all, true);
    glow.fillStyle(H, 0.3 * L.flash * A).fillPoints(all, true);
    base.lineStyle(3, hotOf(DANGER, 0.35), L.flash * A).strokePoints(all, true);
    return;
  }
  base.fillStyle(L.c, bodyAlpha(p) * A).fillPoints(all, true);
  if (dir) {
    const f = len * (0.04 + 0.96 * p);
    base
      .fillStyle(L.c, frontAlpha(p) * A)
      .fillPoints(
        tip && f > len - tip
          ? [P(0, -h2), P(len - tip, -h2), P(f, -half(f)), P(f, half(f)), P(len - tip, h2), P(0, h2)]
          : quad(0, f, -h2, h2),
        true,
      );
    const S = Math.max(34, Math.min(70, w * 0.8)),
      cw = Math.min(h2 * 0.6, 16),
      off = L.reduced ? S / 2 : (L.clock * 80) % S;
    for (let u = off; u < len - 6 - tip * 0.5; u += S) {
      const k = (u < f ? 1 : 0.45) * (0.6 + 0.4 * p) * A;
      base.lineStyle(Math.min(3, 1 + cw * 0.16), H, 0.75 * k);
      seg(base, u - cw * 0.7, -cw, u, 0);
      seg(base, u, 0, u - cw * 0.7, cw);
    }
    front(T, L, p, g => seg(g, f, -half(f), f, half(f)));
  } else {
    const f = (len / 2) * (0.04 + 0.96 * p);
    base
      .fillStyle(L.c, frontAlpha(p) * A)
      .fillPoints(quad(0, f, -h2, h2), true)
      .fillPoints(quad(len - f, len, -h2, h2), true);
    for (const u of [f, len - f]) front(T, L, p, g => seg(g, u, -h2, u, h2));
  }
  rim(T, L, (g, by) => g.strokePoints(by ? shape(by) : all, true));
}

/** A sector from (x, y): radius `r`, centred on `ang`, `arc` wide. The front grows outward to the rim at the moment of the hit. */
export function teleCone(T: TeleLayers, x: number, y: number, ang: number, arc: number, r: number, L: TeleLook) {
  const a1 = ang - arc / 2,
    a2 = ang + arc / 2,
    A = L.alpha ?? 1,
    p = clamp01(L.prog),
    { base, glow } = T,
    H = hotOf(L.c, 0.45);
  const sector = (g: G, rr: number) => {
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, rr, a1, a2);
    g.closePath();
  };
  const arcLine = (g: G, rr: number, pad = 0) => {
    g.beginPath();
    g.arc(x, y, rr, a1 + pad, a2 - pad);
    g.strokePath();
  };
  if (L.fired) {
    base.fillStyle(L.c, 0.3 * L.flash * A);
    sector(base, r);
    base.fillPath();
    glow.fillStyle(H, 0.28 * L.flash * A);
    sector(glow, r);
    glow.fillPath();
    base.lineStyle(3, hotOf(DANGER, 0.35), L.flash * A);
    sector(base, r);
    base.strokePath();
    return;
  }
  const f = r * (0.06 + 0.94 * p);
  base.fillStyle(L.c, bodyAlpha(p) * A);
  sector(base, r);
  base.fillPath();
  base.fillStyle(L.c, frontAlpha(p) * A);
  sector(base, f);
  base.fillPath();
  if (!L.reduced) {
    const S = 42,
      off = (L.clock * 70) % S;
    for (let d = off + 20; d < r - 8; d += S) {
      base.lineStyle(2, H, (d < f ? 0.5 : 0.2) * A);
      arcLine(base, d, Math.min(arc * 0.2, 10 / d));
    }
  }
  front(T, L, p, g => arcLine(g, f));
  rim(T, L, (g, by) => {
    sector(g, r + by);
    g.strokePath();
  });
}

/** A disc of radius `r` (ground squash `sy`). The inner front expands to the rim at the hit; ticks on the rim point inward. */
export function teleCircle(T: TeleLayers, x: number, y: number, r: number, L: TeleLook, sy = 1) {
  const A = L.alpha ?? 1,
    p = clamp01(L.prog),
    D = 2 * r,
    { base, glow } = T,
    H = hotOf(L.c, 0.45),
    big = Math.max(28, Math.min(72, r * 0.7));
  if (L.fired) {
    base.fillStyle(L.c, 0.3 * L.flash * A).fillEllipse(x, y, D, D * sy, big);
    glow.fillStyle(H, 0.28 * L.flash * A).fillEllipse(x, y, D, D * sy, big);
    base.lineStyle(3, hotOf(L.harmless ? L.c : DANGER, 0.35), L.flash * A).strokeEllipse(x, y, D, D * sy, big);
    return;
  }
  const f = 0.06 + 0.94 * p;
  base.fillStyle(L.c, bodyAlpha(p) * A).fillEllipse(x, y, D, D * sy, big);
  base.fillStyle(L.c, frontAlpha(p) * A).fillEllipse(x, y, D * f, D * f * sy, big);
  const n = r < 40 ? 4 : 8,
    rot = L.reduced ? 0 : L.clock * 0.5,
    tick = Math.min(14, r * 0.16);
  for (let i = 0; i < n; i++) {
    // wedges on the inside of the rim, pointing at the centre
    const a = rot + (i / n) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      h = tick * 0.55,
      q = r - 3;
    base
      .fillStyle(H, (0.35 + 0.4 * p) * A)
      .fillTriangle(
        x + c * q - s * h,
        y + (s * q + c * h) * sy,
        x + c * q + s * h,
        y + (s * q - c * h) * sy,
        x + c * (q - tick),
        y + s * (q - tick) * sy,
      );
  }
  front(T, L, p, g => g.strokeEllipse(x, y, D * f, D * f * sy, big));
  rim(T, L, (g, by) => g.strokeEllipse(x, y, D + by * 2, (D + by * 2) * sy, big));
}

/** A volley that leaves in all directions except the marked openings: red arcs where shots fly, mint wedges where it is safe to stand. */
export function teleBurst(T: TeleLayers, x: number, y: number, r: number, gaps: readonly number[], half: number, L: TeleLook) {
  const p = clamp01(L.prog),
    b = dodgeBeat(L.left),
    { base, glow, top } = T,
    N = 72,
    SAFE = 0x7dffc4;
  const safe = (a: number) => gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < half);
  const arcs = (g: G, rr: number) => {
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2,
        a1 = ((i + 1) / N) * Math.PI * 2;
      if (!safe((a0 + a1) / 2)) g.lineBetween(x + Math.cos(a0) * rr, y + Math.sin(a0) * rr, x + Math.cos(a1) * rr, y + Math.sin(a1) * rr);
    }
  };
  base.fillStyle(L.c, 0.08 + 0.08 * p).fillCircle(x, y, r * (0.06 + 0.94 * p));
  base.lineStyle(9, SEAM, 0.5);
  arcs(base, r);
  base.lineStyle(4, DANGER, 0.75 + 0.25 * p);
  arcs(base, r);
  glow.lineStyle(10, DANGER, 0.2);
  arcs(glow, r);
  if (b > 0) {
    base.lineStyle(4 + 2 * b, 0xffffff, b);
    arcs(base, r);
  }
  top.lineStyle(b > 0 ? 3 : 2, b > 0 ? HOT : DANGER, 0.22 + 0.16 * p + 0.5 * b);
  arcs(top, r);
  for (const g of gaps) {
    for (const [layer, a] of [
      [base, 0.16 + 0.12 * p],
      [glow, 0.1],
    ] as const) {
      layer.fillStyle(SAFE, a);
      layer.beginPath();
      layer.moveTo(x, y);
      layer.arc(x, y, r * 1.55, g - half, g + half);
      layer.closePath();
      layer.fillPath();
    }
    base.lineStyle(2, SAFE, 0.5 + 0.4 * p);
    for (const e of [g - half, g + half])
      base.lineBetween(x + Math.cos(e) * r * 0.3, y + Math.sin(e) * r * 0.3, x + Math.cos(e) * r * 1.55, y + Math.sin(e) * r * 1.55);
  }
}

/** A marker at the edge of the view for an attack being prepared outside it. */
export function teleEdge(
  T: TeleLayers,
  view: { x: number; y: number; right: number; bottom: number; centerX: number; centerY: number },
  x: number,
  y: number,
  prog: number,
  left: number,
) {
  const M = 22,
    ang = Math.atan2(y - view.centerY, x - view.centerX),
    px = Math.max(view.x + M, Math.min(view.right - M, x)),
    py = Math.max(view.y + M, Math.min(view.bottom - M, y)),
    b = dodgeBeat(left),
    p = clamp01(prog),
    s = 9 + 4 * p;
  const tri = (k: number) => [
    V(px + Math.cos(ang) * s * k, py + Math.sin(ang) * s * k),
    V(px + Math.cos(ang + 2.4) * s * k, py + Math.sin(ang + 2.4) * s * k),
    V(px - Math.cos(ang) * s * 0.25 * k, py - Math.sin(ang) * s * 0.25 * k),
    V(px + Math.cos(ang - 2.4) * s * k, py + Math.sin(ang - 2.4) * s * k),
  ];
  T.top
    .fillStyle(SEAM, 0.7)
    .fillPoints(tri(1.5), true)
    .fillStyle(b > 0 ? 0xffffff : DANGER, 0.6 + 0.4 * p)
    .fillPoints(tri(1), true);
}
