import { TAU } from '../../../core/Math';
import type { Ink } from './ink';
import type { KaiStyle } from './kaiStyle';
import { KX } from './kaiTex';

/** Reusable Kai effect bodies drawn through an Ink each frame from real geometry + a presentation clock. Randomness is a deterministic hash of (seed, frame bucket): never Math.random in a continuous layer, never the sim RNG. */
export const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Energy threads spiralling into (x, y) from radius R: n threads, each a short streak that accelerates inward and fades in/out. */
export function filaments(
  ink: Ink,
  x: number,
  y: number,
  R: number,
  n: number,
  clock: number,
  tint: number,
  a: number,
  depth?: number,
  rate = 1.6,
  sq = 0.85,
) {
  for (let i = 0; i < n; i++) {
    const ph = (clock * rate + i / n) % 1,
      r = R * (1 - ph) ** 1.4 + 3,
      an = i * 2.399 + ph * 2.2,
      px = x + Math.cos(an) * r,
      py = y + Math.sin(an) * r * sq;
    const tang = Math.atan2(y - py, x - px) + 0.55,
      L = 10 + 22 * (1 - ph);
    ink.size(KX.streak, px, py, L, 4, { rot: tang, tint, a: a * Math.sin(Math.PI * ph), depth });
  }
}
/** A jagged lightning polyline from a to b: `segs` pieces, perpendicular jitter up to `amp`, re-rolled every frame bucket of `seed`. */
export function bolt(
  ink: Ink,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  segs: number,
  amp: number,
  w: number,
  tint: number,
  a: number,
  depth?: number,
  glow?: number,
) {
  const dx = x1 - x0,
    dy = y1 - y0,
    L = Math.hypot(dx, dy);
  if (L < 2) return;
  const nx = -dy / L,
    ny = dx / L;
  let px = x0,
    py = y0;
  for (let i = 1; i <= segs; i++) {
    const u = i / segs,
      j = i === segs ? 0 : (hash(seed * 31 + i) - 0.5) * 2 * amp * Math.sin(Math.PI * u),
      qx = x0 + dx * u + nx * j,
      qy = y0 + dy * u + ny * j;
    if (glow !== undefined) ink.line(KX.bolt, px, py, qx, qy, w * 4, { tint: glow, a: a * 0.35, depth });
    ink.line(KX.bolt, px, py, qx, qy, w, { tint, a, depth });
    px = qx;
    py = qy;
  }
}
export interface BeamLook {
  style: KaiStyle;
  clock: number;
  env: number;
  reduced: boolean;
  depth?: number;
  core?: number;
  flow?: number;
  arcs?: number;
  arcAmp?: number;
  seed?: number;
  lobe?: number;
  tintBody?: number;
  tintCore?: number;
  alpha?: number;
  startCut?: number;
}
/** A directional energy beam from (ox, oy): soft envelope exactly `hw` wide, flowing streaks, a narrow bright core, an optional secondary lobe and crawling arcs that stay inside the width. `startCut` (0..1) retracts the tail toward the end. */
export function energyBeam(ink: Ink, ox: number, oy: number, ang: number, len: number, hw: number, k: BeamLook) {
  const A = (k.alpha ?? 1) * Math.max(0, Math.min(1, k.env));
  if (A <= 0.01 || len < 2) return;
  const cs = Math.cos(ang),
    sn = Math.sin(ang),
    cut = Math.max(0, Math.min(0.98, k.startCut ?? 0)) * len,
    sx = ox + cs * cut,
    sy = oy + sn * cut,
    L = len - cut,
    d = k.depth,
    st = k.style,
    w = 2 * hw;
  if (k.lobe) ink.tile(KX.beam, sx, sy, L, w * 1.35, 0, { rot: ang, tint: st.deep, a: k.lobe * A, depth: d });
  ink.tile(KX.beam, sx, sy, L, w, 0, { rot: ang, tint: k.tintBody ?? st.mid, a: 0.95 * A, depth: d });
  if (!k.reduced) ink.tile(KX.flow, sx, sy, L, w * 0.8, -k.clock * (k.flow ?? 900), { rot: ang, tint: st.hot, a: 0.7 * A, depth: d });
  ink.tile(KX.bolt, sx, sy, L, Math.max(3, w * (k.core ?? 0.3)), -k.clock * 300, { rot: ang, tint: k.tintCore ?? st.core, a: A, depth: d });
  const n = k.reduced ? 0 : (k.arcs ?? 0),
    amp = (k.arcAmp ?? 0.7) * hw;
  for (let i = 0; i < n; i++) {
    const b = Math.floor(k.clock * 22) + i * 977 + (k.seed ?? 0),
      u0 = hash(b) * 0.7,
      u1 = Math.min(1, u0 + 0.18 + hash(b + 3) * 0.25),
      off = (hash(b + 7) - 0.5) * hw * 0.9;
    const x0 = sx + cs * L * u0 - sn * off,
      y0 = sy + sn * L * u0 + cs * off,
      x1 = sx + cs * L * u1 + sn * off * 0.4,
      y1 = sy + sn * L * u1 - cs * off * 0.4;
    bolt(ink, x0, y0, x1, y1, b, 5, amp * 0.5, 1.6, st.core, 0.75 * A, d, st.hot);
  }
}
/** A round volume: dark outer body (normal blend), lit body, two curved internal bands turning in 3-D, a hot core and a thin broken rim. `stretch` > 1 elongates it along `ang` (travel). */
export function sphere(
  ink: Ink,
  x: number,
  y: number,
  R: number,
  clock: number,
  st: KaiStyle,
  a: number,
  depth?: number,
  stretch = 1,
  ang = 0,
  reduced = false,
) {
  if (R < 1 || a <= 0.01) return;
  const d = depth,
    D = 2 * R,
    sx = stretch,
    sy = 1 / Math.sqrt(stretch);
  ink.size(KX.glow, x, y, D * 2.4 * sx, D * 2.4 * sy, { rot: ang, tint: st.mid, a: 0.3 * a, depth: d });
  ink.size(KX.orb, x, y, D * 1.06 * sx, D * 1.06 * sy, { rot: ang, tint: st.shadow, a: 0.75 * a, blend: 'normal', depth: d }); // dark outer volume: the ball has a body, not a flat disc
  ink.size(KX.orb, x, y, D * sx, D * sy, { rot: ang, tint: st.deep, a: 0.85 * a, depth: d });
  // lit hemisphere: offset toward the upper-left light
  ink.size(KX.glow, x - R * 0.22, y - R * 0.28, D * 0.95, D * 0.95, { tint: st.mid, a: 0.75 * a, depth: d });
  if (!reduced)
    for (let i = 0; i < 3; i++) {
      const ph = clock * (i === 1 ? -1.9 : 2.4) + i * 2.1,
        tilt = (i - 1) * 0.75 + Math.sin(clock * 0.6 + i) * 0.2;
      ink.size(KX.band, x, y, D * 0.96 * sx, D * 0.96 * Math.abs(Math.cos(ph)) * sy + 1.5, {
        rot: ang + tilt,
        tint: i === 1 ? st.core : st.hot,
        a: (0.55 + 0.35 * Math.abs(Math.sin(ph))) * a,
        depth: d,
      });
    }
  ink.size(KX.glow, x, y, D * 0.55, D * 0.55, { tint: st.core, a: a, depth: d });
  ink.size(KX.arcs, x, y, D * 1.08 * sx, D * 1.08 * sy, { rot: (reduced ? 0 : -clock * 1.2) + ang, tint: st.core, a: 0.85 * a, depth: d });
}
/** a ring of short radial petals / tongues around a point (bloom lobes, flame crowns) */
export function petals(
  ink: Ink,
  key: string,
  x: number,
  y: number,
  n: number,
  r0: number,
  len: number,
  w: number,
  rot: number,
  tint: number,
  a: number,
  depth?: number,
  sq = 1,
) {
  for (let i = 0; i < n; i++) {
    const an = rot + (i * TAU) / n,
      px = x + Math.cos(an) * r0,
      py = y + Math.sin(an) * r0 * sq;
    ink.size(key, px, py, len, w, { rot: Math.atan2(Math.sin(an) * sq, Math.cos(an)), ox: 0, oy: 0.5, tint, a, depth });
  }
}
