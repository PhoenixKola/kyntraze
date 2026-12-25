import type { Ink } from './ink';
import type { KaiStyle } from './kaiStyle';
import type { CircleShape, LaneShape } from './projection';
import { KX, RIM_R, rimFor } from './kaiTex';

/** Draws Kai's Arcane Target Projections. The engraved edges / rim sit exactly on the footprint from projection.ts; everything inside is translucent film and flow, nothing is drawn outside it except the clearly dashed eventual envelope of the cannon. */
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export interface LaneLook {
  style: KaiStyle;
  clock: number;
  reduced: boolean;
  /** 0..1 progress toward release (or the hold), 1 = ready */ charge: number;
  ready: boolean;
  /** where the visible energy sits (the hand); the footprint itself starts at the sim origin */ node?: { x: number; y: number } | null;
  tier?: number;
  tiers?: number;
  alpha?: number;
  depth?: number;
  envelope?: number;
  nodeScale?: number;
}
export function drawLane(ink: Ink, l: LaneShape, k: LaneLook) {
  const A = k.alpha ?? 1;
  if (A <= 0.01 || l.len < 2) {
    if (k.node) drawNode(ink, k.node.x, k.node.y, k);
    return;
  }
  const st = k.style,
    ang = Math.atan2(l.dy, l.dx),
    nx = -l.dy,
    ny = l.dx,
    ex = l.ox + l.dx * l.len,
    ey = l.oy + l.dy * l.len,
    w = 2 * l.hw,
    c = clamp01(k.charge),
    red = k.reduced,
    d = k.depth;
  // dark separation under the film so the lane reads on bright floors too (normal blend, low)
  ink.tile(KX.film, l.ox, l.oy, l.len, w, 0, { rot: ang, tint: st.shadow, a: 0.22 * A, blend: 'normal', depth: d });
  ink.tile(KX.film, l.ox, l.oy, l.len, w, 0, { rot: ang, tint: st.mid, a: (0.28 + 0.22 * c) * A, depth: d });
  if (!red)
    ink.tile(KX.flow, l.ox, l.oy, l.len, w * 0.72, -k.clock * (180 + 260 * c), {
      rot: ang,
      tint: st.hot,
      a: (0.22 + 0.33 * c) * A,
      depth: d,
    });
  // taper spine: wide at the origin, a point at the end (direction without arrows)
  ink.size(KX.wedge, l.ox, l.oy, l.len, w * 0.55, { rot: ang, ox: 0, oy: 0.5, tint: st.hot, a: (0.18 + 0.3 * c) * A, depth: d });
  // the true edges
  const ea = (0.62 + 0.3 * c + (k.ready ? 0.08 : 0)) * A,
    eh = 12;
  for (const sgn of [1, -1])
    ink.tile(KX.edge, l.ox + nx * l.hw * sgn, l.oy + ny * l.hw * sgn, l.len, eh, -k.clock * 40, {
      rot: ang,
      tint: k.ready ? st.core : st.hot,
      a: ea,
      depth: d,
    });
  if (k.envelope && k.envelope > l.hw + 2)
    for (const sgn of [1, -1])
      ink.tile(KX.dash, l.ox + nx * k.envelope * sgn, l.oy + ny * k.envelope * sgn, l.len, 6, -k.clock * 30, {
        rot: ang,
        tint: st.mid,
        a: 0.42 * A,
        depth: d,
      });
  // a light front sweeping origin -> end; quicker as the charge fills
  if (!red) {
    const per = k.ready ? 0.42 : 0.9 - 0.35 * c,
      u = (k.clock / per) % 1,
      sl = Math.min(l.len, 60 + l.hw * 1.5);
    ink.size(KX.sweep, l.ox + l.dx * (u * (l.len + sl) - sl), l.oy + l.dy * (u * (l.len + sl) - sl), sl, w * 0.96, {
      rot: ang,
      ox: 0,
      oy: 0.5,
      tint: st.core,
      a: (0.2 + 0.25 * c) * A * Math.sin(Math.PI * u),
      depth: d,
    });
  }
  if (k.ready)
    ink.tile(KX.bolt, l.ox, l.oy, l.len, 3, 0, {
      rot: ang,
      tint: st.core,
      a: 0.55 * A * (red ? 1 : 0.8 + 0.2 * Math.sin(k.clock * 18)),
      depth: d,
    });
  // endpoint: a broken energy gate on the true end; a pressure tick when a wall cut the lane short
  const gh = w * 0.96,
    gw = Math.max(10, gh * 0.5);
  ink.size(KX.gate, ex - l.dx * gw * 0.3, ey - l.dy * gw * 0.3, gw, gh, {
    rot: ang,
    tint: k.ready ? st.core : st.hot,
    a: (0.55 + 0.4 * c) * A,
    depth: d,
  });
  if (l.len < l.maxLen - 1) {
    ink.size(KX.seam, ex, ey, Math.max(18, w * 1.0), 10, { rot: ang + Math.PI / 2, tint: st.core, a: 0.75 * A, depth: d });
    ink.size(KX.glow, ex, ey, 26, 26, { tint: st.hot, a: 0.45 * A, depth: d });
  }
  if (k.node) drawNode(ink, k.node.x, k.node.y, k);
}
/** the charge point at the hand: a star node, and (tiered abilities) one pip per reached tier on a small arc behind it */
export function drawNode(ink: Ink, x: number, y: number, k: LaneLook) {
  const st = k.style,
    c = clamp01(k.charge),
    A = k.alpha ?? 1,
    s = (k.nodeScale ?? 1) * (0.35 + 0.35 * c + (k.ready ? 0.12 : 0)),
    d = k.depth;
  ink.size(KX.glow, x, y, 46 * s * 1.6, 46 * s * 1.6, { tint: st.mid, a: 0.5 * A, depth: d });
  ink.size(KX.node, x, y, 40 * s, 40 * s, {
    rot: k.reduced ? 0 : k.clock * 1.4,
    tint: k.ready ? st.core : st.hot,
    a: (0.65 + 0.35 * c) * A,
    depth: d,
  });
  if (k.tiers)
    for (let i = 0; i < k.tiers; i++) {
      const a = -Math.PI / 2 + (i - (k.tiers - 1) / 2) * 0.55,
        on = (k.tier ?? 0) >= i + 1;
      ink.size(KX.spark, x + Math.cos(a) * 20, y + Math.sin(a) * 20, on ? 9 : 6, on ? 9 : 6, {
        tint: on ? st.core : st.deep,
        a: (on ? 0.95 : 0.4) * A,
        depth: d,
      });
    }
}

