import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

/** Shared look for attack telegraphs. `base` is a normal-blend layer for the faint body, `glow` an additive layer for edges, sweep front and chevrons. Shapes are exactly the hit shapes passed in. */
export interface TeleLook { c: number; prog: number; fired: boolean; flash: number; clock: number; reduced?: boolean; alpha?: number }

export const hotOf = (c: number, k = 0.3) => { const m = (v: number) => Math.round(v + (255 - v) * k); return (m((c >> 16) & 255) << 16) | (m((c >> 8) & 255) << 8) | m(c & 255); };

const bands = (prog: number) => [0.3, 0.17, 0.08].map(a => a * (0.55 + 0.45 * prog));

/** A straight lane from (x, y) along `ang`, `len` long and `w` wide. `dir` adds chevrons flowing toward the tip and a front sweeping from the origin; otherwise the fill closes in from both ends. */
export function teleLane(base: G, glow: G, x: number, y: number, ang: number, len: number, w: number, L: TeleLook, dir = true) {
  const cs = Math.cos(ang), sn = Math.sin(ang), h2 = w / 2, H = hotOf(L.c), A = L.alpha ?? 1, p = Math.max(0, Math.min(1, L.prog));
  const P = (u: number, v: number) => V(x + cs * u - sn * v, y + sn * u + cs * v), quad = (u0: number, u1: number, v0: number, v1: number) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const seg = (u0: number, v0: number, u1: number, v1: number) => { const a = P(u0, v0), b = P(u1, v1); glow.lineBetween(a.x, a.y, b.x, b.y); };
  const all = quad(0, len, -h2, h2);
  if (L.fired) {
    base.fillStyle(L.c, 0.28 * L.flash * A).fillPoints(all, true);
    glow.fillStyle(H, 0.32 * L.flash * A).fillPoints(all, true);
    glow.lineStyle(2, H, L.flash * A).strokePoints(all, true);
    return;
  }
  base.fillStyle(L.c, (0.06 + 0.04 * p) * A).fillPoints(all, true);
  const bw = Math.min(20, w * 0.26);
  bands(p).forEach((a, k) => { const i0 = (bw * k) / 3, i1 = (bw * (k + 1)) / 3; glow.fillStyle(L.c, a * A).fillPoints(quad(0, len, -h2 + i0, -h2 + i1), true).fillPoints(quad(0, len, h2 - i1, h2 - i0), true); });
  if (dir) {
    const f = len * (0.04 + 0.96 * p);
    base.fillStyle(L.c, (0.06 + 0.14 * p) * A).fillPoints(quad(0, f, -h2, h2), true);
    glow.lineStyle(10, L.c, 0.22 * A); seg(f, -h2, f, h2);
    glow.lineStyle(2, H, (0.6 + 0.35 * p) * A); seg(f, -h2, f, h2);
    const S = Math.max(34, Math.min(70, w * 0.8)), cw = Math.min(h2 * 0.55, 16), off = L.reduced ? S / 2 : (L.clock * 80) % S;
    for (let u = off; u < len - 6; u += S) { const k = (u < f ? 1 : 0.4) * (0.6 + 0.4 * p) * A; glow.lineStyle(7, L.c, 0.2 * k); seg(u - cw * 0.7, -cw, u, 0); seg(u, 0, u - cw * 0.7, cw); glow.lineStyle(2.5, H, 0.6 * k); seg(u - cw * 0.7, -cw, u, 0); seg(u, 0, u - cw * 0.7, cw); }
  } else {
    const f = (len / 2) * (0.04 + 0.96 * p);
    base.fillStyle(L.c, (0.06 + 0.14 * p) * A).fillPoints(quad(0, f, -h2, h2), true).fillPoints(quad(len - f, len, -h2, h2), true);
    for (const u of [f, len - f]) { glow.lineStyle(8, L.c, 0.2 * A); seg(u, -h2, u, h2); glow.lineStyle(2, H, (0.55 + 0.35 * p) * A); seg(u, -h2, u, h2); }
  }
  glow.lineStyle(8, L.c, 0.22 * A).strokePoints(all, true);
  glow.lineStyle(1.5, H, (0.7 + 0.25 * p) * A).strokePoints(all, true);
  glow.lineStyle(3, H, (0.5 + 0.4 * p) * A); seg(len, -h2, len, h2);
}

