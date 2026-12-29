/** What a transformed hero wears: big pieces that change the outline (wings, tails, halos, blades). This file only decides where each piece sits this frame; a renderer draws the list. Art pixels: a base-size hero is 150 tall, (0, 0) is the ground between the feet. */
import { PIECES, type PieceId } from './pieces';
import type { FormId } from './forms';

export interface Part {
  art: PieceId;
  kind: 'wing' | 'fan' | 'disc' | 'orbit';
  x: number;
  y: number;
  rot?: number;
  s?: number;
  /** fan and orbit: how many, and the half angle or the two radii they cover */ n?: number;
  spread?: number;
  rx?: number;
  ry?: number;
  /** disc and orbit: turns per second */ spin?: number;
  /** wing beat in radians and beats per second */ flap?: number;
  beat?: number;
  /** wing: how far it turns when it folds back at speed */ fold?: number;
  /** fan: distance of each root from the centre, for floating blades */ off?: number;
  /** darkened by this much, so a body of the same colour reads in front of it */ dim?: number;
}
export const REGALIA: Record<FormId, readonly Part[]> = {
  kai1: [{ art: 'kai1-mantle', kind: 'wing', x: 12, y: -108, rot: 0.1, flap: 0.05, beat: 0.9, fold: 0.7 }],
  kai2: [{ art: 'kai2-wing', kind: 'wing', x: 12, y: -92, rot: 0.06, flap: 0.09, beat: 0.75, fold: -0.5 }],
  kai3: [
    { art: 'kai3-wing', kind: 'wing', x: 8, y: -70, rot: -0.66, s: 0.62, flap: 0.08, beat: 0.42, fold: -0.2, dim: 0.16 },
    { art: 'kai3-wing', kind: 'wing', x: 11, y: -92, rot: 0.14, flap: 0.11, beat: 0.42, fold: -0.5 },
  ],
  ren1: [{ art: 'ren1-tail', kind: 'fan', x: 0, y: -52, n: 5, spread: 1.18, flap: 0.07, beat: 0.6, dim: 0.26 }],
  ren2: [
    { art: 'ren2-eclipse', kind: 'disc', x: 0, y: -186, spin: 0.03 },
    { art: 'ren2-tail', kind: 'fan', x: 0, y: -50, n: 9, spread: 1.62, s: 0.94, flap: 0.05, beat: 0.42, dim: 0.34 },
  ],
  sora1: [{ art: 'sora1-blade', kind: 'fan', x: 0, y: -84, n: 8, spread: 1.95, off: 46, flap: 0.04, beat: 0.5 }],
  sora2: [
    { art: 'sora2-wing', kind: 'wing', x: 9, y: -90, rot: 0.04, flap: 0.12, beat: 0.5, fold: -0.45 },
    { art: 'sora2-wing', kind: 'wing', x: 8, y: -70, rot: -0.62, s: 0.62, flap: 0.09, beat: 0.5, fold: -0.2 },
  ],
  vex1: [{ art: 'vex1-claw', kind: 'wing', x: 14, y: -122, rot: 0.32, flap: 0.09, beat: 0.4, fold: 0.35 }],
  vex2: [
    { art: 'vex2-ring', kind: 'disc', x: 0, y: -122, spin: -0.045 },
    { art: 'vex2-cloak', kind: 'wing', x: 10, y: -108, rot: 0.08, flap: 0.05, beat: 0.6, fold: 0.75 },
  ],
  astra1: [
    { art: 'astra1-ring', kind: 'disc', x: 0, y: -100, spin: 0.04 },
    { art: 'astra1-crescent', kind: 'orbit', x: 0, y: -84, n: 4, rx: 104, ry: 30, spin: 0.16 },
  ],
  astra2: [
    { art: 'astra2-wheel', kind: 'disc', x: 0, y: -116, spin: 0.03, dim: 0.34 },
    { art: 'astra2-panel', kind: 'fan', x: 0, y: -80, n: 6, spread: 2.05, off: 60, flap: 0.02, beat: 0.35, dim: 0.16 },
  ],
};

