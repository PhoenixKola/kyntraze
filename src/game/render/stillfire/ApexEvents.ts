import { rnd, ST } from './shared';
import type { GameState } from '../../../sim/GameState';
import { CHAIN, STRIKES } from '../../../content/kaiKit';
import { beamOrigin } from '../../../sim/bodyPoints';
import { riftFireTime } from '../../../sim/ApexSystem';
import { KX } from '../kai/kaiTex';
import { reversalSense, riftLane } from '../kai/projection';
import { hash } from '../kai/kaiDraw';
import { transKey } from '../kai/transcendKai';
import type { ApexFx, ApexCtx } from '../stillfireFx';

/** What each ability of Kai's third form looks like when it happens. */
export class ApexEvents {
  constructor(private readonly apex: ApexFx) {}

  /** a cut across a point: dark leading edge, bright silver tip, mirrored by beat parity (never a random rotation, never an X) */
  private cut(x: number, y: number, ang: number, size: number, beat: number, life = 0.26) {
    const flip = beat % 2 ? 1 : -1,
      rot = ang + flip * 0.42,
      s = size / 128;
    this.apex.fx(KX.crescent, x - Math.cos(ang) * 4, y - Math.sin(ang) * 4, {
      depth: 11.25,
      life: life * 1.2,
      blend: 'normal',
      tint: ST.shadow,
      rot,
      s0: s * 0.9,
      s1: s * 1.12,
      sy: flip * 1.15,
      a0: 0.75,
      a1: 0,
    });
    this.apex.fx(KX.crescent, x, y, { depth: 11.3, life, tint: ST.hot, rot, s0: s * 0.8, s1: s * 1.1, sy: flip, a0: 1, a1: 0 });
    this.apex.fx(KX.crescent, x, y, {
      depth: 11.32,
      life: life * 0.6,
      tint: ST.core,
      rot,
      s0: s * 0.7,
      s1: s * 0.95,
      sy: flip * 0.55,
      a0: 1,
      a1: 0,
    });
  }

