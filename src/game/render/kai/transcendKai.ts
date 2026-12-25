/** Pass D3: Stillfire Transcendence, the hidden variant of Kai's earned ultimate. Read-only projection of the sim (kaiTranscendence.ts): every footprint is the locked geometry
 *  (transcendShape) or the event that carried it; nothing here decides a hit. Beats: A gather (0-0.58), B two releases (0.58 / 1.12), C the incision (1.72), D silence (to 2.35). */
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import type { UltAct } from '../../../b22/state';
import { TRANSCEND } from '../../../content/kaiTranscendence';
import { transcendShape } from '../../../sim/kaiTranscendence';
import { FxPool } from '../fxPool';
import { Ink } from './ink';
import { KX, rimFor, RIM_R } from './kaiTex';
import { kaiStyle } from './kaiStyle';
import { drawArea, drawLane, drawRim } from './projView';
import { energyBeam, filaments, hash } from './kaiDraw';

export const TRANS_NAMES = ['stream', 'filament', 'seam', 'lens1', 'lens2', 'emblem'] as const;
export const transKey = (n: string) => `ktr-${n}`,
  transUrl = (n: string) => `/art/fx/kai-trans/${n}.webp`;
const ST = kaiStyle(3),
  [S1, S2] = TRANSCEND.strikes,
  INC = TRANSCEND.incision,
  END = TRANSCEND.dur;
const FALLBACK: Record<string, string> = { stream: KX.flow, filament: KX.bolt, seam: KX.seam, lens1: KX.lens, lens2: KX.fracture };
const rnd = Math.random;

export class KaiTranscend {
  private readonly floor: Ink;
  private readonly front: Ink;
  private readonly pool: FxPool;
  private clock = 0;
  private shake = 0;
  private cut: { ox: number; oy: number; hx: number; hy: number; dx: number; dy: number; len: number; age: number } | null = null;
  private seams: { x: number; y: number; rot: number; w: number; age: number }[] = [];
  constructor(private readonly scene: Phaser.Scene) {
    this.floor = new Ink(scene, 3.46, 40);
    this.front = new Ink(scene, 10.82, 70);
    this.pool = new FxPool(scene, 110);
  }
  private tex(n: string) {
    const k = transKey(n);
    return this.scene.textures.exists(k) ? k : FALLBACK[n];
  }
  takeShake() {
    const s = this.shake;
    this.shake = 0;
    return s;
  }
  private fx(key: string, x: number, y: number, o: Omit<Parameters<FxPool['spawn']>[0], 'key' | 'x' | 'y'>) {
    this.pool.spawn({ key, x, y, blend: 'add', ...o });
  }
  private texW(key: string) {
    return this.scene.textures.exists(key) ? this.scene.textures.get(key).getSourceImage().width : 128;
  }

