/** Pass B: Celestial Dragonbreaker, Kai's earned R, in the palette of the form he cast it in.
 *  Read-only projection of the sim (UltimateSystem): three strikes on the locked point at 0.5 / 0.9 / 1.3 s with radii 110 / 150 / 190, then at 1.7 s a cannon
 *  from Kai's position along the locked direction, 720 long and 120 wide (not wall-clipped). Every footprint drawn here is that geometry; nothing decides a hit. */
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { FxPool } from '../fxPool';
import { Ink } from './ink';
import { KX, ensureKaiTextures, rimFor, RIM_R } from './kaiTex';
import { kaiStyle, type KaiStyle } from './kaiStyle';
import { drawArea, drawLane, drawRim } from './projView';
import { DRAGONBREAKER } from './projection';
import { energyBeam, filaments } from './kaiDraw';
import { KaiTranscend } from './transcendKai';

const { strikeT: STRIKE_T, strikeR: STRIKE_R, cannonT: CANNON_T, len: CANNON_LEN, hw: CANNON_HW } = DRAGONBREAKER,
  FIRE = 0.42,
  RETRACT = 0.22;
const rnd = Math.random;

export class KaiUlt {
  private readonly floor: Ink;
  private readonly front: Ink;
  private readonly pool: FxPool;
  private form = 0;
  private clock = 0;
  private shake = 0;
  private shot: { x: number; y: number; hx: number; hy: number; dx: number; dy: number; age: number } | null = null;
  private readonly trans: KaiTranscend;
  constructor(scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.trans = new KaiTranscend(scene);
    this.floor = new Ink(scene, 3.45, 40);
    this.front = new Ink(scene, 10.8, 60);
    this.pool = new FxPool(scene, 90);
  }
  takeShake() {
    const s = Math.max(this.shake, this.trans.takeShake());
    this.shake = 0;
    return s;
  }

  private fx(key: string, x: number, y: number, o: Omit<Parameters<FxPool['spawn']>[0], 'key' | 'x' | 'y'>) {
    this.pool.spawn({ key, x, y, blend: 'add', ...o });
  }

  /** b22 events: the area event of each strike carries its radius (n), the line event of the cannon its endpoints; the release events (n = index) are ignored. */
  onEvent(
    kind: string,
    ev: { x: number; y: number; n?: number; x2?: number; y2?: number },
    s: GameState,
    chestY: number,
    reduced: boolean,
  ) {
    if (kind.startsWith('trans_')) {
      this.trans.onEvent(kind, ev, s, chestY, reduced);
      return;
    } // Pass D3: Stillfire Transcendence has its own presenter
    if (kind === 'ult_start') {
      this.form = s.player.form;
      this.shot = null;
      const st = kaiStyle(this.form);
      this.fx(KX.rimM, ev.x, ev.y + 4, { depth: 3.6, life: 0.45, tint: st.hot, s0: 0.2, s1: 0.75, a0: 0.55, a1: 0 });
      this.fx(KX.glow, ev.x, chestY, { depth: 10.7, life: 0.35, tint: st.hot, s0: 0.3, s1: 0.9, a0: 0.8, a1: 0 });
      return;
    }
    const st = kaiStyle(this.form);
    if (kind === 'ult_strike' && (ev.n ?? 0) >= 30)
      this.strike(ev.x, ev.y, ev.n!, (STRIKE_R as readonly number[]).indexOf(ev.n!), st, reduced);
    if (kind === 'ult_cannon' && ev.x2 !== undefined) {
      const L = Math.hypot(ev.x2 - ev.x, (ev.y2 ?? ev.y) - ev.y) || 1,
        dx = (ev.x2 - ev.x) / L,
        dy = ((ev.y2 ?? ev.y) - ev.y) / L,
        off = chestY - s.player.y;
      this.shot = { x: ev.x, y: ev.y, hx: ev.x + dx * 22, hy: ev.y + off + dy * 22, dx, dy, age: 0 };
      this.fx(KX.glow, this.shot.hx, this.shot.hy, { depth: 11, life: 0.3, tint: st.core, s0: 0.4, s1: 1.1, a0: 0.9, a1: 0 });
      this.fx(KX.lens, this.shot.hx, this.shot.hy, {
        depth: 11.05,
        life: 0.2,
        tint: st.core,
        rot: Math.atan2(dy, dx) + Math.PI / 2,
        s0: 0.05,
        s1: 0.32,
        sy: 0.45,
        a0: 0.9,
        a1: 0,
      });
      this.shake = Math.max(this.shake, reduced ? 0 : 0.006);
    }
  }

