/** The abilities of the Rift host, each with a shape of its own: lobbed shells, a chain with links, splinters, broken floor, a rose thread and the rings of the bell. */
import type { BEvent } from '../core/battle/shared';
import type Phaser from 'phaser';
import type { FxLayer } from './fx';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  out = (k: number) => 1 - (1 - k) ** 3,
  noise = (i: number) => {
    const v = Math.sin(i * 127.1) * 43758.5453;
    return v - Math.floor(v);
  };

function lob(fx: FxLayer, t0: number, dur: number, from: number, to: number, high: number) {
  fx.push({
    t0,
    dur,
    add: true,
    draw: (g, k, c) => {
      const a = c.anchor(from, 'head'),
        b = c.anchor(to, 'feet');
      if (!a || !b) return;
      const at = (q: number) => ({ x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q) - Math.sin(Math.PI * q) * high * a.s }),
        r = a.s * 0.1;
      for (let i = 6; i >= 1; i--) {
        const p = at(Math.max(0, k - i * 0.035));
        g.fillStyle(i > 3 ? 0xff5a1e : 0xffa23c, 0.5 - i * 0.065).fillCircle(p.x, p.y, r * (1.1 - i * 0.11));
      }
      const p = at(k);
      g.fillStyle(0xff8a2c, 0.85).fillCircle(p.x, p.y, r);
      g.fillStyle(0xfff0c0, 1).fillCircle(p.x, p.y, r * 0.5);
      g.lineStyle(2 * c.dpr, 0xff8a3c, 0.25 + k * 0.6).strokeEllipse(b.x, b.y, b.s * (1.1 - k * 0.4), b.s * (0.62 - k * 0.22));
    },
  });
}
function flames(fx: FxLayer, t0: number, uid: number, big: number) {
  fx.push({
    t0,
    dur: 18,
    add: true,
    draw: (g, k, c) => {
      const a = c.anchor(uid, 'feet');
      if (!a) return;
      for (let i = 0; i < 9; i++) {
        const x = a.x + (noise(i + 1) - 0.5) * a.s * 0.9 * big,
          h = a.s * (0.25 + noise(i + 40) * 0.5) * big * Math.sin(Math.PI * Math.min(1, k * 1.15 + noise(i + 7) * 0.1)),
          w = a.s * 0.075 * big * (1 - k * 0.6);
        g.fillStyle(i % 2 ? 0xff6a22 : 0xffc45a, 0.7 * (1 - k)).fillTriangle(
          x - w,
          a.y,
          x + w,
          a.y,
          x + (noise(i + 90) - 0.5) * w * 3,
          a.y - h,
        );
      }
    },
  });
}
/** the links are solid iron, so they are drawn on the plain layer with a hot edge */
function chain(fx: FxLayer, t0: number, reach: number, hold: number, from: number, to: number) {
  fx.push({
    t0,
    dur: reach + hold,
    add: false,
    draw: (g, k, c) => {
      const a = c.anchor(from, 'chest'),
        b = c.anchor(to, 'chest');
      if (!a || !b) return;
      const t = k * (reach + hold),
        q = Math.min(1, t / reach),
        fade = t > reach + hold - 4 ? Math.max(0, (reach + hold - t) / 4) : 1,
        ex = lerp(a.x, b.x, out(q)),
        ey = lerp(a.y, b.y, out(q)),
        len = Math.hypot(ex - a.x, ey - a.y),
        ang = Math.atan2(ey - a.y, ex - a.x),
        step = a.s * 0.15,
        n = Math.floor(len / step),
        sag = q < 1 ? Math.sin(t * 1.7) * a.s * 0.07 : 0;
      for (let i = 0; i <= n; i++) {
        const u = i * step,
          s = Math.sin((u / Math.max(1, len)) * Math.PI) * sag,
          x = a.x + Math.cos(ang) * u - Math.sin(ang) * s,
          y = a.y + Math.sin(ang) * u + Math.cos(ang) * s,
          flat = i % 2 === 0;
        g.lineStyle(a.s * 0.075, 0x1c0f10, fade).strokeEllipse(x, y, step * (flat ? 1.15 : 0.5), step * (flat ? 0.62 : 0.5));
        g.lineStyle(a.s * 0.04, 0xc08a6a, fade).strokeEllipse(x, y, step * (flat ? 1.15 : 0.5), step * (flat ? 0.62 : 0.5));
      }
      const h = a.s * 0.17;
      g.lineStyle(a.s * 0.075, 0x1c0f10, fade);
      g.beginPath();
      g.arc(ex, ey, h, ang - 0.6, ang + 3.4);
      g.strokePath();
      g.lineStyle(a.s * 0.04, 0xff5a3c, fade);
      g.beginPath();
      g.arc(ex, ey, h, ang - 0.6, ang + 3.4);
      g.strokePath();
    },
  });
}
function splinters(fx: FxLayer, t0: number, uid: number, n: number, reach: number) {
  fx.push({
    t0,
    dur: 14,
    add: false,
    draw: (g, k, c) => {
      const a = c.anchor(uid, 'chest');
      if (!a) return;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + noise(i) * 0.5,
          r = a.s * reach * out(k) * (0.7 + noise(i + 20) * 0.5),
          x = a.x + Math.cos(ang) * r,
          y = a.y + Math.sin(ang) * r * 0.62 + k * k * a.s * 0.16,
          l = a.s * (0.1 + noise(i + 60) * 0.1),
          w = l * 0.32,
          cs = Math.cos(ang),
          sn = Math.sin(ang);
        g.fillStyle(0x5c1240, 1 - k * k).fillTriangle(
          x + cs * l * 1.2,
          y + sn * l * 1.2,
          x - sn * w * 1.6 - cs * l * 0.5,
          y + cs * w * 1.6 - sn * l * 0.5,
          x + sn * w * 1.6 - cs * l * 0.5,
          y - cs * w * 1.6 - sn * l * 0.5,
        );
        g.fillStyle(i % 3 ? 0xff6ab4 : 0xffd0ec, 1 - k * k).fillTriangle(
          x + cs * l,
          y + sn * l,
          x - sn * w - cs * l * 0.3,
          y + cs * w - sn * l * 0.3,
          x + sn * w - cs * l * 0.3,
          y - cs * w - sn * l * 0.3,
        );
      }
    },
  });
}
function rubble(fx: FxLayer, t0: number, uid: number) {
  fx.push({
    t0,
    dur: 20,
    add: false,
    draw: (g, k, c) => {
      const a = c.anchor(uid, 'feet');
      if (!a) return;
      g.lineStyle(a.s * 0.035, 0x2a1a08, 1 - k);
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.3,
          r = a.s * 0.75 * out(Math.min(1, k * 2.4)),
          m = r * 0.55;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(a.x + Math.cos(ang + 0.16) * m, a.y + Math.sin(ang + 0.16) * m * 0.55);
        g.lineTo(a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r * 0.55);
        g.strokePath();
      }
      for (let i = 0; i < 11; i++) {
        const v = 0.7 + noise(i + 3) * 0.7,
          x = a.x + (noise(i + 11) - 0.5) * 1.7 * a.s * out(k),
          y = a.y - (4 * v * k * (1 - k) - 0.1) * a.s * 0.75,
          s = a.s * (0.05 + noise(i + 31) * 0.06) * (1 - k * 0.4);
        const stone = (z: number) =>
          [0, 1, 2, 3, 4].map(j => {
            const q = (j / 5) * Math.PI * 2 + noise(i + 70) * 6 + k * 5 * v,
              m = z * (0.75 + noise(i * 5 + j) * 0.5);
            return { x: x + Math.cos(q) * m, y: y + Math.sin(q) * m };
          }) as Phaser.Math.Vector2[];
        g.fillStyle(0x2a1a08, 1 - k * k).fillPoints(stone(s * 1.55), true);
        g.fillStyle(i % 2 ? 0xd8932e : 0x8a7a64, 1 - k * k).fillPoints(stone(s * 1.15), true);
      }
    },
  });
}
function thread(fx: FxLayer, t0: number, dur: number, from: number, to: number, color: number) {
  fx.push({
    t0,
    dur,
    add: true,
    draw: (g, k, c) => {
      const a = c.anchor(from, 'chest'),
        b = c.anchor(to, 'chest');
      if (!a || !b) return;
      const head = Math.min(1, k * 1.6),
        tail = Math.max(0, k * 1.6 - 0.6),
        N = 18,
        wave = a.s * 0.16;
      for (const [w, col, al] of [
        [0.07, color, 0.35],
        [0.028, 0xffffff, 0.85],
      ] as const) {
        g.lineStyle(a.s * w, col, al * (1 - Math.max(0, k - 0.8) * 5));
        g.beginPath();
        for (let i = 0; i <= N; i++) {
          const q = lerp(tail, head, i / N),
            x = lerp(a.x, b.x, q),
            y = lerp(a.y, b.y, q) - Math.sin(Math.PI * q) * a.s * 0.35 + Math.sin(q * 14 - k * 9) * wave * Math.sin(Math.PI * q);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.strokePath();
      }
    },
  });
}

export interface CastView {
  /** when the caster begins, and when the effect lands */ T: number;
  t1: number;
  dur: number;
  actor: number;
  first: number;
  hits: BEvent[];
}
const CASTS: Record<string, (fx: FxLayer, v: CastView) => void> = {
  cinder_shells: (fx, v) => {
    const foes = v.hits.filter(h => h.kind === 'hit').slice(0, 4);
    foes.forEach((h, i) => {
      lob(fx, v.t1 - Math.max(5, v.dur * 0.6), Math.max(5, v.dur * 0.6), v.actor, h.target, 1.5 + (i % 2) * 0.35);
      flames(fx, v.t1, h.target, h.target === v.first ? 1.25 : 0.85);
    });
    fx.shock(v.t1, 12, v.first, 0xff7a2e, 1.5);
  },
  long_chain: (fx, v) => {
    chain(fx, v.t1 - 4, 4, 12, v.actor, v.first);
    fx.burst(v.t1, 9, v.first, 0xff5a3c, 10, 1.2);
  },
  splinter_burst: (fx, v) => {
    splinters(fx, v.t1 - 1, v.actor, 16, 1.25);
    fx.ring(v.t1, 13, v.actor, 0xff6ab4, 1.35, 5);
  },
  eruption: (fx, v) => {
    rubble(fx, v.t1 - 1, v.first);
    fx.shock(v.t1, 12, v.first, 0xffb43c, 1.3);
  },
  rose_pulse: (fx, v) => {
    fx.beam(v.t1, 9, v.actor, v.first, 0xff6a9a);
    for (const h of v.hits) if (h.kind === 'heal') thread(fx, v.t1 + 2, 16, v.first, h.target, 0xff8ab0);
  },
  black_toll: (fx, v) => {
    for (let i = 0; i < 3; i++) fx.ring(v.t1 - 2 + i * 3, 16, v.first, i % 2 ? 0x6a3cff : 0xb48cff, 1.1 + i * 0.7, 6 - i);
    fx.rune(v.T, Math.max(8, v.dur), v.actor, 0x9a6cff);
  },
};
/** true when the ability brought its own staging */
export function riftCast(fx: FxLayer, id: string, v: CastView): boolean {
  const f = CASTS[id];
  if (f) f(fx, v);
  return !!f;
}
/** the shell of a fallen brood breaks open under its young */
export const hatched = (fx: FxLayer, t0: number, uid: number) => splinters(fx, t0, uid, 9, 0.7);
/** energy drawn out of a foe */
export const drained = (fx: FxLayer, t0: number, from: number, to: number) => thread(fx, t0, 14, from, to, 0x5cc8ff);
