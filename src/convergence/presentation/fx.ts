/** Vector effects for the eight abilities and basic hits. Each is anchored to unit ids (resolved every frame), so nothing is drawn at a stale position, and each ability has its own shape: shockwave, cyclone, beam, rift, barrier, volley, halo, chorus. */
import Phaser from 'phaser';

export interface Anchor {
  x: number;
  y: number;
  s: number;
  h: number;
}
export interface FxCtx {
  anchor(uid: number, part: 'feet' | 'chest' | 'head'): Anchor | null;
  cell(id: number): { x: number; y: number; s: number } | null;
  dpr: number;
  reduced: boolean;
}
interface Fx {
  t0: number;
  dur: number;
  add: boolean;
  draw(g: Phaser.GameObjects.Graphics, k: number, c: FxCtx): void;
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  easeOut = (k: number) => 1 - (1 - k) ** 3;

export class FxLayer {
  private list: Fx[] = [];
  readonly normal: Phaser.GameObjects.Graphics;
  readonly add: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene) {
    this.normal = scene.add.graphics().setDepth(30);
    this.add = scene.add.graphics().setDepth(31).setBlendMode(Phaser.BlendModes.ADD);
  }
  get count() {
    return this.list.length;
  }
  clear() {
    this.list = [];
    this.normal.clear();
    this.add.clear();
  }
  push(fx: Fx) {
    if (this.list.length < 90) this.list.push(fx);
  }
  update(t: number, c: FxCtx) {
    this.normal.clear();
    this.add.clear();
    this.list = this.list.filter(f => t < f.t0 + f.dur);
    for (const f of this.list) {
      const k = (t - f.t0) / f.dur;
      if (k >= 0) f.draw(f.add ? this.add : this.normal, Math.min(1, k), c);
    }
  }
  /* ------------------------------------------------------------ builders (times are core ticks) */
  bolt(t0: number, dur: number, from: number, to: number, color: number, size = 1) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(from, 'chest'),
          b = c.anchor(to, 'chest');
        if (!a || !b) return;
        const x = lerp(a.x, b.x, k),
          y = lerp(a.y, b.y, k),
          r = (7 * size * c.dpr * a.s) / 100;
        for (let i = 4; i >= 1; i--) {
          const kk = Math.max(0, k - i * 0.05);
          g.fillStyle(color, 0.14 * (5 - i)).fillCircle(lerp(a.x, b.x, kk), lerp(a.y, b.y, kk), r * (0.9 - i * 0.1));
        }
        g.fillStyle(0xffffff, 0.95).fillCircle(x, y, r * 0.55);
        g.fillStyle(color, 0.7).fillCircle(x, y, r);
      },
    });
  }
  ring(t0: number, dur: number, uid: number, color: number, radius: number, width = 4, part: 'feet' | 'chest' = 'feet') {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, part);
        if (!a) return;
        const r = radius * a.s * easeOut(k);
        g.lineStyle(width * c.dpr * (1 - k * 0.6), color, 1 - k);
        g.strokeEllipse(a.x, a.y, r * 2, r * 2 * 0.58);
        g.lineStyle(width * 0.5 * c.dpr, 0xffffff, (1 - k) * 0.6);
        g.strokeEllipse(a.x, a.y, r * 1.5, r * 1.5 * 0.58);
      },
    });
  }
  burst(t0: number, dur: number, uid: number, color: number, n = 8, len = 1) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'chest');
        if (!a) return;
        g.lineStyle(3 * c.dpr * (1 - k), color, 1 - k);
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * 6.283 + 0.4,
            r0 = a.s * 0.18 * easeOut(k),
            r1 = a.s * (0.24 + 0.3 * len) * easeOut(k);
          g.lineBetween(a.x + Math.cos(ang) * r0, a.y + Math.sin(ang) * r0 * 0.8, a.x + Math.cos(ang) * r1, a.y + Math.sin(ang) * r1 * 0.8);
        }
        g.fillStyle(0xffffff, (1 - k) * 0.8).fillCircle(a.x, a.y, a.s * 0.12 * (1 - k * 0.5));
      },
    });
  }
  beam(t0: number, dur: number, from: number, to: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(from, 'chest'),
          b = c.anchor(to, 'chest');
        if (!a || !b) return;
        const w = ((1 - k) * 18 * c.dpr * a.s) / 100 + 2;
        g.lineStyle(w * 2.4, color, 0.25 * (1 - k));
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(w, color, 0.85 * (1 - k));
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(w * 0.4, 0xffffff, 1 - k);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.fillStyle(color, 0.8 * (1 - k)).fillCircle(b.x, b.y, w * 1.6);
      },
    });
  }
  swirl(t0: number, dur: number, uid: number, color: number, radius: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a) return;
        g.lineStyle(3 * c.dpr, color, (1 - k) * 0.95);
        for (let arm = 0; arm < 3; arm++) {
          g.beginPath();
          for (let i = 0; i <= 18; i++) {
            const q = i / 18,
              ang = arm * 2.094 + q * 5 + k * 6,
              r = radius * a.s * q * easeOut(Math.min(1, k * 1.4));
            const x = a.x + Math.cos(ang) * r,
              y = a.y + Math.sin(ang) * r * 0.58;
            if (i) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
          g.strokePath();
        }
      },
    });
  }
  rift(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'chest');
        if (!a) return;
        const h = a.s * 0.9 * Math.sin((Math.min(1, k * 1.6) * Math.PI) / 2) * (1 - Math.max(0, k - 0.6) / 0.4);
        g.fillStyle(0x0a0618, 0.9 * (1 - k * 0.5)).fillEllipse(a.x, a.y, h * 0.22 + 4, h);
        g.lineStyle(3 * c.dpr, color, 1 - k * 0.7).strokeEllipse(a.x, a.y, h * 0.3 + 6, h * 1.08);
        g.lineStyle(2 * c.dpr, 0xffffff, 0.8 * (1 - k));
        g.lineBetween(a.x - h * 0.55, a.y + h * 0.5, a.x + h * 0.55, a.y - h * 0.5);
      },
    });
  }
  dome(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'chest');
        if (!a) return;
        const r = a.s * 0.62 * (0.7 + 0.3 * easeOut(Math.min(1, k * 2.5)));
        g.fillStyle(color, 0.16 * (1 - k)).fillCircle(a.x, a.y - a.s * 0.1, r);
        g.lineStyle(3 * c.dpr, color, 0.9 * (1 - k * 0.8)).strokeCircle(a.x, a.y - a.s * 0.1, r);
        g.lineStyle(1.5 * c.dpr, 0xffffff, 0.6 * (1 - k)).strokeCircle(a.x, a.y - a.s * 0.1, r * 0.82);
      },
    });
  }
  rise(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a || (c.reduced && k > 0.5)) return;
        for (let i = 0; i < 9; i++) {
          const ph = (i * 0.37) % 1,
            kk = (k + ph * 0.3) % 1,
            x = a.x + (((i * 53) % 100) / 100 - 0.5) * a.s * 0.7,
            y = a.y - kk * a.s * 1.2;
          g.fillStyle(color, (1 - kk) * 0.9).fillCircle(x, y, (2 + (i % 3)) * c.dpr);
        }
        g.lineStyle(2.5 * c.dpr, color, (1 - k) * 0.8).strokeEllipse(a.x, a.y, a.s * 0.9 * easeOut(k), a.s * 0.45 * easeOut(k));
      },
    });
  }
  halo(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a) return;
        const r = a.s * 1.1 * easeOut(k);
        g.lineStyle(3 * c.dpr, color, 1 - k);
        g.strokeEllipse(a.x, a.y, r * 2, r);
        g.lineStyle(2 * c.dpr, 0xffffff, (1 - k) * 0.8);
        g.strokeEllipse(a.x, a.y, r * 1.5, r * 0.75);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * 6.283 + k * 2,
            rr = r * 0.9;
          g.fillStyle(0xffffff, 1 - k).fillCircle(a.x + Math.cos(ang) * rr, a.y + Math.sin(ang) * rr * 0.5, 2.5 * c.dpr);
        }
      },
    });
  }
  shock(t0: number, dur: number, uid: number, color: number, radius: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a) return;
        const r = radius * a.s * easeOut(k);
        g.fillStyle(color, 0.22 * (1 - k)).fillEllipse(a.x, a.y, r * 2, r);
        g.lineStyle(5 * c.dpr * (1 - k), color, 1 - k).strokeEllipse(a.x, a.y, r * 2, r);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * 6.283 + 0.3;
          g.lineStyle(3 * c.dpr * (1 - k), 0xffffff, 0.8 * (1 - k)).lineBetween(
            a.x + Math.cos(ang) * r * 0.5,
            a.y + Math.sin(ang) * r * 0.25,
            a.x + Math.cos(ang) * r * 1.05,
            a.y + Math.sin(ang) * r * 0.58,
          );
        }
      },
    });
  }
  cyclone(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'chest');
        if (!a) return;
        const r = a.s * (0.55 + 0.6 * easeOut(k));
        for (let i = 0; i < 3; i++) {
          const st = k * 9 + i * 2.094;
          g.lineStyle(7 * c.dpr * (1 - k), color, 0.9 * (1 - k));
          g.beginPath();
          g.arc(a.x, a.y, r, st, st + 1.6, false);
          g.strokePath();
        }
        g.lineStyle(2 * c.dpr, 0xffffff, 0.7 * (1 - k)).strokeCircle(a.x, a.y, r * 0.7);
      },
    });
  }
  /** a living thread between two units (bond lines): a bright arc with beads running from the first to the second */
  tether(t0: number, dur: number, from: number, to: number, color: number, flow = 1) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(from, 'chest'),
          b = c.anchor(to, 'chest');
        if (!a || !b) return;
        const fade = Math.min(1, k * 6) * (1 - Math.max(0, k - 0.8) / 0.2),
          mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2 - a.s * 0.45;
        const pt = (q: number) => {
          const u = 1 - q;
          return { x: u * u * a.x + 2 * u * q * mx + q * q * b.x, y: u * u * a.y + 2 * u * q * my + q * q * b.y };
        };
        g.lineStyle(5 * c.dpr, color, 0.18 * fade);
        g.beginPath();
        for (let i = 0; i <= 16; i++) {
          const p = pt(i / 16);
          if (i) g.lineTo(p.x, p.y);
          else g.moveTo(p.x, p.y);
        }
        g.strokePath();
        g.lineStyle(1.8 * c.dpr, 0xffffff, 0.8 * fade);
        g.beginPath();
        for (let i = 0; i <= 16; i++) {
          const p = pt(i / 16);
          if (i) g.lineTo(p.x, p.y);
          else g.moveTo(p.x, p.y);
        }
        g.strokePath();
        for (let i = 0; i < 5; i++) {
          const q = (k * 2.4 * flow + i / 5) % 1,
            p = pt(q);
          g.fillStyle(color, 0.9 * fade).fillCircle(p.x, p.y, 3.2 * c.dpr);
        }
      },
    });
  }
  /** nine curved tails wrapping a unit (fox) */
  tails(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'chest');
        if (!a) return;
        const open = easeOut(Math.min(1, k * 2.2)),
          fade = 1 - Math.max(0, k - 0.65) / 0.35;
        for (let i = 0; i < 9; i++) {
          const base = -Math.PI / 2 + (i - 4) * 0.62 + k * 2.4,
            len = a.s * (0.55 + 0.35 * open);
          g.lineStyle((6 - Math.abs(i - 4) * 0.5) * c.dpr, i % 2 ? color : 0xffffff, 0.55 * fade);
          g.beginPath();
          for (let j = 0; j <= 10; j++) {
            const q = j / 10,
              ang = base + q * 1.5,
              r = len * (0.35 + q * 0.65);
            const x = a.x + Math.cos(ang) * r,
              y = a.y + Math.sin(ang) * r * 0.62;
            if (j) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
          g.strokePath();
        }
      },
    });
  }
  /** a rising column of feathers and light (phoenix) */
  plume(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a) return;
        const fade = 1 - Math.max(0, k - 0.7) / 0.3,
          w = a.s * 0.5 * (0.4 + k * 0.6);
        g.fillStyle(color, 0.18 * fade).fillRect(a.x - w / 2, a.y - a.s * 1.9 * easeOut(k), w, a.s * 1.9 * easeOut(k));
        g.lineStyle(2 * c.dpr, 0xffffff, 0.6 * fade).lineBetween(a.x, a.y, a.x, a.y - a.s * 1.9 * easeOut(k));
        if (!c.reduced)
          for (let i = 0; i < 12; i++) {
            const ph = (i * 0.173 + k * 1.3) % 1,
              x = a.x + Math.sin(i * 2.1 + k * 6) * a.s * 0.45,
              y = a.y - ph * a.s * 1.8;
            g.fillStyle(i % 2 ? color : 0xffffff, (1 - ph) * 0.9 * fade).fillEllipse(x, y, 3.2 * c.dpr, 7 * c.dpr);
          }
      },
    });
  }
  /** a closing rune circle on the floor (guardian) */
  rune(t0: number, dur: number, uid: number, color: number) {
    this.push({
      t0,
      dur,
      add: true,
      draw: (g, k, c) => {
        const a = c.anchor(uid, 'feet');
        if (!a) return;
        const r = a.s * (1.5 - 0.9 * easeOut(Math.min(1, k * 1.6))),
          fade = 1 - Math.max(0, k - 0.75) / 0.25;
        g.lineStyle(3 * c.dpr, color, 0.9 * fade).strokeEllipse(a.x, a.y, r * 2, r);
        g.lineStyle(1.5 * c.dpr, 0xffffff, 0.7 * fade).strokeEllipse(a.x, a.y, r * 1.4, r * 0.7);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * 6.283 + k * 3;
          g.fillStyle(color, 0.9 * fade).fillCircle(a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r * 0.5, 3.4 * c.dpr);
          g.lineStyle(1.2 * c.dpr, color, 0.5 * fade).lineBetween(a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r * 0.5, a.x, a.y);
        }
      },
    });
  }
  /** a lingering ground zone: the area pulses and fades; radius in cells */
  zone(t0: number, dur: number, cellId: number, radius: number, color: number) {
    this.push({
      t0,
      dur: dur + 6,
      add: true,
      draw: (g, k, c) => {
        const a = c.cell(cellId);
        if (!a) return;
        const r = a.s * (0.55 + 0.75 * radius),
          pulse = 0.5 + 0.5 * Math.sin(k * dur * 0.7),
          fade = k > 0.85 ? (1 - k) / 0.15 : 1;
        g.fillStyle(color, (0.12 + 0.08 * pulse) * fade).fillEllipse(a.x, a.y, r * 2, r * 1.04);
        g.lineStyle(3 * c.dpr, color, 0.8 * fade).strokeEllipse(a.x, a.y, r * 2, r * 1.04);
        g.lineStyle(1.5 * c.dpr, 0xffffff, 0.5 * fade).strokeEllipse(a.x, a.y, r * (1.2 + 0.4 * pulse), r * 0.62 * (1.2 + 0.4 * pulse));
        if (!c.reduced)
          for (let i = 0; i < 6; i++) {
            const ph = (i * 0.37 + k * 2) % 1;
            g.fillStyle(color, (1 - ph) * 0.8 * fade).fillCircle(
              a.x + Math.cos(i * 1.7) * r * 0.7 * (0.4 + (i % 3) * 0.3),
              a.y - ph * a.s * 0.5 + Math.sin(i * 1.7) * r * 0.2,
              2 * c.dpr,
            );
          }
      },
    });
  }
}