  /** one strike on the true circle: a fang falling from the sky onto the centre, the rim snapping out to the radius, claw cuts and the form's own accent */
  private strike(x: number, y: number, r: number, n: number, st: KaiStyle, reduced: boolean) {
    const big = Math.max(0, n),
      rk = rimFor(r),
      rs = r / RIM_R[rk];
    this.fx(rk, x, y, { depth: 3.6, life: 0.5, tint: st.hot, s0: rs * 0.55, s1: rs, a0: 0.95, a1: 0 });
    this.fx(rk, x, y, { depth: 3.62, life: 0.75, tint: st.mid, s0: rs, s1: rs * 1.04, a0: 0.5, a1: 0, delay: 0.12 });
    this.fx(KX.disc, x, y, { depth: 3.4, life: 0.55, tint: st.mid, s0: (r * 2) / 256, s1: (r * 2) / 256, a0: 0.5, a1: 0 });
    this.fx(KX.streak, x, y - 6, {
      depth: 10.75,
      life: 0.2,
      tint: st.core,
      rot: -Math.PI / 2,
      ox: 0,
      s0: (180 + 40 * big) / 128,
      s1: (60 + 20 * big) / 128,
      sy: 1.6 + 0.4 * big,
      a0: 1,
      a1: 0,
    });
    this.fx(KX.glow, x, y - 10, { depth: 10.7, life: 0.3, tint: st.hot, s0: 0.4, s1: (r * 1.1) / 128, sy: 0.6, a0: 0.75, a1: 0 });
    for (let i = 0; i < 3; i++) {
      const rot = -0.9 + i * 0.6 + big * 0.3;
      this.fx(KX.claw, x + (i - 1) * r * 0.22, y - 14, {
        depth: 10.76,
        life: 0.26,
        tint: i === 1 ? st.core : st.hot,
        rot,
        s0: (r * 0.7) / 128,
        s1: (r * 0.95) / 128,
        a0: 0.9,
        a1: 0,
        delay: i * 0.03,
      });
    }
    if (this.form === 1)
      for (let i = 0; i < (reduced ? 4 : 8 + 2 * big); i++) {
        const a = (i / (8 + 2 * big)) * Math.PI * 2;
        this.fx(KX.flame, x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, {
          depth: Math.sin(a) > 0 ? 10.6 : 4.2,
          life: 0.45,
          tint: i % 2 ? st.hot : st.mid,
          oy: 0.9,
          s0: 0.25,
          s1: 0.5 + 0.08 * big,
          a0: 0.9,
          a1: 0,
          delay: 0.04 + (i % 3) * 0.03,
        });
      }
    else if (this.form === 2)
      for (let i = 0; i < (reduced ? 2 : 4 + big); i++) {
        const a = rnd() * Math.PI * 2,
          rr = r * (0.3 + 0.6 * rnd());
        this.fx(KX.bolt, x + Math.cos(a) * rr, y + Math.sin(a) * rr - 70, {
          depth: 10.7,
          life: 0.16,
          tint: st.core,
          rot: Math.PI / 2 + (rnd() - 0.5) * 0.3,
          s0: 140 / 128,
          s1: 140 / 128,
          sy: 1.4,
          a0: 1,
          a1: 0,
          delay: rnd() * 0.12,
        });
      }
    else if (this.form === 3)
      for (let i = 0; i < 2; i++) {
        const flip = i ? 1 : -1;
        this.fx(KX.crescent, x, y - 10, {
          depth: 10.72,
          life: 0.3,
          blend: 'normal',
          tint: st.shadow,
          rot: flip * 0.5,
          sy: flip * 1.1,
          s0: (r * 1.1) / 128,
          s1: (r * 1.3) / 128,
          a0: 0.6,
          a1: 0,
        });
        this.fx(KX.crescent, x, y - 10, {
          depth: 10.74,
          life: 0.26,
          tint: st.core,
          rot: flip * 0.5,
          sy: flip,
          s0: (r * 1.0) / 128,
          s1: (r * 1.25) / 128,
          a0: 1,
          a1: 0,
        });
      }
    else
      for (let i = 0; i < (reduced ? 3 : 6 + big * 2); i++) {
        const a = rnd() * Math.PI * 2;
        this.fx(KX.spark, x, y - 10, {
          depth: 10.7,
          life: 0.4,
          tint: st.core,
          vx: Math.cos(a) * r * 1.6,
          vy: Math.sin(a) * r,
          s0: 0.5,
          s1: 0.1,
          a0: 1,
          a1: 0,
        });
      }
    if (!reduced)
      for (let i = 0; i < 4 + 2 * big; i++) {
        const a = rnd() * Math.PI * 2;
        this.fx(KX.shard, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.25, {
          depth: 10.6,
          life: 0.5,
          blend: 'normal',
          tint: st.shadow,
          vx: Math.cos(a) * 120,
          vy: -80 - rnd() * 80,
          ay: 420,
          rot: a,
          spin: (rnd() - 0.5) * 8,
          s0: 0.35,
          s1: 0.2,
          a0: 0.8,
          a1: 0,
        });
      }
    this.shake = Math.max(this.shake, reduced ? 0 : [0.003, 0.004, 0.0055][Math.max(0, Math.min(2, n))]);
  }

