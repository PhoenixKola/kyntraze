import Phaser from 'phaser';
import { KX } from './kaiTex';
import { kaiStyle } from './kaiStyle';
import type { Facing } from '../../../assets/kaiAnimation';

/** Stillfire incarnation, "tails" look: long translucent silver energy tails fanning from Kai's lower back that curl upward, ripple and trail his motion,
 *  plus two short flame horns at the crown. Each strand is three Phaser Ropes (glow, body, core) whose vertices are written here with a per-point width,
 *  so the taper is geometry and the curve is smooth. Ropes are created once and reused; nothing is allocated per frame. */
export type Pt = { x: number; y: number };
export interface TailSock {
  head: Pt;
  neck: Pt;
  pelvis: Pt;
  up: Pt;
  hr: number;
  u: number;
  sl: Pt;
  sr: Pt;
}
export interface TailIn {
  sk: TailSock;
  root: Pt;
  facing: Facing;
  dt: number;
  clock: number;
  vx: number;
  vy: number;
  grow: number;
  a: number;
  reduced: boolean;
  snap: boolean;
  fold: number /** seconds since the incarnation activated (-1 while the companion merges) and the merge progress */;
  act?: number;
  mu?: number;
}

const ST = kaiStyle(3),
  NP = 22,
  HN = 9;
export const SILVER = 0xd6e0ff,
  VEIL = 0x93aef5;
export const LAYERS = [
  { key: KX.tailGlow, w: 1.55, a: 0.3, blend: Phaser.BlendModes.ADD, root: ST.mid, tip: ST.accent },
  { key: KX.tailBody, w: 1.0, a: 0.58, blend: Phaser.BlendModes.NORMAL, root: SILVER, tip: VEIL },
  { key: KX.tailGlow, w: 0.32, a: 0.28, blend: Phaser.BlendModes.ADD, root: ST.core, tip: ST.mid },
] as const;