export interface AreaLook {
  style: KaiStyle;
  clock: number;
  reduced: boolean /** 0..1 readiness (gather / flight / lead) */;
  prog: number;
  alpha?: number;
  depth?: number;
  center?: boolean;
  accents?: boolean;
  closing?: number;
  dark?: number;
}
/** A ground footprint: dark separation, a low interior falloff, the true rim, a few energy accents and the visible centre. `closing` (0..1) draws an inner ring contracting toward the impact moment. */
export function drawArea(ink: Ink, c: CircleShape, k: AreaLook) {
  const A = k.alpha ?? 1,
    st = k.style,
    p = clamp01(k.prog),
    d = k.depth,
    r = c.r;
  if (A <= 0.01 || r < 2) return;
  ink.size(KX.disc, c.x, c.y, r * 2, r * 2, { tint: st.shadow, a: (k.dark ?? 0.3) * A, blend: 'normal', depth: d });
  ink.size(KX.disc, c.x, c.y, r * 2, r * 2, { tint: st.mid, a: (0.22 + 0.2 * p) * A, depth: d });
  const rk = rimFor(r),
    rs = r / RIM_R[rk];
  ink.img(rk, c.x, c.y, { sx: rs, tint: st.hot, a: (0.6 + 0.35 * p) * A, depth: d });
  if (k.accents !== false)
    ink.img(KX.arcs, c.x, c.y, {
      sx: (r * 0.94) / RIM_R[KX.arcs],
      rot: k.reduced ? 0 : k.clock * 0.35,
      tint: st.core,
      a: (0.35 + 0.4 * p) * A,
      depth: d,
    });
  if (k.closing !== undefined && k.closing > 0) {
    const rr = r * Math.max(0.06, 1 - k.closing);
    const ck = rimFor(rr);
    ink.img(ck, c.x, c.y, { sx: rr / RIM_R[ck], tint: st.core, a: (0.35 + 0.5 * k.closing) * A, depth: d });
  }
  if (k.center !== false) {
    ink.size(KX.node, c.x, c.y, 20 + 8 * p, 20 + 8 * p, { tint: st.core, a: (0.5 + 0.4 * p) * A, depth: d });
  }
}
/** A thin perimeter only (Reversal's sense of reach): no fill that could read as a damage carpet. */
export function drawRim(ink: Ink, c: CircleShape, st: KaiStyle, a: number, clock: number, depth?: number, ticks = true) {
  const rk = rimFor(c.r);
  ink.img(rk, c.x, c.y, { sx: c.r / RIM_R[rk], tint: st.hot, a, depth });
  if (ticks) ink.img(KX.ticks, c.x, c.y, { sx: c.r / RIM_R[KX.ticks], rot: clock * 0.2, tint: st.mid, a: a * 0.55, depth });
}
