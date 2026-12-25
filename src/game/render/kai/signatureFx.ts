import { TAU } from '../../../core/Math';
import type Phaser from 'phaser';
import type { Cast, GameState } from '../../../sim/GameState';
import type { AbilityEvent } from '../../../sim/abilityEvents';
import { SIG } from '../../../content/kaiCombat';
import { FxPool } from '../fxPool';
import { Ink } from './ink';
import { KX, RIM_R, ensureKaiTextures, rimFor } from './kaiTex';
import { kaiStyle, type KaiStyle } from './kaiStyle';
import { bolt, filaments, hash, sphere } from './kaiDraw';

/** Kai's three transformed V signatures, one choreography each, driven only by the signature cast (charge / tier / lunge / contact state) and the real sig_* events.
 *  Solar Vortex: a solar coil, a flare sheath along the lunge, flame streams wrapping into a spiral vortex at the true splash radius.
 *  Thunderstar Breaker: a thunder sphere with orbital comet rings, an afterimage train, a draconic claw strike, a lightning pulse per real pulse, the clap as implosion -> shockwave.
 *  Singularity Palm: a still dark core inside platinum lenses, a space-tear lunge, threads converging on the real pull radius, the release folding into a seam and opening on the true radius. */
const rnd = Math.random;
export class SignatureFx {
  private readonly ink: Ink;
  private readonly floor: Ink;
  private readonly vfx: FxPool;
  private clock = 0;
  private snap = 0;
  private snapTier = 0;
  private castId = 0;
  private hit: { id: number; x: number; y: number; t: number; f: number } | null = null;
  constructor(private readonly scene: Phaser.Scene) {
    ensureKaiTextures(scene);
    this.ink = new Ink(scene, 11.4, 90);
    this.floor = new Ink(scene, 3.7, 30);
    this.vfx = new FxPool(scene, 150);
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
    this.vfx.spawn({ key, x, y, depth: o.depth ?? 11.5, blend: o.blend ?? 'add', ...o });
  }
  private shake(ms: number, k: number, reduced: boolean) {
    if (!reduced) this.scene.cameras.main.shake(ms, k);
  }

