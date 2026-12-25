import Phaser from 'phaser';
import type { Cast, GameState } from '../../sim/GameState';
import { BEAM, SPHERE, ABILITY_FEEL } from '../../content/abilities';
import { beamOrigin, sphereOrigin } from '../../sim/AbilitySystem';
import type { HandAnchor } from '../../assets/kaiAnimation';
import { FxPool } from './fxPool';
import { evolution, tierSparks } from './buildEvolution';
import { Ink } from './kai/ink';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { kaiStyle, type KaiStyle } from './kai/kaiStyle';
import { lanceLane, laneContains, novaCircle } from './kai/projection';
import { drawArea, drawLane, drawNode } from './kai/projView';
import { energyBeam, filaments, petals, sphere } from './kai/kaiDraw';

export const ABILITY_FX_NAMES = ['beam_seg', 'muzzle', 'impact', 'orb', 'streak', 'sphere', 'trail', 'ring', 'flash', 'dome'] as const;
export const abilityFxKey = (n: string) => `abfx-${n}`;
export const abilityFxUrl = (n: string) => `/art/fx/kai-abilities/${n}.png`;

/** Visual hit-pause: FX run at this fraction of real time for a few frames after a connecting pulse or a burst. The simulation is never paused or slowed. */
const HIT_PAUSE = { scale: 0.18, pulse: 0.055, burst: 0.1 };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (u: number) => {
  u = clamp01(u);
  return u * u * (3 - 2 * u);
};
const rnd = Math.random;

/** Base Kai's E (Fracture Lance) and R (Nova Bloom): projection, gather, release, sustain, contact and decay, all read from the cast / sphere shot / blasts and the on-screen hand anchor.
 *  Continuous layers are immediate-mode pooled sprites (Ink); one-shot accents go through a bounded FxPool. The render dt is 0 while paused, so everything freezes with the game. */
export class AbilityFx {
  private readonly front: Ink;
  private readonly floor: Ink;
  private readonly vfx: FxPool;
  private lastEvent = 0;
  private clock = 0;
  private pause = 0;
  private hitCast = 0;
  private pulseN = 0;
  private fireCast = 0;
  private recover: { x: number; y: number; t: number; st: KaiStyle } | null = null;
  /** Debug/QA: last origin the beam / orb used, world px. */
  lastOrigin: { x: number; y: number; src: 'hand' | 'sim' } | null = null;
  constructor(private readonly scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.front = new Ink(scene, 10.6, 120);
    this.floor = new Ink(scene, 3.4, 40);
    this.vfx = new FxPool(scene, 140);
  }
  private fx(
    key: string,
    x: number,
    y: number,
    o: {
      depth?: number;
      life: number;
      tint: number;
      s0?: number;
      s1?: number;
      sy?: number;
      a0?: number;
      a1?: number;
      rot?: number;
      spin?: number;
      vx?: number;
      vy?: number;
      ay?: number;
      delay?: number;
      ox?: number;
      oy?: number;
      blend?: 'add' | 'normal';
      fadeIn?: number;
    },
  ) {
    this.vfx.spawn({ key, x, y, depth: o.depth ?? 11, blend: o.blend ?? 'add', ...o });
  }