/** A sector from (x, y): radius `r`, centred on `ang`, `arc` wide. The front grows outward to the rim at the moment of the hit. */
export function teleCone(base: G, glow: G, x: number, y: number, ang: number, arc: number, r: number, L: TeleLook) {
  const a1 = ang - arc / 2, a2 = ang + arc / 2, H = hotOf(L.c), A = L.alpha ?? 1, p = Math.max(0, Math.min(1, L.prog));
  const sector = (g: G, rr: number) => { g.beginPath(); g.moveTo(x, y); g.arc(x, y, rr, a1, a2); g.closePath(); };
  const arcLine = (rr: number, pad = 0) => { glow.beginPath(); glow.arc(x, y, rr, a1 + pad, a2 - pad); glow.strokePath(); };
  if (L.fired) {
    base.fillStyle(L.c, 0.28 * L.flash * A); sector(base, r); base.fillPath();
    glow.fillStyle(H, 0.3 * L.flash * A); sector(glow, r); glow.fillPath();
    glow.lineStyle(2, H, L.flash * A); sector(glow, r); glow.strokePath();
    return;
  }
  base.fillStyle(L.c, (0.06 + 0.04 * p) * A); sector(base, r); base.fillPath();
  const f = r * (0.06 + 0.94 * p);
  base.fillStyle(L.c, (0.06 + 0.14 * p) * A); sector(base, f); base.fillPath();
  const bw = Math.min(22, r * 0.1);
  bands(p).forEach((a, k) => { glow.lineStyle(bw / 3, L.c, a * A); arcLine(r - (bw * (k + 0.5)) / 3); });
  if (!L.reduced) { const S = 42, off = (L.clock * 70) % S; for (let d = off + 20; d < r - 8; d += S) { glow.lineStyle(2, H, (d < f ? 0.4 : 0.14) * A); arcLine(d, Math.min(arc * 0.2, 10 / d)); } }
  glow.lineStyle(10, L.c, 0.22 * A); arcLine(f);
  glow.lineStyle(2, H, (0.6 + 0.35 * p) * A); arcLine(f);
  glow.lineStyle(8, L.c, 0.22 * A); sector(glow, r); glow.strokePath();
  glow.lineStyle(1.5, H, (0.7 + 0.25 * p) * A); sector(glow, r); glow.strokePath();
  const n = Math.max(2, Math.round((arc * r) / 34));
  glow.lineStyle(2, H, (0.45 + 0.4 * p) * A);
  for (let i = 0; i <= n; i++) { const a = a1 + (arc * i) / n, c = Math.cos(a), s = Math.sin(a); glow.lineBetween(x + c * (r - 9), y + s * (r - 9), x + c * r, y + s * r); }
}

/** A disc of radius `r` (ground squash `sy`). The inner front expands to the rim at the hit; four bracket arcs turn slowly outside the rim. */
export function teleCircle(base: G, glow: G, x: number, y: number, r: number, L: TeleLook, sy = 1) {
  const H = hotOf(L.c), A = L.alpha ?? 1, p = Math.max(0, Math.min(1, L.prog)), D = 2 * r;
  if (L.fired) {
    base.fillStyle(L.c, 0.28 * L.flash * A).fillEllipse(x, y, D, D * sy);
    glow.fillStyle(H, 0.3 * L.flash * A).fillEllipse(x, y, D, D * sy);
    glow.lineStyle(2, H, L.flash * A).strokeEllipse(x, y, D, D * sy);
    return;
  }
  base.fillStyle(L.c, (0.06 + 0.04 * p) * A).fillEllipse(x, y, D, D * sy);
  const f = 0.06 + 0.94 * p;
  base.fillStyle(L.c, (0.06 + 0.14 * p) * A).fillEllipse(x, y, D * f, D * f * sy);
  const bw = Math.min(20, r * 0.16);
  bands(p).forEach((a, k) => { const rr = r - (bw * (k + 0.5)) / 3; glow.lineStyle(bw / 3, L.c, a * A).strokeEllipse(x, y, rr * 2, rr * 2 * sy); });
  glow.lineStyle(10, L.c, 0.22 * A).strokeEllipse(x, y, D * f, D * f * sy);
  glow.lineStyle(2, H, (0.6 + 0.35 * p) * A).strokeEllipse(x, y, D * f, D * f * sy);
  glow.lineStyle(8, L.c, 0.22 * A).strokeEllipse(x, y, D, D * sy);
  glow.lineStyle(1.5, H, (0.7 + 0.25 * p) * A).strokeEllipse(x, y, D, D * sy);
  const rot = L.reduced ? 0 : L.clock * 0.9, R = r + 7, half = Math.min(0.32, 22 / R);
  glow.lineStyle(2.5, H, (0.45 + 0.45 * p) * A);
  for (let k = 0; k < 4; k++) {
    const m = rot + (k * Math.PI) / 2; glow.beginPath();
    for (let t = 0; t <= 6; t++) { const a = m - half + (2 * half * t) / 6, px = x + Math.cos(a) * R, py = y + Math.sin(a) * R * sy; if (t === 0) glow.moveTo(px, py); else glow.lineTo(px, py); }
    glow.strokePath();
  }
}