  onEvent(
    kind: string,
    ev: { x: number; y: number; n?: number; x2?: number; y2?: number },
    s: GameState,
    chestY: number,
    reduced: boolean,
  ) {
    if (kind === 'trans_start') {
      this.cut = null;
      this.seams = [];
      this.fx(KX.glow, ev.x, chestY, { depth: 10.7, life: 0.4, tint: ST.core, s0: 0.9, s1: 0.2, a0: 0.8, a1: 0 }); // the light pulls in, not out
      if (!reduced)
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + rnd() * 0.4,
            r = 26 + rnd() * 34;
          this.fx(KX.shard, ev.x + Math.cos(a) * r, ev.y + 6 + Math.sin(a) * r * 0.45, {
            depth: 9.7,
            life: 0.62,
            blend: 'normal',
            tint: ST.shadow,
            vx: -Math.cos(a) * 14,
            vy: -34 - rnd() * 26,
            rot: a,
            spin: (rnd() - 0.5) * 2,
            s0: 0.3,
            s1: 0.18,
            a0: 0.85,
            a1: 0,
            delay: rnd() * 0.2,
          });
        }
      return;
    }
    if (kind === 'trans_strike') this.strike(ev.x, ev.y, ev.x2 ?? S1.r, ev.n ?? 0, s, reduced);
    if (kind === 'trans_incision' && ev.x2 !== undefined) {
      const L = Math.hypot(ev.x2 - ev.x, (ev.y2 ?? ev.y) - ev.y) || 1,
        dx = (ev.x2 - ev.x) / L,
        dy = ((ev.y2 ?? ev.y) - ev.y) / L,
        off = chestY - s.player.y;
      this.cut = { ox: ev.x, oy: ev.y, hx: ev.x + dx * 22, hy: ev.y + off + dy * 22, dx, dy, len: L, age: 0 };
      const ex = ev.x2,
        ey = ev.y2 ?? ev.y;
      this.fx(KX.glow, this.cut.hx, this.cut.hy, { depth: 11, life: 0.22, tint: ST.core, s0: 1.4, s1: 0.5, a0: 1, a1: 0 });
      this.fx(KX.shock, ex, ey, { depth: 3.6, life: 0.4, tint: ST.hot, s0: 0.25, s1: 0.8, sy: 0.55, a0: 0.9, a1: 0 }); // the wall-contact / endpoint ripple
      this.fx(KX.shock, this.cut.ox, this.cut.oy + 4, { depth: 3.6, life: 0.32, tint: ST.mid, s0: 0.2, s1: 0.6, sy: 0.55, a0: 0.8, a1: 0 });
      if (!reduced)
        for (let i = 0; i < 10; i++) {
          const k = rnd();
          this.fx(KX.shard, ev.x + dx * L * k, ev.y + dy * L * k, {
            depth: 9.8,
            life: 0.55,
            blend: 'normal',
            tint: ST.shadow,
            vx: -dy * (rnd() - 0.5) * 160,
            vy: -60 - rnd() * 60,
            ay: 260,
            rot: rnd() * 6,
            spin: (rnd() - 0.5) * 6,
            s0: 0.32,
            s1: 0.16,
            a0: 0.9,
            a1: 0,
          });
        }
      this.shake = Math.max(this.shake, reduced ? 0 : 0.0075);
    }
    if (kind === 'trans_end') {
      if ((ev.n ?? 0) === 1) {
        this.clear();
        return;
      } // interrupted: nothing lingers
      if (!reduced)
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.4;
          this.fx(KX.wisp, ev.x + Math.cos(a) * 46, chestY + Math.sin(a) * 30, {
            depth: 10.7,
            life: 0.5,
            tint: ST.hot,
            vx: -Math.cos(a) * 80,
            vy: -Math.sin(a) * 50,
            s0: 0.35,
            s1: 0.1,
            a0: 0.8,
            a1: 0,
            delay: i * 0.03,
          });
        }
    }
  }

  /** a release on its true circle. First: a dark lens snaps open to exactly r (ink annulus, silver interior, crisp rim). Second: a shattered star, wider and darker, that leaves a seam. */
  private strike(x: number, y: number, r: number, n: number, s: GameState, reduced: boolean) {
    const rk = rimFor(r),
      rs = r / RIM_R[rk],
      lens = this.tex(n ? 'lens2' : 'lens1'),
      lw = this.texW(lens),
      ls = (r * 2) / lw;
    this.fx(lens, x, y, {
      depth: 3.55,
      life: n ? 0.7 : 0.55,
      blend: 'normal',
      tint: n ? 0x9aa3c0 : 0xffffff,
      s0: ls * 0.25,
      s1: ls,
      sy: 1,
      a0: 0.95,
      a1: 0,
    });
    this.fx(lens, x, y, { depth: 3.58, life: 0.35, tint: ST.hot, s0: ls * 0.3, s1: ls * 1.0, a0: n ? 0.55 : 0.75, a1: 0 });
    this.fx(rk, x, y, { depth: 3.62, life: 0.4, tint: ST.core, s0: rs * 0.35, s1: rs, a0: 1, a1: 0 });
    this.fx(rk, x, y, { depth: 3.6, life: 0.7, tint: ST.mid, s0: rs, s1: rs * 1.02, a0: 0.55, a1: 0, delay: 0.1 });
    this.fx(KX.glow, x, y - 8, {
      depth: 10.7,
      life: 0.24,
      tint: n ? ST.accent : ST.core,
      s0: 0.3,
      s1: (r * 0.9) / 128,
      sy: 0.55,
      a0: 0.8,
      a1: 0,
    });
    if (n) {
      for (let i = 0; i < (reduced ? 2 : 4); i++) {
        const rot = hash(i + this.clock) * Math.PI;
        this.seams.push({ x, y, rot, w: r * (1.3 + 0.4 * hash(i * 7)), age: 0 });
      }
      if (!reduced)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.fx(KX.shard, x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.5, {
            depth: 9.7,
            life: 0.6,
            blend: 'normal',
            tint: ST.shadow,
            vx: Math.cos(a) * 60,
            vy: -50 - rnd() * 40,
            ay: 200,
            rot: a,
            spin: (rnd() - 0.5) * 7,
            s0: 0.38,
            s1: 0.12,
            a0: 0.9,
            a1: 0,
          });
        }
    } else this.seams.push({ x, y, rot: 0.4, w: r * 1.1, age: 0 });
    // the impact accent lands on the fighters actually inside the footprint (presentation only; the sim already resolved them)
    let k = 0;
    for (const e of s.enemies) {
      if (k >= (reduced ? 4 : 10)) break;
      if (e.hp <= 0 || Math.hypot(e.x - x, e.y - y) > r + e.radius) continue;
      k++;
      this.fx(KX.spark, e.x, e.y - 12, { depth: 10.75, life: 0.22, tint: ST.core, s0: 0.9, s1: 0.2, a0: 1, a1: 0, delay: 0.02 * k });
    }
    this.shake = Math.max(this.shake, reduced ? 0 : n ? 0.005 : 0.0035);
  }

  update(s: GameState, a: UltAct | null, step: number, chestY: number, reduced: boolean) {
    this.clock += step;
    this.floor.begin();
    this.front.begin();
    const p = s.player,
      live = a?.variant === 'transcendence' ? a : null;
    if (live) {
      const t = live.t,
        g = transcendShape(live),
        solo = !s.b22.party;
      // the true footprints: the next strike closes, the later ones wait as thin rims; the incision lane is always the locked one
      if (t < S1.at)
        drawArea(
          this.floor,
          { x: g.sx, y: g.sy, r: S1.r },
          { style: ST, clock: this.clock, reduced, prog: t / S1.at, closing: t / S1.at, alpha: 0.5 + 0.35 * (t / S1.at), dark: 0.32 },
        );
      if (t < S2.at) {
        const u = t < S1.at ? 0 : (t - S1.at) / (S2.at - S1.at);
        if (u > 0)
          drawArea(
            this.floor,
            { x: g.sx, y: g.sy, r: S2.r },
            { style: ST, clock: this.clock, reduced, prog: u, closing: u, alpha: 0.45 + 0.4 * u, dark: 0.4 },
          );
        else drawRim(this.floor, { x: g.sx, y: g.sy, r: S2.r }, ST, 0.14, this.clock, undefined, false);
      }
      if (t < INC.at) {
        const u = Math.max(0, (t - S2.at) / (INC.at - S2.at));
        drawLane(
          this.floor,
          { ox: g.ox, oy: g.oy, dx: g.dx, dy: g.dy, len: g.len, maxLen: INC.len, hw: g.hw },
          {
            style: ST,
            clock: this.clock,
            reduced,
            charge: u,
            ready: u > 0.85,
            alpha: 0.18 + 0.6 * u,
            node: { x: p.x + g.dx * 22, y: chestY + g.dy * 22 },
            nodeScale: 0.6 + 0.8 * u,
          },
        );
      }
      // Beat A/B/C gather: a local dim (solo only), energy drawn in along asymmetric strands from his shoulders and spine to the palm, a small silver pressure source
      if (t < INC.at) {
        const hx = p.x + g.dx * 22,
          hy = chestY + g.dy * 22,
          press =
            t < S1.at ? t / S1.at : t < S2.at ? 0.6 + 0.4 * ((t - S1.at) / (S2.at - S1.at)) : 0.7 + 0.3 * ((t - S2.at) / (INC.at - S2.at));
        if (solo && !reduced)
          this.front.size(KX.glow, p.x, p.y - 10, 520, 300, {
            blend: 'normal',
            tint: ST.shadow,
            a: 0.32 * Math.min(1, t / 0.25),
            depth: 3.2,
          });
        const fil = this.tex('filament');
        for (let i = 0; i < (reduced ? 2 : 5); i++) {
          const side = i % 2 ? 1 : -1,
            sx = p.x + side * (10 + 6 * i),
            sy = chestY - 18 + i * 7 + Math.sin(this.clock * 3 + i) * 3,
            d = Math.hypot(hx - sx, hy - sy) || 1;
          this.front.tile(fil, sx, sy, d, 5 + (i % 3), this.clock * 260 + i * 40, {
            rot: Math.atan2(hy - sy, hx - sx),
            tint: i % 2 ? ST.hot : ST.core,
            a: (0.35 + 0.45 * press) * (0.7 + 0.3 * Math.sin(this.clock * 9 + i)),
            depth: 10.84,
          });
        }
        filaments(this.front, hx, hy, 34 * (1 - 0.6 * press), reduced ? 2 : 5, this.clock, ST.hot, 0.3 + 0.5 * press, 10.85, 2.4, 1);
        const pulse = 1 + 0.12 * Math.sin(this.clock * 22);
        this.front.size(KX.glow, hx, hy, (26 + 18 * press) * pulse, (26 + 18 * press) * pulse, {
          tint: ST.core,
          a: 0.65 + 0.3 * press,
          depth: 10.9,
        });
        this.front.size(this.tex('lens1'), hx, hy, 20 + 10 * press, 20 + 10 * press, {
          blend: 'normal',
          tint: 0xffffff,
          a: 0.75,
          depth: 10.88,
          rot: this.clock * 2,
        });
        // before each release the dark lens contracts onto the point (0.14 s)
        for (const k of [S1, S2]) {
          const pre = k.at - t;
          if (pre > 0 && pre < 0.14) {
            const u = 1 - pre / 0.14,
              w = k.r * 2 * (1 - 0.65 * u);
            this.floor.size(this.tex(k === S1 ? 'lens1' : 'lens2'), g.sx, g.sy, w, w, {
              blend: 'normal',
              tint: 0xb0b8d0,
              a: 0.25 + 0.6 * u,
              depth: 3.5,
              rot: -u * 0.6,
            });
          }
        }
      }
    }
    // the faint space seams left by the releases
    for (let i = this.seams.length - 1; i >= 0; i--) {
      const sm = this.seams[i];
      sm.age += step;
      if (sm.age > 0.9) {
        this.seams.splice(i, 1);
        continue;
      }
      const f = 1 - sm.age / 0.9;
      this.floor.size(this.tex('seam'), sm.x, sm.y, sm.w, 14 * f + 2, { rot: sm.rot, blend: 'normal', a: 0.8 * f, depth: 3.52 });
      this.floor.size(KX.edge, sm.x, sm.y, sm.w * 0.9, 3, { rot: sm.rot, tint: ST.hot, a: 0.5 * f, depth: 3.53 });
    }
    // Beat C/D: the incision. A platinum-black stream at its true half-width, braided edges, the cap at the legal endpoint; then it collapses to a hairline and fades.
    if (this.cut) {
      const c = this.cut;
      c.age += step;
      const hold = 0.16,
        life = Math.max(hold + 0.2, END - INC.at);
      if (c.age > life) this.cut = null;
      else {
        const ang = Math.atan2(c.dy, c.dx),
          k = c.age < hold ? 0 : (c.age - hold) / (life - hold),
          w = INC.hw * Math.max(0.03, (1 - k) * (1 - k)),
          env = Math.min(1, c.age / 0.04) * (1 - Math.max(0, k - 0.85) / 0.15);
        const nx = -c.dy,
          ny = c.dx;
        this.floor.tile(this.tex('stream'), c.ox, c.oy, c.len, w * 2.6, -this.clock * 520, {
          rot: ang,
          blend: 'normal',
          a: 0.92 * env,
          depth: 3.5,
        });
        this.floor.tile(KX.film, c.ox, c.oy, c.len, w * 2, 0, { rot: ang, tint: ST.mid, a: 0.25 * env, depth: 3.51 });
        for (const sg of [1, -1])
          this.floor.tile(this.tex('filament'), c.ox + nx * w * sg, c.oy + ny * w * sg, c.len, 10, -this.clock * (sg > 0 ? 340 : 410), {
            rot: ang,
            tint: ST.core,
            a: 0.85 * env,
            depth: 3.54,
          });
        energyBeam(this.front, c.hx, c.hy, ang, c.len, Math.max(3, w * 0.9), {
          style: ST,
          clock: this.clock,
          env: env * (1 - 0.5 * k),
          reduced,
          core: 0.22,
          arcs: reduced ? 0 : 3,
          arcAmp: 0.6,
          seed: 11,
          lobe: 0.25,
          tintBody: ST.deep,
          alpha: 0.7,
        });
        this.front.tile(this.tex('stream'), c.hx, c.hy, c.len, w * 1.6, -this.clock * 700, {
          rot: ang,
          blend: 'normal',
          a: 0.55 * env * (1 - k),
          depth: 10.86,
        });
        this.front.size(KX.glow, c.hx, c.hy, 90 * (1 - 0.5 * k), 90 * (1 - 0.5 * k), { tint: ST.core, a: 0.8 * env, depth: 10.9 });
        this.front.size(KX.glow, c.hx + c.dx * c.len, c.hy + c.dy * c.len, 120 * (1 - 0.6 * k), 90 * (1 - 0.6 * k), {
          tint: ST.hot,
          a: 0.7 * env,
          depth: 10.9,
        });
        this.front.size(this.tex('lens2'), c.ox + c.dx * c.len, c.oy + c.dy * c.len, 70 * (1 - 0.5 * k), 70 * (1 - 0.5 * k), {
          blend: 'normal',
          a: 0.7 * env,
          depth: 3.55,
          rot: this.clock,
        });
        if (k > 0.5)
          this.floor.size(this.tex('seam'), c.ox + (c.dx * c.len) / 2, c.oy + (c.dy * c.len) / 2, c.len, 10 * (1 - k) + 2, {
            rot: ang,
            blend: 'normal',
            a: env,
            depth: 3.56,
          });
      }
    }
    this.pool.update(step);
    this.floor.end();
    this.front.end();
  }
  clear() {
    this.cut = null;
    this.seams = [];
    this.floor.clear();
    this.front.clear();
    this.pool.clear();
  }
  destroy() {
    this.floor.destroy();
    this.front.destroy();
    this.pool.destroy();
  }
}