  onEvent(ev: GameState['abilityEvents'][number], c: ApexCtx, k: number, bodyY: number, offY: number) {
    const s = c.state,
      reduced = c.reduced,
      hero = c.hero,
      n = ev.n ?? 0;
    switch (ev.kind) {
      case 'form3_start':
        this.apex.tierSeen = 0;
        break;
      case 'form3_commit': {
        // a cold pulse passes around the body and a traveling edge runs up the silhouette; the sprite is never painted white
        this.apex.rim(ev.x, c.y, 20, 110, 0.8, ST.mid, 0.32); // the camera is pushed in here: a faint pulse, not a hard white hoop
        {
          // the Apex signature: a void slit tears open behind Kai (ink edge, silver seam), mirrored cuts flank him, a short lens at the chest
          const H = 210 * k,
            v = -Math.PI / 2;
          this.apex.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.5,
            life: 0.75,
            blend: 'normal',
            tint: ST.shadow,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: H / 128,
            sy: 3.2,
            a0: 0.85,
            a1: 0,
          });
          this.apex.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.52,
            life: 0.6,
            tint: ST.mid,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: H / 128,
            sy: 1.4,
            a0: 0.9,
            a1: 0,
          });
          this.apex.fx(KX.seam, ev.x, c.y + 4, {
            depth: 9.54,
            life: 0.45,
            tint: ST.core,
            rot: v,
            ox: 0,
            s0: (H * 0.3) / 128,
            s1: (H * 0.95) / 128,
            sy: 0.45,
            a0: 1,
            a1: 0,
          });
          this.cut(ev.x - 34 * k, bodyY, -Math.PI / 2 - 0.25, 120 * k, 0, 0.42);
          this.cut(ev.x + 34 * k, bodyY, -Math.PI / 2 + 0.25, 120 * k, 1, 0.42);
          this.apex.fx(KX.lens, ev.x, bodyY - 6 * k, {
            depth: 11.4,
            life: 0.22,
            tint: ST.core,
            s0: 0.05,
            s1: 0.32 * k,
            sy: 0.5,
            a0: 0.9,
            a1: 0,
          });
          this.apex.fx(KX.glow, ev.x, bodyY, {
            depth: 9.45,
            life: 0.9,
            blend: 'normal',
            tint: ST.shadow,
            s0: 1.6 * k,
            s1: 2.4 * k,
            sy: 1.4,
            a0: 0.45,
            a1: 0,
          });
          if (!reduced) this.apex.floatRocks(ev.x, c.y, 5, 90 * k, 2);
        }
        this.apex.fx(KX.seam, ev.x, c.y, {
          depth: 10.9,
          life: 0.5,
          tint: ST.core,
          rot: -Math.PI / 2,
          ox: 0,
          s0: 0.1,
          s1: (90 * k) / 128,
          sy: 0.5,
          a0: 1,
          a1: 0,
        });
        for (let i = 0; i < (reduced ? 4 : 10); i++)
          this.apex.fx(KX.spark, ev.x + (rnd() - 0.5) * 40 * k, bodyY + (rnd() - 0.5) * 60 * k, {
            life: 0.9,
            tint: ST.core,
            vx: (rnd() - 0.5) * 70,
            vy: -20 - rnd() * 50,
            s0: 0.5,
            s1: 0.1,
            a0: 1,
            a1: 0,
          });
        break;
      }
      case 'form3_break':
        {
          const seam = this.apex.scene.textures.exists(transKey('seam')) ? transKey('seam') : KX.seam;
          for (const sg of [-1, 1]) {
            this.apex.fx(seam, ev.x, bodyY - 6 * k, {
              depth: 9.4,
              life: 0.7,
              blend: 'normal',
              rot: -Math.PI / 2,
              vx: sg * 70 * k,
              s0: (200 * k) / 512,
              s1: (230 * k) / 512,
              sy: 0.9,
              a0: 0.9,
              a1: 0,
            });
            this.apex.fx(KX.edge, ev.x, bodyY - 6 * k, {
              depth: 9.42,
              life: 0.45,
              tint: ST.core,
              rot: -Math.PI / 2,
              vx: sg * 110 * k,
              s0: (180 * k) / 128,
              s1: (220 * k) / 128,
              sy: 0.5,
              a0: 0.9,
              a1: 0,
            });
          }
        } // Pass D5: the space split parts and displaces the light
        this.apex.rim(ev.x, c.y, 30, 220, 1.0, ST.deep, 0.3);
        this.apex.fx(KX.fracture, ev.x, c.y, { depth: 3.3, life: 1.6, blend: 'normal', tint: ST.shadow, s0: 1.2, s1: 1.3, a0: 0.5, a1: 0 });
        this.apex.floatRocks(ev.x, c.y, reduced ? 3 : 8, 120, 2.4);
        if (!reduced) this.apex.scene.cameras.main.shake(90, 0.0012);
        break;
      case 'rift_fire': {
        const cast = s.cast;
        if (cast?.kind !== 'rift') break;
        const chain = n >= 3,
          tier = chain ? n - 3 : n,
          l = riftLane(s, cast),
          o = beamOrigin(s, cast);
        const fire = chain ? CHAIN.pulses * CHAIN.pulseEvery + 0.06 : riftFireTime(s, tier);
        for (const b of this.apex.beams) b.close = Math.min(b.close, b.age); // the previous beam decays as the new one fires
        this.apex.beams.push({
          id: ev.id,
          cast: cast.id,
          chain,
          ox: o.x,
          oy: o.y,
          dx: cast.dirX,
          dy: cast.dirY,
          len: cast.len,
          hw: l.hw * (chain ? 0.9 : 1),
          age: 0,
          fire,
          close: fire,
          hop: cast.chain?.hop ?? 0,
        });
        if (this.apex.beams.length > 3) this.apex.beams.shift();
        const h = c.hand?.m ?? { x: o.x, y: o.y + offY },
          ang = Math.atan2(cast.dirY, cast.dirX);
        this.apex.fx(KX.lens, h.x, h.y, { depth: 11.4, life: 0.14, tint: ST.core, rot: ang, s0: 0.04, s1: 0.14, sy: 2.6, a0: 0.9, a1: 0 }); // the rift opens edge-on from the palm
        this.apex.fx(KX.glow, h.x, h.y, { depth: 11.35, life: 0.16, tint: ST.hot, s0: 0.2, s1: 0.5 + 0.1 * tier, a0: 0.9, a1: 0 });
        break;
      }
      case 'rift_pulse': {
        // only a real hit gets a split at the end point; the first pulse of a beam is the strongest
        if (n <= 0) break;
        const b = this.apex.beams[this.apex.beams.length - 1];
        const ang = b ? Math.atan2(b.dy, b.dx) : 0,
          nx = -Math.sin(ang),
          ny = Math.cos(ang),
          first = !!b && b.age < 0.07;
        if (!first && rnd() < 0.5) break;
        this.apex.fx(KX.glow, ev.x, ev.y - 16, {
          depth: 11.3,
          life: 0.14,
          tint: ST.core,
          s0: 0.15,
          s1: first ? 0.6 : 0.35,
          a0: 0.9,
          a1: 0,
        });
        if (!reduced)
          for (const sg of [1, -1])
            this.apex.fx(KX.shard, ev.x, ev.y - 16, {
              depth: 11.3,
              life: 0.22,
              tint: ST.hot,
              rot: Math.atan2(ny * sg, nx * sg) + 0.3 * sg,
              ox: 0,
              s0: 0.6,
              s1: first ? 1.4 : 0.9,
              a0: 1,
              a1: 0,
            });
        break;
      }
      case 'rift_hop': {
        // source: a negative silhouette collapses along the direction; a thin incision toward the real destination (chain.dests[hop]); arrival: a split-ring folds inward
        const cast = s.cast,
          d = cast?.kind === 'rift' ? cast.chain?.dests[n] : undefined;
        if (!d) break;
        const sx = ev.x,
          sy = ev.y + offY,
          dx = d.x,
          dy = d.y + offY,
          L = Math.hypot(dx - sx, dy - sy),
          a = Math.atan2(dy - sy, dx - sx);
        this.apex.ghost(hero, 0.32, 0.55, sx, sy, true);
        this.apex.fx(KX.seam, sx, sy - 30 * k, {
          depth: 10.1,
          life: 0.3,
          blend: 'normal',
          tint: ST.shadow,
          rot: a,
          ox: 0,
          s0: L / 128,
          s1: L / 128,
          sy: 0.45,
          a0: 0.7,
          a1: 0,
        });
        this.apex.fx(KX.seam, sx, sy - 30 * k, {
          depth: 10.15,
          life: 0.18,
          tint: ST.hot,
          rot: a,
          ox: 0,
          s0: L / 128,
          s1: L / 128,
          sy: 0.14,
          a0: 0.9,
          a1: 0,
        });
        for (const sg of [1, -1])
          this.apex.fx(KX.crescent, dx, dy - 2, {
            depth: 3.8,
            life: 0.3,
            tint: ST.hot,
            rot: a + (sg > 0 ? 0 : Math.PI),
            s0: 0.55,
            s1: 0.22,
            sy: 0.5,
            a0: 0.9,
            a1: 0,
          });
        this.apex.fx(KX.glow, dx, dy - 34 * k, { depth: 11.2, life: 0.2, tint: ST.mid, s0: 0.4, s1: 0.9, a0: 0.7, a1: 0 });
        break;
      }
      case 'rift_end': {
        const b = this.apex.beams[this.apex.beams.length - 1];
        if (b?.chain && b.cast === s.cast?.id) this.apex.rim(s.player.x, c.y, 10, 46, 0.4, ST.core, 0.8);
        break;
      } // the chain is over: a crisp local cap
      case 'reversal_start': {
        // the read: a thin sense pulse traces the real reach (or a quiet fizzle when nothing is in reach)
        const R = reversalSense(s).r;
        if (n > 0) {
          this.apex.rim(ev.x, ev.y, R * 0.6, R, 0.45, ST.hot, 0.7, 3.75);
          this.apex.sense = 1;
          if (!reduced) this.apex.dimA = Math.max(this.apex.dimA, 0.14);
        } else this.apex.fx(KX.glow, ev.x, bodyY, { life: 0.3, tint: ST.deep, s0: 0.3, s1: 0.7, a0: 0.6, a1: 0 });
        break;
      }
      case 'reversal_hit': {
        // contact: an asymmetric cut on the real hit point, oriented by the approach and mirrored by the beat; two short ghosts at most
        const tx = ev.x,
          ty = ev.y - 22 * k,
          has = Number.isFinite(this.apex.prevX),
          sx = has ? this.apex.prevX : tx - 40,
          sy = has ? this.apex.prevY - 30 * k : ty,
          a = Math.atan2(ty - sy, tx - sx);
        this.cut(tx, ty, a, 110 + 10 * Math.min(4, n), n);
        this.apex.fx(KX.glow, tx, ty, { depth: 11.2, life: 0.14, tint: ST.core, s0: 0.15, s1: 0.5, a0: 0.9, a1: 0 });
        if (!reduced)
          for (let i = 0; i < 3; i++) {
            const ra = a + (hash(ev.id * 5 + i) - 0.5) * 1.4;
            this.apex.fx(KX.shard, tx, ty, { depth: 11.25, life: 0.24, tint: ST.hot, rot: ra, ox: 0, s0: 0.4, s1: 1.1, a0: 1, a1: 0 });
          }
        if (has) {
          this.apex.ghost(hero, 0.3, 0.4, this.apex.prevX, this.apex.prevY);
          const L = Math.hypot(tx - sx, ty - sy);
          this.apex.fx(KX.streak, sx, sy, {
            depth: 10.2,
            life: 0.16,
            tint: ST.mid,
            rot: a,
            ox: 0,
            s0: L / 64,
            s1: L / 64,
            sy: 0.6,
            a0: 0.7,
            a1: 0,
          });
        }
        if (!reduced) this.apex.hitstop = Math.max(this.apex.hitstop, 35);
        break;
      }
      case 'reversal_flash': {
        // the finishing flash on the true finish radius: three converging cuts, a lens closing then a clean ring
        const R = STRIKES.finishRadius * s.mods.sphereRadius,
          fx = ev.x,
          fy = ev.y - 22 * k,
          base = hash(ev.id) * 6.28;
        for (let i = 0; i < 3; i++)
          this.cut(fx + Math.cos(base + i * 2.2) * 10, fy + Math.sin(base + i * 2.2) * 10, base + i * 2.2 + Math.PI, 120, i, 0.3);
        this.apex.fx(KX.lens, fx, fy, { depth: 11.3, life: 0.2, tint: ST.core, s0: 0.5, s1: 0.1, a0: 0.3, a1: 1 });
        this.apex.rim(ev.x, ev.y, 8, R, 0.4, ST.core, 0.9, 3.8, 0.12);
        this.apex.fx(KX.fracture, ev.x, ev.y, {
          depth: 3.3,
          life: 1.0,
          blend: 'normal',
          tint: ST.shadow,
          s0: R / 128,
          s1: R / 128,
          a0: 0.5,
          a1: 0,
          rot: ev.id,
          delay: 0.12,
        });
        if (!reduced) this.apex.hitstop = Math.max(this.apex.hitstop, 70);
        break;
      }
      case 'reversal_end':
        this.apex.sense = 0;
        if (n > 0) this.apex.rim(ev.x, c.y, 50, 22, 0.35, ST.hot, 0.6);
        break; // the outline settles (empty casts already fizzled at the start)
      case 'evasion': {
        const ox = ev.x,
          oy = ev.y + offY,
          L = Math.hypot(c.x - ox, c.y - oy);
        this.apex.ghost(hero, 0.4, 0.45, ox, oy);
        this.apex.rim(ox, oy, 12, 40, 0.35, ST.mid, 0.7);
        if (L > 4)
          this.apex.fx(KX.streak, ox, oy - 30 * k, {
            depth: 10.2,
            life: 0.2,
            tint: ST.hot,
            rot: Math.atan2(c.y - oy, c.x - ox),
            ox: 0,
            s0: L / 64,
            s1: L / 64,
            sy: 0.8,
            a0: 0.8,
            a1: 0,
          });
        break;
      }
      case 'finisher3': {
        // the silent boss finisher: a staggered constellation of cuts, then one clean ring; no screen flash
        this.apex.hitstop = Math.max(this.apex.hitstop, reduced ? 0 : 150);
        const fy = ev.y + offY - 30 * k;
        for (let i = 0; i < (reduced ? 3 : 7); i++) {
          const a = hash(ev.id + i) * 6.28;
          this.apex.fx(KX.crescent, ev.x + Math.cos(a) * 30, fy + Math.sin(a) * 22, {
            depth: 11.4,
            life: 0.26,
            tint: ST.hot,
            rot: a + 1.4,
            s0: 0.6,
            s1: 1,
            sy: i % 2 ? 1 : -1,
            a0: 1,
            a1: 0,
            delay: 0.18 + i * 0.04,
          });
        }
        this.apex.rim(ev.x, ev.y + offY, 20, 230, 1.1, ST.core, 0.8, 3.8, 0.5);
        this.apex.fx(KX.lens, ev.x, fy, { depth: 11.5, life: 0.8, tint: ST.hot, s0: 0.2, s1: 2.2, a0: 0.8, a1: 0, delay: 0.5 });
        for (let i = 0; i < (reduced ? 6 : 14); i++) {
          const a = rnd() * 6.283;
          this.apex.fx(KX.spark, ev.x, fy, {
            depth: 11.6,
            life: 1.1,
            tint: ST.core,
            vx: Math.cos(a) * (40 + rnd() * 90),
            vy: Math.sin(a) * (30 + rnd() * 60) - 30,
            s0: 0.6,
            s1: 0.1,
            a0: 1,
            a1: 0,
            delay: 0.5 + rnd() * 0.1,
          });
        }
        this.apex.ghost(hero, 0.55, 0.5, ev.x + 26, fy + 40 * k);
        this.apex.dimA = Math.max(this.apex.dimA, reduced ? 0 : 0.25);
        break;
      }
      default:
        break;
    }
  }
}