export interface Layer {
  key: string;
  w: number;
  a: number;
  blend: number;
  root: number;
  tip: number;
}
export class Strand {
  readonly ropes: Phaser.GameObjects.Rope[];
  readonly cur: Pt[];
  readonly tgt: Pt[];
  fresh = true;
  constructor(scene: Phaser.Scene, n: number, layers: readonly Layer[] = LAYERS) {
    this.cur = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
    this.tgt = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
    this.ropes = layers.map(l =>
      scene.add
        .rope(0, 0, l.key, undefined, Array.from({ length: n }, (_, i) => ({ x: i, y: 0 })) as Phaser.Types.Math.Vector2Like[])
        .setBlendMode(l.blend)
        .setVisible(false),
    );
  }
  hide() {
    for (const r of this.ropes) if (r.visible) r.setVisible(false);
    this.fresh = true;
  }
  destroy() {
    for (const r of this.ropes) r.destroy();
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class IncTails {
  private readonly tails: Strand[];
  private readonly horns: Strand[];
  constructor(scene: Phaser.Scene) {
    this.tails = Array.from({ length: 4 }, () => new Strand(scene, NP));
    this.horns = Array.from({ length: 2 }, () => new Strand(scene, HN));
  }

  draw(o: TailIn) {
    const { sk, facing } = o,
      side = facing === 'east' ? -1 : facing === 'west' ? 1 : 0,
      H = sk.u / 0.115,
      sp = Math.hypot(o.vx, o.vy),
      comp = Math.min(1, sp / 380);
    const trail = sp > 40 ? Math.atan2(-o.vy, -o.vx) : 0,
      up = Math.atan2(sk.up.y, sk.up.x);
    const back = facing === 'north',
      depth = back ? 10.05 : 9.85,
      n = o.reduced ? 2 : 4;
    for (let i = 0; i < this.tails.length; i++) {
      const T = this.tails[i];
      if (i >= n || o.grow <= 0.02) {
        T.hide();
        continue;
      }
      const f = n === 2 ? (i ? 1 : -1) : [-1.5, -0.5, 0.5, 1.5][i],
        sg = Math.sign(f) || 1;
      // fan: outward from the root, then curling up beside the body; in side views the fan opens behind him and lifts
      const el = 0.15 + 0.2 * f;
      let base = side ? (side > 0 ? -el : Math.PI + el) : (f < 0 ? Math.PI : 0) - sg * (0.18 + 0.2 * Math.abs(f)),
        curl = side ? -side * (0.9 + 0.12 * f) : -sg * (1.15 + 0.1 * Math.abs(f));
      if (sp > 40) {
        const d = wrap(trail + f * 0.22 - base);
        base += d * comp * 0.85;
        curl *= 1 - 0.65 * comp;
      }
      const L = H * (1.6 - 0.1 * Math.abs(f) + 0.06 * Math.sin(o.clock * 0.9 + i)) * o.grow * (1 - 0.35 * o.fold),
        seg = L / (NP - 1),
        ph = i * 1.9;
      chain(
        T,
        o.root,
        base,
        curl,
        seg,
        (_j, t) =>
          ((0.3 + 0.35 * t) * Math.sin(o.clock * (1.5 + 0.2 * i) - t * 5.2 + ph) + 0.12 * Math.sin(o.clock * 0.7 + ph)) *
          (o.reduced ? 0.5 : 1),
        o,
        0,
      );
      paint(
        T,
        o,
        depth,
        t =>
          sk.u *
          (0.9 + 1.35 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.7 + (t < 0.12 ? 0 : 0.35)) *
          (t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1),
        i * 2.3,
      );
    }
    // crown flames: two short horns that rise from the hair and flicker (they replace the glass crest)
    for (let i = 0; i < 2; i++) {
      const T = this.horns[i];
      if (o.grow <= 0.02) {
        T.hide();
        continue;
      }
      const sg = i ? 1 : -1,
        px = -sk.up.y,
        py = sk.up.x,
        off = side ? side * 0.35 + sg * 0.3 : sg * 0.55;
      const r = { x: sk.head.x + sk.up.x * sk.hr * 0.45 + px * off * sk.hr, y: sk.head.y + sk.up.y * sk.hr * 0.45 + py * off * sk.hr };
      const base = up + (side ? side * (0.55 + 0.25 * comp) + sg * 0.18 : sg * 0.42),
        L = H * 0.3 * o.grow * (1 + 0.1 * Math.sin(o.clock * 7 + i * 2)),
        seg = L / (HN - 1);
      chain(T, r, base, (side ? side : sg) * 0.55, seg, (_j, t) => 0.18 * t * Math.sin(o.clock * 9 + i * 2 - t * 5), o, 1);
      paint(T, o, 9.85, t => sk.u * 0.42 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - t ** 2), 7 + i);
    }
  }

  hide() {
    for (const s of this.tails) s.hide();
    for (const s of this.horns) s.hide();
  }
  destroy() {
    for (const s of this.tails) s.destroy();
    for (const s of this.horns) s.destroy();
  }
}

/** target curve from the root by integrating a turning angle, then each point eases toward it (the tips lag more), with a stretch limit */
export function chain(
  T: Strand,
  r: Pt,
  base: number,
  curl: number,
  seg: number,
  wave: (j: number, t: number) => number,
  o: TailIn,
  stiff: number,
) {
  const N = T.cur.length;
  let a = base,
    x = r.x,
    y = r.y;
  T.tgt[0].x = x;
  T.tgt[0].y = y;
  for (let j = 1; j < N; j++) {
    const t = j / (N - 1);
    a = base + curl * Math.pow(t, 1.25) + wave(j, t);
    x += Math.cos(a) * seg;
    y += Math.sin(a) * seg;
    T.tgt[j].x = x;
    T.tgt[j].y = y;
  }
  if (T.fresh || o.snap) {
    for (let j = 0; j < N; j++) {
      T.cur[j].x = T.tgt[j].x;
      T.cur[j].y = T.tgt[j].y;
    }
    T.fresh = false;
    return;
  }
  T.cur[0].x = r.x;
  T.cur[0].y = r.y;
  for (let j = 1; j < N; j++) {
    const t = j / (N - 1),
      k = Math.min(1, o.dt * ((stiff ? 30 : 16) - (stiff ? 10 : 11) * t)),
      c = T.cur[j],
      p = T.cur[j - 1];
    c.x += (T.tgt[j].x - c.x) * k;
    c.y += (T.tgt[j].y - c.y) * k;
    const dx = c.x - p.x,
      dy = c.y - p.y,
      d = Math.hypot(dx, dy) || 1,
      m = seg * 1.12;
    if (d > m) {
      c.x = p.x + (dx / d) * m;
      c.y = p.y + (dy / d) * m;
    }
  }
}

export function paint(T: Strand, o: TailIn, depth: number, width: (t: number) => number, ph: number, layers: readonly Layer[] = LAYERS) {
  const N = T.cur.length,
    P = T.cur;
  for (let l = 0; l < layers.length; l++) {
    const L = layers[l],
      r = T.ropes[l];
    if (o.reduced && l === 0) {
      if (r.visible) r.setVisible(false);
      continue;
    }
    const v = r.vertices,
      al = r.alphas,
      co = r.colors;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1),
        a = P[Math.max(0, i - 1)],
        b = P[Math.min(N - 1, i + 1)];
      let tx = b.x - a.x,
        ty = b.y - a.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const hw = width(t) * L.w * 0.5,
        q = i * 4;
      v[q] = P[i].x - ty * hw;
      v[q + 1] = P[i].y + tx * hw;
      v[q + 2] = P[i].x + ty * hw;
      v[q + 3] = P[i].y - tx * hw;
      const pulse = o.reduced ? 1 : 0.78 + 0.22 * Math.sin(o.clock * 6.5 - t * 9 + ph),
        fade = Math.min(1, t / (o.facing === 'north' ? 0.28 : 0.06)) * (1 - t ** 3 * 0.6); // from behind the roots lie over his back: let them rise out of it
      al[i * 2] = al[i * 2 + 1] = L.a * o.a * pulse * fade;
      co[i * 2] = co[i * 2 + 1] = mix(L.root, L.tip, Math.min(1, t * 1.2));
    }
    r.dirty = false;
    r.setDepth(depth + l * 0.001).setVisible(true);
  }
}

export function mix(a: number, b: number, t: number) {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t,
    g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t,
    bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