  /** called by KaiCombatFx for every new event */
  onEvent(e: AbilityEvent, s: GameState, sc: number, reduced: boolean) {
    const n = e.n ?? 0,
      c = s.cast?.kind === 'signature' ? s.cast : null;
    switch (e.kind) {
      case 'sig_tier':
        this.snap = 1;
        this.snapTier = n;
        break; // the charge ring compresses at each real threshold
      case 'sig_release': {
        const f = (n >> 3) & 3,
          tier = n & 7,
          st = kaiStyle(f),
          tx = e.tx ?? e.x,
          ty = e.ty ?? e.y,
          d = Math.hypot(tx - e.x, ty - e.y),
          a = Math.atan2(ty - e.y, tx - e.x),
          by = -30 * sc;
        if (f === 1) {
          this.fx(KX.streak, e.x, e.y + by, {
            life: 0.28,
            tint: st.mid,
            rot: a,
            ox: 0,
            s0: (d + 50) / 64,
            s1: (d + 50) / 64,
            sy: 3 + tier,
            a0: 0.9,
            a1: 0,
          });
          this.fx(KX.streak, e.x, e.y + by, {
            life: 0.2,
            tint: st.core,
            rot: a,
            ox: 0,
            s0: (d + 40) / 64,
            s1: (d + 40) / 64,
            sy: 1.2,
            a0: 1,
            a1: 0,
          });
        } else if (f === 2) {
          for (let i = 0; i < 3; i++) {
            const u = (i + 1) / 4;
            this.fx(KX.glow, e.x + (tx - e.x) * u, e.y + by + (ty - e.y) * u, {
              life: 0.2 + 0.06 * i,
              tint: st.mid,
              s0: 0.5,
              s1: 0.2,
              a0: 0.7,
              a1: 0,
            });
          }
          this.fx(KX.streak, e.x, e.y + by, {
            life: 0.2,
            tint: st.hot,
            rot: a,
            ox: 0,
            s0: (d + 40) / 64,
            s1: (d + 40) / 64,
            sy: 2,
            a0: 1,
            a1: 0,
          });
        } else {
          this.fx(KX.seam, e.x, e.y + by, {
            life: 0.4,
            tint: st.shadow,
            blend: 'normal',
            rot: a,
            ox: 0,
            s0: (d + 50) / 128,
            s1: (d + 50) / 128,
            sy: 1.6,
            a0: 0.85,
            a1: 0,
          });
          this.fx(KX.seam, e.x, e.y + by, {
            life: 0.3,
            tint: st.hot,
            rot: a,
            ox: 0,
            s0: (d + 50) / 128,
            s1: (d + 50) / 128,
            sy: 0.6,
            a0: 1,
            a1: 0,
          });
        }
        this.shake(80, 0.0016 + 0.0006 * tier, reduced);
        break;
      }
      case 'sig_hit': {
        const f = (n >> 3) & 3,
          tier = n & 7,
          st = kaiStyle(f),
          a = c ? Math.atan2(c.dirY, c.dirX) : 0,
          x = e.x,
          y = e.y - 16 * sc;
        this.hit = { id: c?.id ?? e.id, x: e.x, y: e.y, t: 0, f };
        this.fx(KX.glow, x, y, { life: 0.14, tint: st.core, s0: 0.5, s1: 1.1 + 0.15 * tier, a0: 1, a1: 0, depth: 11.7 });
        this.fx(KX.shock, x, y, { life: 0.2, tint: st.hot, rot: a, s0: 0.05, s1: 0.32, sy: 2.6, a0: 1, a1: 0 }); // pressure crest across the strike
        if (f === 1) {
          for (const sgn of [1, -1])
            this.fx(KX.spiral, x, y, {
              life: 0.5,
              tint: sgn > 0 ? st.mid : st.hot,
              s0: 0.15,
              s1: 0.55 + 0.1 * tier,
              spin: sgn * 9,
              rot: a,
              a0: 0.95,
              a1: 0,
            });
        } else if (f === 2) {
          for (let i = 0; i < 3; i++)
            this.fx(KX.claw, x, y, {
              life: 0.26,
              tint: i === 1 ? st.core : st.hot,
              rot: a + 0.35 + (i - 1) * 0.2,
              s0: 0.8,
              s1: 1.1 + 0.08 * tier,
              a0: 1,
              a1: 0,
              delay: 0.03 * i,
            });
          if (!reduced)
            for (let i = 0; i < 4; i++) {
              const b = a + (i - 1.5) * 0.7;
              this.boltFx(x, y, x + Math.cos(b) * 70, y + Math.sin(b) * 70, st, 0.2);
            }
        } else {
          this.fx(KX.orb, x, y, { life: 0.3, tint: st.shadow, blend: 'normal', s0: 0.15, s1: 0.32, a0: 1, a1: 0.6 });
          this.fx(KX.shock, x, y, { life: 0.26, tint: st.hot, s0: 1.4, s1: 0.1, a0: 0.2, a1: 1 });
        } // compressed point, an inward pulse
        this.shake(110, 0.0025 + 0.0006 * tier, reduced);
        break;
      }
      case 'sig_block': {
        const st = kaiStyle(n),
          a = c ? Math.atan2(c.dirY, c.dirX) : 0;
        this.fx(KX.crescent, e.x - Math.cos(a) * 14, e.y - 16 * sc - Math.sin(a) * 14, {
          life: 0.26,
          tint: 0xb8c0cc,
          rot: a + Math.PI,
          s0: 0.5,
          s1: 0.75,
          a0: 0.9,
          a1: 0,
        });
        this.fx(KX.shock, e.x, e.y - 16 * sc, { life: 0.22, tint: st.deep, s0: 0.1, s1: 0.4, a0: 0.7, a1: 0 });
        this.hit = null;
        this.shake(60, 0.0012, reduced);
        break;
      }
      case 'sig_miss': {
        const st = kaiStyle(n);
        this.fx(KX.glow, e.x, e.y - 12, { life: 0.3, tint: st.deep, s0: 0.5, s1: 0.9, a0: 0.6, a1: 0 });
        for (let i = 0; i < (reduced ? 2 : 6); i++) {
          const a = rnd() * TAU;
          this.fx(KX.spark, e.x, e.y - 12, {
            life: 0.35,
            tint: st.mid,
            vx: Math.cos(a) * 60,
            vy: Math.sin(a) * 40 + 30,
            s0: 0.4,
            s1: 0.1,
            a0: 0.8,
            a1: 0,
          });
        }
        this.hit = null;
        break;
      }
      case 'sig_pulse':
        this.pulse(e, sc, reduced);
        break;
      case 'sig_end':
      case 'sig_cancel':
        if (e.kind === 'sig_end' && this.hit?.f === 3) {
          const st = kaiStyle(3);
          this.fx(KX.seam, this.hit.x, this.hit.y - 16 * sc, {
            life: 0.45,
            tint: st.shadow,
            blend: 'normal',
            s0: 0.9,
            s1: 0.05,
            sy: 1.4,
            a0: 0.8,
            a1: 0,
          });
        }
        this.hit = null;
        break; // the dark seam seals
      default:
        break;
    }
  }
  /** One auto-attack contact (all four forms): brief, directional and small; the finisher beat is a notch stronger. Base: a pressure ring; Flarebound: a short flame tongue; Cometheart: a fang rake with a spark of lightning; Apex: a mirrored crescent cut. */
  auto(e: AbilityEvent, sc: number, reduced: boolean) {
    if (e.tx === undefined) return;
    const n = e.n ?? 0,
      f = (n >> 2) & 3,
      st = kaiStyle(f),
      fin = (n & 32) !== 0,
      ranged = (n & 16) !== 0,
      chain = (n & 128) !== 0,
      step = n & 3;
    const tx = e.tx,
      ty = (e.ty ?? e.y) - 14 * sc,
      fx = e.x,
      fy = e.y,
      a = Math.atan2(ty - fy, tx - fx),
      k = fin ? 1.6 : 1;
    if (n & 256) {
      // Solar Barrage finisher: a flame wave rolls out along the strike line, flames rising one after another
      const ex = e.tx,
        ey = e.ty ?? e.y,
        L = Math.hypot(ex - fx, ey - fy) || 1,
        ang = Math.atan2(ey - fy, ex - fx),
        steps = reduced ? 4 : 8;
      this.fx(KX.streak, fx, fy, {
        life: 0.34,
        tint: st.mid,
        rot: ang,
        ox: 0,
        s0: L / 64,
        s1: L / 64,
        sy: 2.4,
        a0: 0.75,
        a1: 0,
        depth: 3.8,
      });
      for (let i = 1; i <= steps; i++) {
        const u = i / steps,
          px = fx + (ex - fx) * u,
          py = fy + (ey - fy) * u;
        this.fx(KX.flame, px, py, {
          life: 0.32,
          tint: i % 2 ? st.hot : st.mid,
          oy: 0.92,
          s0: 0.18,
          s1: 0.34 + (0.04 * i) / steps,
          sy: 0.9,
          a0: 0.95,
          a1: 0,
          delay: 0.028 * i,
        });
      }
      this.fx(KX.glow, ex, ey - 10 * sc, { life: 0.26, tint: st.core, s0: 0.3, s1: 0.8, a0: 0.9, a1: 0, delay: 0.028 * steps });
      return;
    }
    if (n & 512) {
      // Phantom Strikes echo: a dark double's crescent cuts the far target from nowhere
      const x = e.x,
        y = (e.ty ?? e.y) - 14 * sc,
        flip = step % 2 ? 1 : -1;
      this.fx(KX.glow, x, y, { life: 0.2, tint: st.shadow, blend: 'normal', s0: 0.3, s1: 0.55, a0: 0.55, a1: 0 });
      this.fx(KX.crescent, x, y, {
        life: 0.22,
        tint: st.shadow,
        blend: 'normal',
        rot: flip * 0.9,
        s0: 0.45,
        s1: 0.62,
        sy: flip,
        a0: 0.75,
        a1: 0,
      });
      this.fx(KX.crescent, x, y, { life: 0.18, tint: st.hot, rot: flip * 0.9, s0: 0.42, s1: 0.58, sy: flip, a0: 1, a1: 0, delay: 0.03 });
      return;
    }
    if (chain) {
      this.boltFx(fx, fy - 14 * sc, tx, ty, st, 0.16);
      this.fx(KX.glow, tx, ty, { life: 0.12, tint: st.core, s0: 0.2, s1: 0.45, a0: 0.9, a1: 0 });
      return;
    }
    this.fx(KX.glow, tx, ty, { life: 0.1 * k, tint: st.core, s0: 0.15, s1: 0.32 * k, a0: 0.9, a1: 0, depth: 11.6 });
    if (f === 0) this.fx(KX.rimS, tx, ty, { life: 0.18 * k, tint: st.hot, s0: 0.15, s1: 0.4 * k, a0: 0.9, a1: 0 });
    else if (f === 1) {
      this.fx(KX.flame, tx - Math.cos(a) * 6, ty - Math.sin(a) * 6, {
        life: 0.16 * k,
        tint: st.mid,
        rot: a + Math.PI / 2,
        oy: 0.9,
        s0: 0.2 * k,
        s1: 0.3 * k,
        sy: 0.6,
        a0: 0.95,
        a1: 0,
      });
      if (!reduced)
        for (let i = 0; i < (fin ? 5 : 2); i++)
          this.fx(KX.spark, tx, ty, {
            life: 0.3,
            tint: st.hot,
            vx: Math.cos(a + (rnd() - 0.5) * 1.4) * 160,
            vy: Math.sin(a + (rnd() - 0.5) * 1.4) * 160 - 40,
            ay: 200,
            s0: 0.35,
            s1: 0.1,
            a0: 1,
            a1: 0,
          });
    } else if (f === 2) {
      this.fx(KX.claw, tx, ty, { life: 0.16 * k, tint: st.hot, rot: a + (step % 2 ? 0.4 : -0.4), s0: 0.35 * k, s1: 0.5 * k, a0: 1, a1: 0 });
      if (!reduced && (fin || step % 2)) this.boltFx(tx, ty, tx + Math.cos(a) * 30 * k, ty + Math.sin(a) * 30 * k, st, 0.1);
    } else {
      const flip = step % 2 ? 1 : -1;
      this.fx(KX.crescent, tx, ty, {
        life: 0.16 * k,
        tint: st.hot,
        rot: a + flip * 0.4,
        s0: 0.3 * k,
        s1: 0.42 * k,
        sy: flip,
        a0: 1,
        a1: 0,
      });
      this.fx(KX.crescent, tx - Math.cos(a) * 3, ty - Math.sin(a) * 3, {
        life: 0.2 * k,
        tint: st.shadow,
        blend: 'normal',
        rot: a + flip * 0.4,
        s0: 0.32 * k,
        s1: 0.45 * k,
        sy: flip * 1.1,
        a0: 0.6,
        a1: 0,
      });
    }
    if (fin && !ranged) this.fx(KX.rimM, tx, ty + 14 * sc, { life: 0.3, tint: st.hot, s0: 0.1, s1: 0.4, a0: 0.8, a1: 0, depth: 3.8 });
  }
  private boltFx(x0: number, y0: number, x1: number, y1: number, st: KaiStyle, life: number) {
    let px = x0,
      py = y0;
    const dx = x1 - x0,
      dy = y1 - y0,
      L = Math.hypot(dx, dy) || 1,
      nx = -dy / L,
      ny = dx / L;
    for (let i = 1; i <= 5; i++) {
      const u = i / 5,
        j = i === 5 ? 0 : (rnd() - 0.5) * L * 0.28,
        qx = x0 + dx * u + nx * j,
        qy = y0 + dy * u + ny * j,
        d = Math.hypot(qx - px, qy - py),
        a = Math.atan2(qy - py, qx - px);
      this.fx(KX.bolt, px, py, { life, tint: st.hot, rot: a, ox: 0, s0: d / 64, s1: d / 64, sy: 2.6, a0: 0.45, a1: 0 });
      this.fx(KX.bolt, px, py, { life, tint: st.core, rot: a, ox: 0, s0: d / 64, s1: d / 64, sy: 0.8, a0: 1, a1: 0 });
      px = qx;
      py = qy;
    }
  }
  private pulse(e: AbilityEvent, sc: number, reduced: boolean) {
    const n = e.n ?? 0,
      f = (n >> 3) & 3,
      big = (n & 7) === 1,
      tier = (n >> 5) & 7,
      st = kaiStyle(f),
      x = e.x,
      y = e.y;
    if (f === 1) {
      // Solar Vortex: textured spiral arms with an open centre, the true splash ring, embers curling away
      const R = big ? SIG.flare.bigR : SIG.flare.splashR + SIG.flare.splashGrow * tier;
      this.fx(KX.spiral, x, y - 6, {
        life: big ? 0.7 : 0.5,
        tint: st.mid,
        s0: (R * 0.3) / 122,
        s1: R / 122,
        spin: 7,
        a0: 0.95,
        a1: 0,
        depth: 11.3,
      });
      this.fx(KX.spiral, x, y - 6, {
        life: big ? 0.6 : 0.42,
        tint: st.hot,
        s0: (R * 0.2) / 122,
        s1: (R * 0.8) / 122,
        spin: 10,
        rot: 1,
        a0: 0.9,
        a1: 0,
        depth: 11.35,
      });
      this.fx(KX.spiral, x, y, {
        life: big ? 0.8 : 0.55,
        tint: st.deep,
        blend: 'normal',
        s0: (R * 0.4) / 122,
        s1: (R * 1.0) / 122,
        spin: 6,
        a0: 0.45,
        a1: 0,
        depth: 3.75,
      });
      this.fx(KX.shock, x, y, { life: 0.4, tint: st.hot, s0: 0.15, s1: R / 124, a0: 1, a1: 0.1, depth: 3.8 });
      this.fx(KX.glow, x, y - 10, { life: 0.18, tint: st.core, s0: 0.4, s1: big ? 1.6 : 1.0, a0: 1, a1: 0 });
      if (big)
        for (let i = 0; i < (reduced ? 4 : 10); i++) {
          const a = (i * TAU) / 10;
          this.fx(KX.flame, x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, {
            life: 0.45,
            tint: i % 2 ? st.mid : st.hot,
            oy: 0.95,
            s0: 0.22,
            s1: 0.32,
            sy: 0.75,
            a0: 0.9,
            a1: 0,
            delay: 0.02 * i,
          });
        }
      if (!reduced)
        for (let i = 0; i < 12; i++) {
          const a = rnd() * TAU,
            r = R * (0.3 + 0.5 * rnd());
          this.fx(KX.spark, x + Math.cos(a) * r, y + Math.sin(a) * r, {
            life: 0.7,
            tint: i % 2 ? st.hot : st.accent,
            vx: -Math.sin(a) * 140,
            vy: Math.cos(a) * 140 - 60,
            ay: 120,
            s0: 0.5,
            s1: 0.1,
            a0: 1,
            a1: 0,
            delay: 0.1,
          });
        }
      this.shake(big ? 220 : 100, big ? 0.0048 : 0.0022, reduced);
    } else if (f === 2) {
      // Thunderstar: a lightning ring per pulse, the clap as implosion -> shockwave
      const R = big ? SIG.comet.clapR : SIG.comet.pulseR;
      if (big) {
        this.fx(KX.lens, x, y, { life: 0.12, tint: st.hot, s0: (R * 1.6) / 120, s1: 0.1, a0: 0.4, a1: 1 });
        this.fx(KX.glow, x, y - 10, { life: 0.3, tint: st.core, s0: 0.3, s1: 2.2, a0: 1, a1: 0, delay: 0.1 });
        this.fx(KX.shock, x, y, { life: 0.45, tint: st.hot, s0: 0.1, s1: R / 124, a0: 1, a1: 0.1, delay: 0.1, depth: 3.8 });
        this.fx(KX.fracture, x, y, {
          life: 1.4,
          tint: st.shadow,
          blend: 'normal',
          s0: R / 128,
          s1: R / 128,
          a0: 0.6,
          a1: 0,
          depth: 3.3,
          delay: 0.1,
        });
        this.fx(KX.fracture, x, y, { life: 0.45, tint: st.mid, s0: R / 128, s1: R / 128, a0: 0.7, a1: 0, depth: 3.32, delay: 0.1 });
      } else {
        this.fx(KX.shock, x, y, { life: 0.26, tint: st.mid, s0: 0.2, s1: R / 124, a0: 0.9, a1: 0, depth: 3.8 });
      }
      if (!reduced)
        for (let i = 0; i < (big ? 8 : 3); i++) {
          const a = rnd() * TAU;
          this.boltFx(x, y - 10, x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95, st, big ? 0.24 : 0.14);
        }
      this.shake(big ? 240 : 70, big ? 0.005 : 0.0016, reduced);
    } else {
      // Singularity release: the core folds into a white seam, then opens: concentric lenses, asymmetric fracture petals, the true release ring
      const R = SIG.still.releaseR + SIG.still.releaseGrow * tier,
        yy = y - 16 * sc;
      this.fx(KX.seam, x, yy, { life: 0.12, tint: st.core, s0: 0.6, s1: 1.2, sy: 0.6, a0: 1, a1: 0.6 });
      this.fx(KX.glow, x, yy, { life: 0.22, tint: st.core, s0: 0.3, s1: (R * 0.9) / 64, a0: 0.95, a1: 0, delay: 0.06 });
      for (let i = 0; i < 3; i++)
        this.fx(KX.lens, x, y, {
          life: 0.5,
          tint: i === 1 ? st.mid : st.hot,
          s0: 0.1,
          s1: (R * (0.55 + 0.22 * i)) / 120,
          a0: 0.9,
          a1: 0,
          delay: 0.06 + 0.05 * i,
          depth: 3.8,
        });
      this.fx(KX.shock, x, y, { life: 0.42, tint: st.core, s0: 0.1, s1: R / 124, a0: 1, a1: 0.15, delay: 0.06, depth: 3.82 });
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + hash(e.id + i) * 0.6,
          L = R * (0.45 + 0.45 * hash(e.id * 3 + i));
        this.fx(KX.shard, x, yy, {
          life: 0.36,
          tint: i % 2 ? st.core : st.mid,
          rot: a,
          ox: 0,
          s0: (L * 0.3) / 32,
          s1: L / 32,
          sy: 1.6,
          a0: 1,
          a1: 0,
          delay: 0.06,
        });
      }
      this.fx(KX.fracture, x, y, {
        life: 1.2,
        tint: st.shadow,
        blend: 'normal',
        s0: (R * 0.9) / 128,
        s1: (R * 0.9) / 128,
        a0: 0.55,
        a1: 0,
        depth: 3.3,
        delay: 0.06,
      });
      this.shake(200, 0.0042, reduced);
    }
  }

  update(
    dt: number,
    s: GameState,
    hand: { x: number; y: number } | null,
    hx: number,
    hy: number,
    sc: number,
    reduced: boolean,
    active: boolean,
  ) {
    this.clock += dt;
    this.snap = Math.max(0, this.snap - dt * 5);
    this.ink.begin();
    this.floor.begin();
    const c = s.cast?.kind === 'signature' && active ? s.cast : null;
    if (c && c.id !== this.castId) {
      this.castId = c.id;
      this.snap = 0;
    }
    if (c && !c.released) this.charge(c, hand ?? { x: hx + c.dirX * 14 * sc, y: hy - 34 * sc }, sc, reduced);
    if (c?.released && (c.rt ?? 0) < SIG.lunge[c.form as 1 | 2 | 3]) this.lungeBody(c, hx, hy - 30 * sc, sc);
    if (c?.released && c.pulses === 1 && c.form === 3) this.pullField(c, sc, reduced);
    if (this.hit) {
      this.hit.t += dt;
      if (this.hit.t > 2) this.hit = null;
    }
    this.vfx.update(dt);
    this.ink.end();
    this.floor.end();
  }
  /** the held charge at the palm: per form, sized and densified by the real tier */
  private charge(c: Cast, h: { x: number; y: number }, sc: number, reduced: boolean) {
    const f = c.form,
      st = kaiStyle(f),
      tier = c.tier ?? 0,
      u = Math.min(1, c.t / SIG.stages[2]),
      k = this.clock,
      sn = this.snap,
      top = tier >= 3;
    if (f === 1) {
      // solar coil around the fist; the top tier compresses into a dense corona
      const R = (top ? 22 : 12 + 7 * tier) * sc;
      filaments(this.ink, h.x, h.y, 60 * sc, reduced ? 2 : 5, k, st.hot, 0.8, undefined, 1.6);
      this.ink.size(KX.glow, h.x, h.y, R * 4, R * 4, { tint: st.mid, a: 0.55 + 0.3 * u });
      this.ink.size(KX.spiral, h.x, h.y, R * 2.6, R * 2.6, { rot: k * (6 + 3 * tier), tint: st.mid, a: 0.9 });
      this.ink.size(KX.spiral, h.x, h.y, R * 2.0, R * 2.0, { rot: -k * 8 + 1, tint: st.hot, a: 0.75 });
      this.ink.size(KX.glow, h.x, h.y, R * 1.2, R * 1.2, { tint: st.core, a: 1 });
      if (top)
        this.ink.size(KX.lens, h.x, h.y, R * 2.4 * (1 + 0.06 * Math.sin(k * 30)), R * 2.4 * (1 + 0.06 * Math.sin(k * 30)), {
          tint: st.core,
          a: 0.85,
        });
    } else if (f === 2) {
      // a thunder sphere with tilted orbital comet rings and arcs crawling over it
      const R = (8 + 4 * tier) * sc;
      sphere(this.ink, h.x, h.y, R, k, st, 0.9, undefined, 1, 0, reduced);
      for (let i = 0; i < 2; i++)
        this.ink.size(KX.lens, h.x, h.y, R * (3.4 - 0.4 * tier), R * (3.4 - 0.4 * tier) * (0.28 + 0.1 * i), {
          rot: k * (i ? -2.2 : 1.6) + i,
          tint: i ? st.hot : st.mid,
          a: 0.8,
        });
      if (!reduced)
        for (let i = 0; i < 1 + tier; i++) {
          const b = Math.floor(k * 18) + i * 31,
            a0 = hash(b) * TAU;
          bolt(
            this.ink,
            h.x + Math.cos(a0) * R,
            h.y + Math.sin(a0) * R,
            h.x + Math.cos(a0 + 1.4) * R * 2.2,
            h.y + Math.sin(a0 + 1.4) * R * 2.2,
            b,
            4,
            5,
            1.4,
            st.core,
            0.9,
            undefined,
            st.hot,
          );
        }
    } else {
      // still singularity: a dark compact core inside platinum lens rings; threads flow in; higher tiers compress the rings
      const R = (7 + 2 * tier) * sc,
        ring = (34 - 5 * tier) * sc;
      this.ink.size(KX.disc, h.x, h.y, ring * 2.2, ring * 2.2, { tint: st.shadow, a: 0.55, blend: 'normal' });
      filaments(this.ink, h.x, h.y, 70 * sc, reduced ? 2 : 6, k * 0.8, st.mid, 0.75, undefined, 1.1);
      for (let i = 0; i < 2; i++)
        this.ink.size(KX.lens, h.x, h.y, ring * 2, ring * 2 * (i ? 0.34 : 1), {
          rot: i ? k * 0.7 : -k * 0.4,
          tint: i ? st.hot : st.core,
          a: 0.85,
        });
      this.ink.size(KX.orb, h.x, h.y, R * 2.2, R * 2.2, { tint: st.shadow, a: 1, blend: 'normal' });
      this.ink.size(KX.rimS, h.x, h.y, R * 2.3, R * 2.3, { tint: st.core, a: 0.95 });
    }
    if (sn > 0) {
      const r = (16 + 6 * this.snapTier + 22 * sn) * sc;
      this.ink.size(KX.rimS, h.x, h.y, r * 2, r * 2, { tint: st.hot, a: 0.75 * sn });
    } // tier snap: a ring compresses onto the palm
  }
  /** during the lunge: the energy rides ahead of the palm */
  private lungeBody(c: Cast, x: number, y: number, sc: number) {
    const f = c.form,
      st = kaiStyle(f),
      a = Math.atan2(c.dirY, c.dirX),
      px = x + c.dirX * 20 * sc,
      py = y + c.dirY * 20 * sc;
    this.ink.size(KX.wedge, px, py, 90 * sc, 34 * sc, { rot: a + Math.PI, ox: 0, oy: 0.5, tint: f === 3 ? st.hot : st.mid, a: 0.85 });
    this.ink.size(KX.glow, px, py, 46 * sc, 46 * sc, { tint: st.core, a: 0.95 });
    if (f === 3) this.ink.size(KX.orb, px, py, 14 * sc, 14 * sc, { tint: st.shadow, a: 1, blend: 'normal' });
  }
  /** Singularity Palm between contact and release: the true pull radius as a thin rim, threads and cosmetic motes converging on the struck point, a dark core growing */
  private pullField(c: Cast, sc: number, reduced: boolean) {
    const L = SIG.lunge[3],
      ti = (c.rt ?? 0) - L;
    if (ti < 0 || ti >= SIG.still.releaseAt) return;
    const st = kaiStyle(3),
      tier = c.tier ?? 0,
      R = SIG.still.pullR + SIG.still.pullGrow * tier,
      u = ti / SIG.still.releaseAt,
      x = c.tx,
      y = c.ty,
      yy = y - 16 * sc,
      rk = rimFor(R);
    this.floor.img(rk, x, y, { sx: R / RIM_R[rk], tint: st.mid, a: 0.22 + 0.2 * u });
    this.floor.img(KX.disc, x, y, { sx: R / 128, tint: st.shadow, a: 0.25 + 0.2 * u, blend: 'normal' });
    filaments(this.ink, x, yy, R * 0.9, reduced ? 5 : 16, this.clock * 1.4, st.hot, 1, 11.3, 1.8, 0.75);
    if (!reduced) filaments(this.floor, x, y, R, 8, this.clock * 0.9 + 0.5, st.hot, 0.6, undefined, 1.2, 0.8);
    this.ink.size(KX.lens, x, yy, (70 - 40 * u) * sc, (70 - 40 * u) * sc, { rot: this.clock * 3, tint: st.core, a: 0.9 });
    this.ink.size(KX.orb, x, yy, (10 + 16 * u) * sc, (10 + 16 * u) * sc, { tint: st.shadow, a: 1, blend: 'normal' });
    this.ink.size(KX.rimS, x, yy, (11 + 17 * u) * sc, (11 + 17 * u) * sc, { tint: st.core, a: 1 });
  }
  clear() {
    this.ink.clear();
    this.floor.clear();
    this.vfx.clear();
    this.hit = null;
  }
  destroy() {
    this.ink.destroy();
    this.floor.destroy();
    this.vfx.destroy();
  }
}