  /** Nova Bloom detonation at the real blast (radius from the sim): compact core, rounded layered bloom, plasma petals, a shock front ending on the true radius, sparks and brief ground fractures. */
  private detonate(x: number, y: number, R: number, st: KaiStyle, reduced: boolean, echo: boolean) {
    const f = R / 190,
      k = echo ? 0.6 : 1;
    this.fx(KX.glow, x, y, { depth: 13.2, life: 0.16, tint: st.core, s0: 0.4 * f, s1: 1.6 * f, a0: k, a1: 0 });
    this.fx(KX.orb, x, y, { depth: 13, life: 0.34, tint: st.mid, s0: 0.5 * f, s1: 2.6 * f, a0: 0.95 * k, a1: 0 });
    this.fx(KX.orb, x, y, { depth: 12.95, life: 0.5, tint: st.deep, s0: 0.8 * f, s1: 3.0 * f, a0: 0.55 * k, a1: 0, blend: 'normal' });
    this.fx(KX.shock, x, y, { depth: 12.8, life: 0.32, tint: st.hot, s0: 0.15, s1: R / 124, a0: 1, a1: 0.1 });
    this.fx(KX.shock, x, y, { depth: 12.7, life: 0.5, tint: st.mid, s0: 0.1, s1: (R * 0.82) / 124, a0: 0.6 * k, a1: 0, delay: 0.08 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + rnd() * 0.5;
      this.fx(KX.petal, x + Math.cos(a) * R * 0.12, y + Math.sin(a) * R * 0.12, {
        depth: 13.05,
        life: 0.42,
        tint: i % 2 ? st.hot : st.mid,
        rot: a,
        ox: 0.15,
        oy: 0.5,
        s0: 0.5 * f,
        s1: (R * 0.42) / 64,
        sy: 2.4,
        a0: 0.8 * k,
        a1: 0,
        vx: Math.cos(a) * R * 0.9,
        vy: Math.sin(a) * R * 0.9,
      });
    } // rounded plasma lobes, not spokes
    this.fx(KX.fracture, x, y, {
      depth: 3.3,
      life: 1.4,
      tint: st.shadow,
      blend: 'normal',
      s0: (R * 1.1) / 128,
      s1: (R * 1.15) / 128,
      a0: 0.5,
      a1: 0,
    });
    this.fx(KX.fracture, x, y, {
      depth: 3.32,
      life: 1.1,
      tint: st.mid,
      s0: (R * 1.1) / 128,
      s1: (R * 1.15) / 128,
      a0: 0.55 * k,
      a1: 0,
      fadeIn: 0.05,
    });
    if (reduced) return;
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2,
        sp = R * (1.4 + rnd() * 1.6);
      this.fx(KX.streak, x, y, {
        depth: 13.1,
        life: 0.3 + rnd() * 0.2,
        tint: i % 3 ? st.hot : st.core,
        rot: a,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        s0: 0.9,
        s1: 0.4,
        a0: 1,
        a1: 0,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2,
        r = rnd() * R * 0.7;
      this.fx(KX.spark, x + Math.cos(a) * r, y + Math.sin(a) * r, {
        depth: 13.1,
        life: 0.6 + rnd() * 0.5,
        tint: st.hot,
        vy: -30 - rnd() * 40,
        s0: 0.5 + rnd() * 0.4,
        s1: 0.1,
        a0: 0.9,
        a1: 0,
        delay: 0.1 + rnd() * 0.15,
      });
    }
  }

  update(realDt: number, s: GameState, reduced: boolean, _formVisual: boolean, hand: HandAnchor | null) {
    const cam = this.scene.cameras.main;
    const dt = realDt * (this.pause > 0 ? HIT_PAUSE.scale : 1);
    this.pause = Math.max(0, this.pause - realDt);
    this.clock += dt;
    const c = s.cast;
    const evo = evolution(s);
    this.front.begin();
    this.floor.begin();

    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue;
      this.lastEvent = ev.id;
      if (ev.kind === 'beam_fire' && c?.kind === 'beam') {
        // lock: the charge ring snaps inward, an origin star, a muzzle collar opens; the lane has already become the beam
        if (!reduced) cam.shake(ABILITY_FEEL.beamShake.ms, ABILITY_FEEL.beamShake.intensity);
        const st = kaiStyle(c.form),
          o = hand ? hand.m : ev,
          ang = Math.atan2(c.dirY, c.dirX);
        this.fx(KX.lens, o.x, o.y, { depth: 11.3, life: 0.14, tint: st.hot, s0: 0.42, s1: 0.06, a0: 1, a1: 0.4 });
        this.fx(KX.node, o.x, o.y, { depth: 11.4, life: 0.2, tint: st.core, s0: 0.6, s1: 1.7, a0: 1, a1: 0, rot: ang });
        this.fx(KX.shock, o.x + c.dirX * 8, o.y + c.dirY * 8, {
          depth: 11.3,
          life: 0.22,
          tint: st.hot,
          s0: 0.05,
          s1: 0.32,
          sy: 2.4,
          rot: ang,
          a0: 0.9,
          a1: 0,
        });
        this.hitCast = 0;
        this.pulseN = 0;
        this.fireCast = c.id;
      } else if (ev.kind === 'beam_pulse' && c?.kind === 'beam') {
        // contact only where an enemy actually stands in the lane; repeated pulses are quieter
        const st = kaiStyle(c.form),
          l = lanceLane(s, c);
        this.pulseN++;
        let n = 0;
        if (ev.n)
          for (const e of s.enemies) {
            if (n >= 4 || !laneContains(l, e.x, e.y, e.radius)) continue;
            n++;
            const k = this.pulseN <= 1 ? 1 : 0.45,
              ang = Math.atan2(c.dirY, c.dirX),
              hx = e.x - c.dirX * e.radius * 0.6,
              hy = e.y - 12 - c.dirY * e.radius * 0.6;
            this.fx(KX.glow, hx, hy, { depth: 11.2, life: 0.12, tint: st.core, s0: 0.25, s1: 0.5 * k + 0.1, a0: k, a1: 0 });
            for (const da of [-0.7, 0, 0.7])
              this.fx(KX.petal, hx, hy, {
                depth: 11.2,
                life: 0.16,
                tint: st.hot,
                rot: ang + da + (rnd() - 0.5) * 0.3,
                ox: 0,
                oy: 0.5,
                s0: 0.2,
                s1: 0.5 * k + 0.15,
                sy: 0.6,
                a0: k,
                a1: 0,
              });
            if (!reduced) {
              const m = (this.pulseN <= 1 ? 4 : 1) + tierSparks(evo.e, reduced);
              for (let i = 0; i < m; i++) {
                const a = ang + (rnd() - 0.5) * 1.8,
                  v = 140 + rnd() * 200;
                this.fx(KX.spark, hx, hy, {
                  depth: 11.25,
                  life: 0.22,
                  tint: i % 2 ? st.hot : st.core,
                  vx: Math.cos(a) * v,
                  vy: Math.sin(a) * v,
                  s0: 0.5,
                  s1: 0.1,
                  a0: 1,
                  a1: 0,
                });
              }
            }
          }
        if (n && !this.hitCast && !reduced) {
          this.hitCast = 1;
          this.pause = HIT_PAUSE.pulse;
        }
        if (l.len < l.maxLen - 1 && this.pulseN <= 2) {
          const ex = l.ox + l.dx * l.len,
            ey = l.oy + l.dy * l.len,
            back = Math.atan2(-l.dy, -l.dx);
          for (const da of [-0.9, -0.3, 0.3, 0.9])
            this.fx(KX.petal, ex, ey, {
              depth: 11.1,
              life: 0.2,
              tint: st.mid,
              rot: back + da,
              ox: 0,
              oy: 0.5,
              s0: 0.2,
              s1: 0.45,
              sy: 0.7,
              a0: 0.8,
              a1: 0,
            });
        } // pressure splash on the wall that cut the lane
      } else if (ev.kind === 'sphere_launch' && c?.kind === 'sphere') {
        if (!reduced) cam.shake(ABILITY_FEEL.sphereLaunchShake.ms, ABILITY_FEEL.sphereLaunchShake.intensity);
        const st = kaiStyle(c.form),
          o = hand ? hand.m : ev,
          ang = Math.atan2(c.ty - o.y, c.tx - o.x);
        this.fx(KX.shock, o.x, o.y, { depth: 11.2, life: 0.24, tint: st.hot, s0: 0.08, s1: 0.4, a0: 0.9, a1: 0 });
        for (const da of [-0.5, 0.5])
          this.fx(KX.streak, o.x, o.y, {
            depth: 11.2,
            life: 0.2,
            tint: st.core,
            rot: ang + Math.PI + da,
            vx: Math.cos(ang + Math.PI + da) * 160,
            vy: Math.sin(ang + Math.PI + da) * 160,
            s0: 1.2,
            s1: 0.4,
            a0: 0.9,
            a1: 0,
          });
      } else if (ev.kind === 'sphere_burst') {
        const b = s.blasts.find(q => Math.abs(q.x - ev.x) < 2 && Math.abs(q.y - ev.y) < 2);
        if (!b) continue;
        const echo =
          !!this.lastBurst && Math.hypot(this.lastBurst.x - ev.x, this.lastBurst.y - ev.y) < 2 && this.clock - this.lastBurst.t < 1.3; // the Twin Bloom / Afterglow echo bursts on the same spot
        if (!reduced) {
          cam.shake(ABILITY_FEEL.sphereBurstShake.ms, ABILITY_FEEL.sphereBurstShake.intensity * (echo ? 0.5 : 1));
          this.pause = HIT_PAUSE.burst;
        }
        this.detonate(ev.x, ev.y, b.radius, kaiStyle(b.form), reduced, echo);
        this.lastBurst = { x: ev.x, y: ev.y, t: this.clock };
      }
    }

    // ---- Fracture Lance
    if (c?.kind === 'beam') {
      const st = kaiStyle(c.form),
        simO = beamOrigin(s, c),
        o = hand ? hand.m : simO;
      this.lastOrigin = { x: o.x, y: o.y, src: hand ? 'hand' : 'sim' };
      const ang = Math.atan2(c.dirY, c.dirX),
        front = c.face === 'north' ? 9.5 : 10.6,
        l = lanceLane(s, c);
      if (!c.released) {
        // gather: a compressed blue-white point between the hands, threads drawn inward, a breathing halo; the projection flows forward and follows the live aim
        const u = Math.min(1, c.t / BEAM.charge),
          held = (c.charge ?? 0) > 0,
          ready = u >= 1;
        filaments(this.front, o.x, o.y, 44, reduced ? 2 : 4, this.clock, st.hot, 0.8 * (0.3 + 0.7 * u), front + 0.02, 1.9);
        this.front.size(
          KX.lens,
          o.x,
          o.y,
          (22 + 8 * Math.sin(this.clock * (ready ? 16 : 8))) * (0.5 + 0.5 * u),
          (22 + 8 * Math.sin(this.clock * (ready ? 16 : 8))) * (0.5 + 0.5 * u),
          { tint: st.hot, a: 0.5 + 0.4 * u, depth: front + 0.03 },
        );
        this.front.size(KX.orb, o.x, o.y, 8 + 12 * u, 8 + 12 * u, { tint: st.mid, a: 0.9, depth: front + 0.04 });
        this.front.size(KX.glow, o.x, o.y, 10 + 14 * u, 10 + 14 * u, { tint: st.core, a: 0.95, depth: front + 0.05 });
        drawLane(this.floor, l, { style: st, clock: this.clock, reduced, charge: held ? 1 : u, ready, depth: 3.4, envelope: undefined });
        drawNode(this.front, o.x, o.y, { style: st, clock: this.clock, reduced, charge: u, ready, depth: front + 0.06, nodeScale: 0.7 });
      } else {
        const tf = c.t - BEAM.charge,
          fireEnd = BEAM.fire + s.mods.beamLinger * BEAM.pulseEvery;
        const open = smooth(tf / 0.07),
          close = clamp01((fireEnd - tf) / 0.16),
          env = Math.min(open, close);
        const ex = simO.x + c.dirX * c.len,
          ey = simO.y + c.dirY * c.len,
          len = Math.max(6, (ex - o.x) * c.dirX + (ey - o.y) * c.dirY);
        const pop = 1 + 0.35 * Math.max(0, 1 - tf / 0.12),
          hw = l.hw * pop * (0.55 + 0.45 * env);
        if (env > 0.01) {
          const cut = (1 - smooth(close / 1)) * len,
            sx0 = o.x + c.dirX * cut,
            sy0 = o.y + c.dirY * cut,
            L = len - cut,
            nx = -c.dirY,
            ny = c.dirX; // the ray fills the footprint its projection showed
          this.front.tile(KX.film, sx0, sy0, L, hw * 2, 0, { rot: ang, tint: st.mid, a: 0.55 * env, depth: front - 0.01 });
          if (!reduced)
            this.front.tile(KX.flow, sx0, sy0, L, hw * 1.9, -this.clock * 700, {
              rot: ang,
              tint: st.hot,
              a: 0.45 * env,
              depth: front - 0.01,
            });
          for (const sg of [1, -1])
            this.front.tile(KX.edge, sx0 + nx * hw * sg, sy0 + ny * hw * sg, L, 12, -this.clock * 120, {
              rot: ang,
              tint: st.core,
              a: 0.8 * env,
              depth: front - 0.005,
            });
          energyBeam(this.front, o.x, o.y, ang, len, hw * 1.15, {
            style: st,
            clock: this.clock,
            env,
            reduced,
            depth: front,
            core: 0.42,
            flow: 1000,
            arcs: 3,
            arcAmp: 0.75,
            seed: c.id,
            startCut: 1 - smooth(close / 1),
          });
          this.floor.size(KX.glow, o.x + (c.dirX * len) / 2, o.y + (c.dirY * len) / 2, len * 1.1, hw * 5, {
            rot: ang,
            tint: st.deep,
            a: 0.3 * env,
            depth: 3.36,
          }); // ground light, bounded to the beam
          this.front.size(KX.glow, o.x, o.y, hw * 2, hw * 2, { tint: st.hot, a: 0.6 * env, depth: front + 0.1 }); // muzzle (small: the hands stay readable)
          this.front.size(KX.lens, o.x + c.dirX * 6, o.y + c.dirY * 6, hw * 0.5, hw * 2.6, {
            rot: ang,
            tint: st.core,
            a: 0.85 * env,
            depth: front + 0.11,
          }); // collar seen edge-on
          this.front.size(KX.node, o.x, o.y, hw * 1.5, hw * 1.5, {
            rot: ang + this.clock * 3,
            tint: st.core,
            a: 0.6 * env,
            depth: front + 0.12,
          });
          this.front.size(KX.glow, o.x + c.dirX * len, o.y + c.dirY * len, hw * 2.6, hw * 2.6, {
            tint: st.hot,
            a: 0.75 * env,
            depth: front + 0.1,
          }); // end cap
          if (!reduced)
            petals(
              this.front,
              KX.petal,
              o.x + c.dirX * len,
              o.y + c.dirY * len,
              3,
              0,
              hw * 1.2,
              hw * 0.7,
              ang - 0.6 + Math.sin(this.clock * 30) * 0.1,
              st.hot,
              0.45 * env,
              front + 0.1,
            );
        } else if (c.id === this.fireCast) this.recover = { x: o.x, y: o.y, t: 0, st };
      }
    } else this.lastOrigin = null;
    if (this.recover && c?.kind !== 'sphere') {
      const r = this.recover;
      r.t += dt;
      const a = 1 - r.t / 0.35;
      if (a <= 0) this.recover = null;
      else if (hand) this.front.size(KX.glow, hand.m.x, hand.m.y, 22, 22, { tint: r.st.hot, a: 0.6 * a });
    } // residual hand light over the recovery

    // ---- Nova Bloom
    const cs = c?.kind === 'sphere' && !c.released ? c : null,
      sh = s.sphere;
    if (cs) {
      const st = kaiStyle(cs.form),
        so = sphereOrigin(s, cs),
        o = hand ? hand.m : so;
      this.lastOrigin = { x: o.x, y: o.y, src: hand ? 'hand' : 'sim' };
      const u = Math.min(1, cs.t / SPHERE.gather),
        R = 4 + 22 * smooth(u);
      filaments(this.front, o.x, o.y, 70, reduced ? 3 : 6, this.clock, st.hot, 0.85 * (0.3 + 0.7 * u), 12.1, 1.4, 0.8);
      sphere(this.front, o.x, o.y, R, this.clock, st, 0.55 + 0.45 * u, 12, 1, 0, reduced);
      this.gatherMarker(s, cs, st, u, reduced);
    }
    if (sh) {
      const st = kaiStyle(sh.form),
        u = Math.min(1, sh.t / SPHERE.flight);
      const at = (q: number) => {
        const v = Math.min(1, q),
          w = v * v * (3 - 2 * v * 0.8);
        return { x: sh.x0 + (sh.x1 - sh.x0) * w, y: sh.y0 + (sh.y1 - sh.y0) * w - Math.sin(v * Math.PI) * 38 };
      };
      const { x, y } = at(u),
        nx2 = at(u + 0.03),
        ang = Math.atan2(nx2.y - y, nx2.x - x) || Math.atan2(sh.y1 - sh.y0, sh.x1 - sh.x0);
      this.front.size(KX.wedge, x, y, 110, 34, { rot: ang + Math.PI, ox: 0, oy: 0.5, tint: st.mid, a: 0.8, depth: 11.9 }); // comet wake: narrow head, fading tail
      this.front.size(KX.flow, x, y, 90, 18, { rot: ang + Math.PI, ox: 0, oy: 0.5, tint: st.hot, a: 0.55, depth: 11.95 });
      sphere(this.front, x, y, 26, this.clock, st, 1, 12, 1 + 0.18 * Math.sin(u * Math.PI), ang, reduced);
      const C = novaCircle(s, sh.x1, sh.y1, sh.form);
      drawArea(this.floor, C, { style: st, clock: this.clock, reduced, prog: 0.5 + 0.5 * u, closing: u, depth: 3.4 });
    }
    this.vfx.update(dt);
    this.front.end();
    this.floor.end();
  }
  private lastBurst: { x: number; y: number; t: number } | null = null;
  /** while the sphere gathers, the landing point is already chosen: the visible centre and a faint true rim, no fill; the full projection appears once it is thrown */
  private gatherMarker(s: GameState, cs: Cast, st: KaiStyle, u: number, reduced: boolean) {
    drawArea(this.floor, novaCircle(s, cs.tx, cs.ty, cs.form), {
      style: st,
      clock: this.clock,
      reduced,
      prog: u * 0.5,
      alpha: 0.35 + 0.25 * u,
      dark: 0,
      accents: false,
      depth: 3.4,
    });
  }
  destroy() {
    this.front.destroy();
    this.floor.destroy();
    this.vfx.destroy();
  }
}