export interface Sway {
  t: number;
  /** 1 facing right, -1 facing left, 0 toward or away from the camera */ side: -1 | 0 | 1;
  away: boolean;
  /** spring values: tilt against travel (radians) and how folded the pieces are (0 rest, 1 dash, below 0 = flared by a strike) */ lean: number;
  fold: number;
  /** 0 = not there yet, 1 = fully out; may overshoot */ open: number;
  /** 0..1, the form is running out */ burn: number;
  /** extra beat while flying */ air: number;
}
export interface Item {
  art: PieceId;
  frame: number;
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
  a: number;
  front: boolean;
  shade: number;
}
const TAU = Math.PI * 2,
  clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function layoutRegalia(id: FormId, w: Sway, out: Item[]): Item[] {
  out.length = 0;
  if (w.open <= 0.01) return out;
  const shrink = w.open * (1 - 0.22 * w.burn),
    fold = clamp(w.fold, -0.5, 1);
  REGALIA[id].forEach((p, pi) => {
    const from = out.length,
      art = PIECES[p.art],
      s = (p.s ?? 1) * shrink,
      beat = Math.sin(w.t * TAU * (p.beat ?? 0) * (1 + 0.9 * w.air) + pi * 0.9),
      flap = (p.flap ?? 0) * beat * (1 + 1.4 * w.air),
      frame = (k: number) => (art.frames > 1 ? Math.floor(w.t * 9 + k * 2.6 + pi * 3) % art.frames : 0);
    if (p.kind === 'wing') {
      const turn = (p.rot ?? 0) + flap + (p.fold ?? 0) * fold + (1 - Math.min(1, w.open)) * -0.9,
        narrow = 1 - 0.24 * Math.max(0, fold);
      if (w.side === 0)
        for (const d of [-1, 1] as const)
          out.push({
            art: p.art,
            frame: frame(0),
            x: d * p.x,
            y: p.y,
            rot: -d * turn + w.lean,
            sx: -d * s * narrow,
            sy: s,
            a: 1,
            front: w.away,
            shade: 0,
          });
      else {
        // from the side both trail behind the back: the far one higher, smaller and darker
        const d = w.side;
        out.push({
          art: p.art,
          frame: frame(1),
          x: -d * (p.x * 0.4 - 8),
          y: p.y - 5,
          rot: d * (turn + 0.34) + w.lean,
          sx: d * s * 0.84 * narrow,
          sy: s * 0.84,
          a: 1,
          front: false,
          shade: 0.42,
        });
        out.push({
          art: p.art,
          frame: frame(0),
          x: -d * p.x * 0.6,
          y: p.y,
          rot: d * turn + w.lean,
          sx: d * s * narrow,
          sy: s,
          a: 1,
          front: false,
          shade: 0,
        });
      }
    } else if (p.kind === 'fan') {
      const n = p.n ?? 1,
        mid = -w.side * 0.85,
        spread = (p.spread ?? 1) * (w.side ? 0.62 : 1) * Math.min(1, w.open) * (1 - 0.35 * Math.max(0, fold)),
        off = p.off ?? 0,
        over = w.away && !off; // seen from behind, tails grow toward the camera: over the body, foreshortened and parted so his back and head stay clear
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)); // the outer ones lie under the middle ones
      for (const i of order) {
        const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0,
          reach = over ? Math.sign(u) * (0.86 + (spread + 0.3 - 0.86) * Math.abs(u)) : u * spread,
          a = mid + reach + w.lean * (1 + Math.abs(u)) + (p.flap ?? 0) * Math.sin(w.t * TAU * (p.beat ?? 0.5) + i * 1.3) * (1 + w.air),
          hover = off ? 5 * Math.sin(w.t * 2.1 + i * 1.7) : 0,
          r = off * (0.35 + 0.65 * Math.min(1.1, w.open)) + hover,
          k = s * (off ? 1 : over ? (u ? 0.52 + 0.28 * Math.abs(u) : 0.34) : 1 - 0.16 * Math.abs(u));
        out.push({
          art: p.art,
          frame: frame(i),
          x: p.x + Math.sin(a) * r - w.side * 6,
          y: p.y - Math.cos(a) * r,
          rot: a,
          sx: (u < 0 ? -1 : 1) * k,
          sy: k,
          a: 1,
          front: over,
          shade: off ? 0 : 0.3 * Math.abs(u),
        });
      }
    } else if (p.kind === 'disc') {
      out.push({
        art: p.art,
        frame: 0,
        x: p.x - w.side * 14,
        y: p.y + 2.5 * Math.sin(w.t * 1.7),
        rot: w.t * TAU * (p.spin ?? 0) * (1 - 0.6 * w.burn),
        sx: s,
        sy: s,
        a: 1,
        front: false,
        shade: 0,
      });
    } else
      for (let i = 0; i < (p.n ?? 1); i++) {
        const a = (i / (p.n ?? 1) + w.t * (p.spin ?? 0.1)) * TAU,
          depth = Math.sin(a),
          k = s * (0.86 + 0.2 * depth);
        out.push({
          art: p.art,
          frame: 0,
          x: p.x + Math.cos(a) * (p.rx ?? 80) * Math.min(1, w.open),
          y: p.y + depth * (p.ry ?? 24) + 3 * Math.sin(w.t * 2 + i),
          rot: Math.cos(a) * 0.5 + (Math.PI / 2) * Math.sign(Math.cos(a)) * 0.35,
          sx: k,
          sy: k,
          a: 1,
          front: depth > 0,
          shade: depth < 0 ? 0.3 : 0,
        });
      }
    if (p.dim && !(w.away && p.kind === 'fan' && !p.off))
      for (let k = from; k < out.length; k++) out[k].shade = 1 - (1 - out[k].shade) * (1 - p.dim);
  });
  return out;
}