  /** a = the live ultimate (null once it ends); the shot outlives it while it retracts */
  update(s: GameState, a: NonNullable<GameState['b22']['ult']['act']> | null, step: number, chestY: number, reduced: boolean) {
    this.trans.update(s, a, step, chestY, reduced);
    if (a?.variant === 'transcendence') a = null;
    this.clock += step;
    this.floor.begin();
    this.front.begin();
    const st = kaiStyle(this.form),
      p = s.player;
    if (a) {
      const t = a.t;
      // strikes: the next one closes on its true circle; the ones after it wait as thin rims
      const next = STRIKE_T.findIndex(v => t < v);
      if (next >= 0)
        for (let i = next; i < 3; i++) {
          const c = { x: a.tx, y: a.ty, r: STRIKE_R[i] };
          if (i === next) {
            const from = i ? STRIKE_T[i - 1] : 0,
              u = Math.max(0, Math.min(1, (t - from) / (STRIKE_T[i] - from)));
            drawArea(this.floor, c, { style: st, clock: this.clock, reduced, prog: u, closing: u, alpha: 0.55 + 0.35 * u, dark: 0.22 });
          } else drawRim(this.floor, c, st, 0.12, this.clock, undefined, false);
        }
      // the gathered power at Kai while the strikes land, then the cannon lane: the true 120-wide, 720-long line from his feet along the locked direction
      if (t < CANNON_T)
        filaments(this.front, p.x, chestY, 40, reduced ? 2 : 5, this.clock, st.hot, 0.35 + 0.4 * Math.min(1, t / CANNON_T), 10.8, 1.8, 1);
      if (t > 1.2 && t < CANNON_T) {
        const u = (t - 1.2) / (CANNON_T - 1.2);
        drawLane(
          this.floor,
          { ox: p.x, oy: p.y, dx: a.dirX, dy: a.dirY, len: CANNON_LEN, maxLen: CANNON_LEN, hw: CANNON_HW },
          {
            style: st,
            clock: this.clock,
            reduced,
            charge: u,
            ready: u > 0.85,
            alpha: 0.35 + 0.55 * u,
            node: { x: p.x + a.dirX * 22, y: chestY + a.dirY * 22 },
            nodeScale: 1 + u,
          },
        );
      }
    }
    if (this.shot) {
      const sh = this.shot;
      sh.age += step;
      const ang = Math.atan2(sh.dy, sh.dx);
      if (sh.age > FIRE + RETRACT) this.shot = null;
      else {
        const cut = sh.age > FIRE ? (sh.age - FIRE) / RETRACT : 0,
          env = Math.min(1, sh.age / 0.05) * (1 - cut * 0.4);
        energyBeam(this.front, sh.hx, sh.hy, ang, CANNON_LEN, CANNON_HW, {
          style: st,
          clock: this.clock,
          env,
          reduced,
          core: 0.32,
          arcs: 4,
          arcAmp: 0.8,
          seed: 7,
          lobe: 0.35,
          startCut: cut,
        });
        const nx = -sh.dy,
          ny = sh.dx;
        for (const sg of [1, -1])
          this.floor.tile(KX.edge, sh.x + nx * CANNON_HW * sg, sh.y + ny * CANNON_HW * sg, CANNON_LEN, 12, -this.clock * 300, {
            rot: ang,
            tint: st.hot,
            a: 0.75 * (1 - cut),
            depth: 3.5,
          });
        this.floor.tile(KX.film, sh.x, sh.y, CANNON_LEN, CANNON_HW * 2, 0, { rot: ang, tint: st.mid, a: 0.3 * (1 - cut), depth: 3.48 });
        this.front.size(KX.glow, sh.hx, sh.hy, 110, 110, { tint: st.hot, a: 0.8 * (1 - cut), depth: 10.9 });
        this.front.size(KX.glow, sh.hx + sh.dx * CANNON_LEN, sh.hy + sh.dy * CANNON_LEN, 150, 110, {
          tint: st.hot,
          a: 0.65 * (1 - cut),
          depth: 10.9,
        });
      }
    }
    this.pool.update(step);
    this.floor.end();
    this.front.end();
  }
  clear() {
    this.trans.clear();
    this.shot = null;
    this.floor.begin();
    this.front.begin();
    this.floor.end();
    this.front.end();
    this.pool.clear();
  }
  destroy() {
    this.trans.destroy();
    this.floor.destroy();
    this.front.destroy();
    this.pool.destroy();
  }
}
