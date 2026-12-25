import { ang, pre, EDGE, HOT, GY, BODY } from './renPalette';
import { clamp01, easeOut } from '../../../core/Math';
import type { GameState } from '../../../sim/GameState';
import { REN } from '../../../content/heroKits';
import { REN_Q, REN_R, REN_V } from '../../../content/renCombat';
import { ASH_E, ASH_Q, ASH_R, ASH_V, BRAND } from '../../../content/renEclipse';
import { DEPTH, ELL, hash } from './stage';
import { renShapes as S } from './renShapes';
import type { RenVfx, TeCtx } from './renVfx';

/** Everything of Ren's that is drawn every frame: discs, chains, brands and charges. */
export class RenLive {
  constructor(private readonly vfx: RenVfx) {}

  // ------------------------------------------------------------------ continuous: telegraphs and in-flight bodies from the committed cast
  live(s: GameState, c: TeCtx, dt: number) {
    const st = this.vfx.st,
      a = s.hx.act,
      p = s.player,
      red = c.reduced;
    if (!a) return;
    const f = this.vfx.formOf(s, a),
      P = pre(f),
      E = EDGE[f],
      H = HOT[f],
      t = st.clock,
      bodyY = c.feetY - 34 - c.lift,
      hand = c.hand ?? { x: c.feetX + a.dirX * 16, y: bodyY };
    switch (a.act) {
      case 'crimson_break': {
        // the combination's real reach and arc while it runs
        const R = S.breakReach(p.qRadius, a.form),
          al = ang(a.dirX, a.dirY),
          u = clamp01(a.beats / S.breakBeats(a.form));
        st.arc(p.x, p.y + GY, R, al - S.breakArc, (S.breakArc * 2) / (Math.PI * 2), E, 0.25 + 0.35 * u, 1.6, false);
        break;
      }
      case 'meteor_rush': {
        if (a.hop >= a.hops.length) break;
        const h = a.hops[a.hop],
          tx = a.tx ?? h.x,
          ty = a.ty ?? h.y,
          conf = h.id !== 0;
        if (a.hopT <= REN.e.hopTime) {
          // the comet: head on Ren's body, a tapered wake from where this hop began
          const L = Math.hypot(p.x - a.sx, p.y - a.sy),
            ra = ang(tx - a.sx, ty - a.sy),
            k = clamp01(a.hopT / REN.e.hopTime);
          st.draw(`${P}comet`, hand.x, bodyY, {
            w: Math.max(48, Math.min(220, L + 40)) * (0.8 + (0.3 * a.hop) / Math.max(1, a.hops.length)),
            rot: ra,
            ox: 0.86,
            a: 0.95 - 0.3 * k,
            depth: DEPTH.under,
          });
          if (!red) st.draw('b_streak', hand.x, bodyY, { w: 46 + 30 * k, rot: ra, ox: 0.9, a: 0.8, depth: DEPTH.over });
        }
        // the next landing: a confirmed foe gets a sealed strike ring, a fallback rush only a dusty open ring (preview, not committed)
        const nr = S.rushBlast(conf, p.form, s.mods.beamWidth),
          pulse = 0.6 + 0.4 * Math.sin(t * 20);
        st.ring(h.x, h.y + GY, nr, conf ? E : 0xc8a890, conf ? 0.55 * pulse : 0.35, conf ? 2 : 1.2);
        if (conf) st.draw(`${P}ring`, h.x, h.y + GY, { w: nr * 2.1, ground: true, a: 0.35 * pulse, depth: DEPTH.ground });
        break;
      }
      case 'bloodstar': {
        const R = S.bloodstarR(s.mods.sphereRadius),
          fl0 = REN.r.windup,
          fl1 = fl0 + REN.r.flight,
          u = clamp01(a.t / fl1),
          pulse = 0.5 + 0.5 * Math.sin(t * 18);
        if (a.t < fl1) {
          // committed landing seal: pressure shading inside, crisp edge, a progression front that closes as the dive lands
          st.draw(`${P}crack`, a.tx, a.ty + GY, { w: R * 2.05, ground: true, a: 0.12 + 0.3 * u * u, depth: DEPTH.ground });
          st.draw(`${P}ring`, a.tx, a.ty + GY, { w: R * 2.1 * (1 - 0.06 * pulse), ground: true, a: 0.25 + 0.35 * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, R, E, 0.6 + 0.3 * u, 2.2);
          st.arc(a.tx, a.ty + GY, R, ang(a.dirX, a.dirY) - Math.PI, u, H, 0.85, 2.6);
        }
        if (a.t < fl0) {
          // the red core compresses round the real launch, tension rising to the leap
          const k = a.t / fl0;
          st.draw('b_impact', hand.x, bodyY + 4, { w: 22 + 30 * k, rot: t * 4, a: 0.55 + 0.4 * k, depth: DEPTH.over });
          if (!red) st.draw('b_ring', c.feetX, c.feetY, { w: 150 - 90 * k, ground: true, a: 0.25 + 0.5 * k, depth: DEPTH.ground });
        } else if (a.t < fl1) {
          // a narrow travel trail from the launch to Ren's dive
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('b_comet', hand.x, bodyY, {
            w: Math.max(60, Math.min(260, L + 50)),
            rot: ang(a.tx - a.sx, a.ty - a.sy) + 0.25,
            ox: 0.86,
            a: 0.9,
            depth: DEPTH.under,
          });
        }
        break;
      }
      case 'infernal_cyclone': {
        const rs = p.qRadius / REN.base.qRadius,
          pullR = REN_Q.pullR * rs,
          tickR = REN_Q.tickR * rs,
          spinEnd = REN_Q.windup + REN_Q.spin,
          u = clamp01(a.t / spinEnd),
          k = clamp01((a.t - REN_Q.windup * 0.4) / 0.2);
        if (a.released) break;
        // the suction bed (pull reach, textured, no damage) under the narrower true damage ring of the spin ticks
        for (let i = 0; i < (red ? 1 : 3); i++) {
          const ph = (t * 1.6 + i / 3) % 1;
          st.draw('f1_vortex', p.x, p.y + GY, {
            w: pullR * 2.1 * (1.08 - 0.5 * ph),
            ground: true,
            a: 0.55 * k * Math.sin(Math.PI * ph),
            flip: i % 2 === 1,
            depth: DEPTH.ground,
          });
        }
        st.ring(p.x, p.y + GY, pullR, 0xffb070, 0.22 * k, 1.2);
        st.ring(p.x, p.y + GY, tickR, E, (0.45 + 0.3 * u) * k, 2.2);
        st.draw('f1_crack', p.x, p.y + GY, { w: tickR * 2 * (1.1 - 0.15 * u), ground: true, a: 0.3 * k, depth: DEPTH.ground });
        st.draw('f1_vortex', c.feetX, bodyY + 6, {
          w: tickR * 1.15,
          h: tickR * 0.55,
          a: 0.55 * k * (red ? 0.6 : 1),
          flip: Math.floor(t * 12) % 2 === 1,
          depth: DEPTH.over,
        });
        if (!red && !c.crowded && dt > 0 && hash(Math.floor(t * 40)) < 0.6) {
          const an = hash(t * 13.7) * Math.PI * 2,
            r = pullR * (0.85 + 0.2 * hash(t * 7.1));
          st.fx('f1_debris', p.x + Math.cos(an) * r, p.y + GY - 8 + Math.sin(an) * r * ELL, {
            w: 18,
            w1: 8,
            life: 0.35,
            vx: (-Math.cos(an) * r) / 0.35,
            vy: (-Math.sin(an) * r * ELL) / 0.35,
            a: 0.9,
            depth: DEPTH.over,
          });
        }
        break;
      }
      case 'scarlet_rampage': {
        const mode = a.charge,
          bw = s.mods.beamWidth;
        if (a.hop === 0 && mode !== 2) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 8)
            st.draw('f1_comet', hand.x, bodyY, {
              w: Math.min(200, L + 40),
              rot: ang(a.dirX, a.dirY),
              ox: 0.86,
              a: 0.8,
              depth: DEPTH.under,
            });
        }
        if (a.hop === 0 && mode === 2) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 8)
            st.draw('f1_comet', hand.x, bodyY, {
              w: Math.min(140, L + 20),
              rot: ang(a.dirX, a.dirY),
              ox: 0.86,
              a: 0.5,
              depth: DEPTH.under,
            });
        }
        if (a.hop === 1) {
          // drive: Ren and the seized foe travel together toward the validated lane end
          const d = a.hops[1],
            L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('f1_comet', hand.x, bodyY, { w: Math.min(260, L + 70), rot: ang(a.dirX, a.dirY), ox: 0.9, a: 0.95, depth: DEPTH.under });
          if (!red)
            st.draw('f1_cone', hand.x + a.dirX * 20, bodyY, { w: 70, rot: ang(a.dirX, a.dirY), ox: 0.1, a: 0.6, depth: DEPTH.over });
          st.ring(d.x + a.dirX * 30, d.y + a.dirY * 30 + GY, S.rampageR('slam', bw), E, 0.4, 1.6); // the slam lands where the lane really ends
        }
        break;
      }
      case 'crimson_catastrophe': {
        const sr = s.mods.sphereRadius,
          fistR = REN_R.fistR * sr,
          finR = REN_R.finalR * sr,
          finAt = S.catFinalAt(),
          dir = a.dirX >= 0 ? 1 : -1;
        for (let k = a.beats; k < REN_R.hits; k++) {
          // each real fist point telegraphed on its own: its ring fills toward its own moment
          const pt = S.catPoint(a.tx, a.ty, k),
            at = S.catHitAt(k),
            u = clamp01(1 - (at - a.t) / 0.5),
            next = k === a.beats;
          st.draw('f1_crack', pt.x, pt.y + GY, { w: fistR * 2, ground: true, a: 0.1 + 0.25 * u, depth: DEPTH.ground });
          st.ring(pt.x, pt.y + GY, fistR, E, next ? 0.55 + 0.35 * u : 0.3, next ? 2.2 : 1.4);
          if (next) st.arc(pt.x, pt.y + GY, fistR, -Math.PI / 2, u, H, 0.85);
          if (next) {
            // the spectral fist gathers above its point and descends onto it at the real hit time
            const g = clamp01((a.t - (k === 0 ? 0 : S.catHitAt(k - 1))) / (at - (k === 0 ? 0 : S.catHitAt(k - 1)))),
              drop = (1 - easeOut(g)) * 150 + 20;
            st.draw('f1_fist', pt.x, pt.y + BODY - drop, {
              w: 70 + 30 * g,
              ox: 0.5,
              oy: 0.86,
              a: 0.35 + 0.6 * g,
              flip: (k % 2 === 1) === dir < 0,
              depth: DEPTH.over,
            });
          }
        }
        if (!a.released) {
          // the converging final: both fists from the sides onto the larger centre
          const u = clamp01(1 - (finAt - a.t) / (finAt - REN_R.windup)),
            w = 90 + 50 * u,
            off = REN_R.fistOffset * (1.8 - 1.5 * easeOut(u)),
            drop = (1 - easeOut(u)) * 120 + 30;
          st.draw('f1_crack', a.tx, a.ty + GY, { w: finR * 2, ground: true, a: 0.08 + 0.3 * u * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, finR, E, a.beats >= REN_R.hits ? 0.7 : 0.3, a.beats >= REN_R.hits ? 2.4 : 1.4);
          if (a.beats >= REN_R.hits) {
            st.arc(a.tx, a.ty + GY, finR, -Math.PI / 2, u, H, 0.9, 2.8);
            for (const sg of [-1, 1])
              st.draw('f1_fist', a.tx + sg * off, a.ty + BODY - drop, {
                w,
                ox: 0.5,
                oy: 0.86,
                a: 0.4 + 0.55 * u,
                flip: sg > 0,
                depth: DEPTH.over,
              });
          }
        }
        break;
      }
      case 'nova_fist': {
        if (!a.released) {
          // seed -> rotating bands -> held molten core -> contained furnace, inside the actual fist
          const tier = Math.min(3, a.tier ?? 0),
            u = clamp01(a.charge / REN_V.stages[2]),
            w = 18 + 34 * u + 6 * tier,
            pulse = tier >= 3 ? 1 + 0.06 * Math.sin(t * 30) : 1;
          if (tier >= 3)
            st.draw('f1_core', hand.x, hand.y, { w: w * 1.22 * pulse, a: 0.45, add: false, tint: 0x2a0604, depth: DEPTH.over - 0.02 });
          st.draw('f1_core', hand.x, hand.y, { w: w * pulse, rot: t * (2 + tier), a: 0.75 + 0.25 * u, depth: DEPTH.over });
          if (tier >= 1)
            st.draw('f1_vortex', hand.x, hand.y, {
              w: w * 2.1,
              h: w * 0.9,
              rot: 0.3,
              a: 0.35 + 0.12 * tier,
              flip: Math.floor(t * 10) % 2 === 1,
              depth: DEPTH.over + 0.01,
            });
          if (tier >= 2)
            st.draw('f1_ring', hand.x, hand.y, {
              w: w * 1.7,
              h: w * 1.7 * 0.5,
              a: 0.45,
              flip: Math.floor(t * 8) % 2 === 0,
              depth: DEPTH.over + 0.02,
            });
          if (tier >= 3 && !red && dt > 0 && hash(t * 31) < 0.5) {
            const an = hash(t * 9.3) * Math.PI * 2;
            st.fx('f1_debris', hand.x + Math.cos(an) * w * 1.6, hand.y + Math.sin(an) * w, {
              w: 14,
              w1: 4,
              life: 0.22,
              vx: -Math.cos(an) * w * 5,
              vy: -Math.sin(an) * w * 4,
              depth: DEPTH.over,
            });
          }
        } else if (a.hopT < REN_V.lunge) {
          // the lunge drives the mass forward with a tapered wake
          const L = Math.hypot(p.x - a.sx, p.y - a.sy),
            tier = a.tier ?? 0;
          st.draw('f1_comet', hand.x, bodyY, {
            w: Math.max(70, L + 40 + 20 * tier),
            rot: ang(a.dirX, a.dirY),
            ox: 0.88,
            a: 0.95,
            depth: DEPTH.under,
          });
          st.draw('f1_core', hand.x + a.dirX * 8, hand.y, { w: 28 + 10 * tier, a: 1, depth: DEPTH.over });
        }
        break;
      }
      case 'eclipse_maul':
        if (a.charge && a.beats < ASH_Q.strikes) st.ring(a.hops[0].x, a.hops[0].y + GY, 26, E, 0.35, 1.2);
        break;
      case 'ninefold_rupture': {
        const R = ASH_E.R * s.mods.beamWidth,
          u = clamp01(a.t / ASH_E.coil);
        if (a.hop === 0) {
          // nine articulated tail currents wind around the committed point from one common root ring, tightening with the coil
          st.draw('f2_crack', a.tx, a.ty + GY, { w: R * 2.05, ground: true, a: 0.1 + 0.3 * u * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, R, E, 0.55 + 0.35 * u, 2.2);
          st.arc(a.tx, a.ty + GY, R, -Math.PI / 2, u, H, 0.85);
          for (let i = 0; i < ASH_E.tails; i++) {
            const base = (i / ASH_E.tails) * Math.PI * 2,
              wind = u * (1.4 + 0.15 * (i % 3)),
              an = base + wind,
              r = R * (1.25 - 0.85 * easeOut(u)) * (0.9 + 0.1 * (i % 2)),
              x = a.tx + Math.cos(an) * r,
              y = a.ty + GY + Math.sin(an) * r * ELL;
            st.draw('f2_tail', x, y - 4, {
              w: (60 + 50 * u) * (0.8 + 0.08 * (i % 4)),
              h: (22 + 10 * u) * (i % 2 ? -1 : 1),
              rot: an + Math.PI * 0.62 + 0.25 * Math.sin(t * 7 + i),
              ox: 0.06,
              a: 0.25 + 0.65 * u,
              add: false,
              depth: DEPTH.under,
            });
          }
        } else if (a.hop === 1) {
          // the ragged pounce wake, from the real leap start to Ren
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 6)
            st.draw('f2_tail', a.sx, a.sy + BODY, {
              w: L + 30,
              h: 34,
              rot: ang(p.x - a.sx, p.y - a.sy),
              ox: 0.03,
              a: 0.75,
              add: false,
              depth: DEPTH.under,
            });
          st.ring(a.tx, a.ty + GY, R, E, 0.8, 2.4);
        }
        break;
      }
      case 'ashen_cataclysm': {
        if (a.beats > 0) break;
        const sr = s.mods.sphereRadius,
          hw = ASH_R.halfWidth * sr,
          RR = ASH_R.ruptureR * sr,
          u = clamp01(a.t / ASH_R.windup),
          e = u * u * (3 - 2 * u),
          al = ang(a.dirX, a.dirY);
        st.lane(a.sx, a.sy + GY, a.tx, a.ty + GY, hw, E, 0.35 + 0.45 * u, 2, 0.1 + 0.16 * u, 0x1a0a06);
        st.lane(a.sx, a.sy + GY, a.tx, a.ty + GY, hw * 0.35 * e, H, 0.25 * e, 1.2); // the committed lane at its true half-width and wall-clipped length
        for (let d = (t * 160) % 26; d < a.len; d += 26)
          for (const sg of [-1, 1])
            st.draw('f2_brand', a.sx + a.dirX * d - a.dirY * hw * sg, a.sy + GY + a.dirY * d + a.dirX * hw * sg * ELL * 1.6, {
              w: 10,
              a: (0.3 + 0.6 * u) * (1 - (d / a.len) * 0.5),
              depth: DEPTH.ground,
            });
        st.draw('f2_crack', a.tx, a.ty + GY, { w: RR * 2, ground: true, a: 0.08 + 0.25 * u, depth: DEPTH.ground });
        st.ring(a.tx, a.ty + GY, RR, E, 0.3 + 0.4 * u, 1.6);
        st.draw('f2_core', hand.x, hand.y, { w: 26 + 120 * e, a: 0.95, add: false, depth: DEPTH.over }); // the eclipse core crushed between the fists, black sun with a copper corona
        st.draw('f2_core', hand.x, hand.y, { w: (26 + 120 * e) * 1.08, a: 0.35 + 0.3 * u, depth: DEPTH.over + 0.01 });
        if (!red)
          st.draw('f2_fox', a.sx + a.dirX * 40, a.sy + BODY - 6, {
            w: 60 + 120 * e,
            rot: Math.cos(al) < 0 ? al + Math.PI : al,
            flip: Math.cos(al) < 0,
            a: 0.25 + 0.45 * e,
            add: false,
            depth: DEPTH.under,
          });
        break;
      }
      case 'eclipse_fang': {
        const tier = Math.min(3, a.tier ?? 0),
          al = ang(a.dirX, a.dirY);
        if (!a.released) {
          // claw gauntlet built from the hand: claws, then molten seams, then a wrapping crescent, then the open fox jaws
          const w = 44 + 20 * tier + 4 * Math.sin(t * 16),
            k = clamp01(a.charge / ASH_V.stages[2]);
          st.draw('f2_impact', hand.x, hand.y, { w: w * (0.7 + 0.3 * k), rot: al + Math.PI, a: 0.35 + 0.35 * k, depth: DEPTH.over - 0.02 }); // the copper heat gathering in the hand
          st.draw('f2_claw', hand.x, hand.y, { w, rot: al, a: 0.95, add: false, depth: DEPTH.over });
          st.draw('f2_claw', hand.x, hand.y, { w: w * 1.05, rot: al, a: 0.4 + 0.15 * tier, depth: DEPTH.over + 0.01 });
          st.ring(c.feetX, c.feetY, 26 + 10 * tier, E, 0.25 + 0.15 * tier, 1.4); // the stance tightens with each real tier
          if (tier >= 2) st.draw('f2_arc', hand.x, hand.y, { w: w * 1.6, rot: al, a: 0.55, add: false, depth: DEPTH.over - 0.01 });
          if (tier >= 3) {
            const open = 6 + 3 * Math.sin(t * 12);
            st.draw('f2_jawU', hand.x + a.dirX * 14, hand.y - open, {
              w: w * 1.3,
              a: 0.85,
              flip: a.dirX < 0,
              add: false,
              depth: DEPTH.over + 0.02,
            });
            st.draw('f2_jawL', hand.x + a.dirX * 14, hand.y + open, {
              w: w * 1.2,
              a: 0.85,
              flip: a.dirX < 0,
              add: false,
              depth: DEPTH.over + 0.02,
            });
          }
        } else if (a.hopT < ASH_V.lunge) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('f2_tail', a.sx, a.sy + BODY, { w: L + 40, h: 30, rot: al, ox: 0.03, a: 0.7, add: false, depth: DEPTH.under });
          st.draw('f2_claw', hand.x, hand.y, {
            w: 60 + 16 * tier + Math.min(60, L * 0.3),
            h: 34 + 6 * tier,
            rot: al,
            a: 0.95,
            add: false,
            depth: DEPTH.over,
          });
        }
        break;
      }
      default:
        break;
    }
  }
  /** Ash Brands: three-stage singed embers on the foe that carries them (stacks, not damage), dimming as they expire */
  brands(s: GameState) {
    const list = s.hx.brands;
    if (!list?.length) return;
    const st = this.vfx.st;
    for (const b of list) {
      const e = s.enemies.find(x => x.id === b.id && x.hp > 0);
      if (!e) continue;
      const left = clamp01((b.t - s.time) / 1.2),
        by = e.y - e.radius - 26;
      for (let i = 0; i < b.n; i++) {
        const an = -Math.PI / 2 + (i - (b.n - 1) / 2) * 0.9,
          x = e.x + Math.sin(an + Math.PI / 2) * 9,
          y = by - Math.cos(an + Math.PI / 2) * 3;
        st.draw('f2_brand', x, y, { w: 14 + 3 * b.n, a: (0.7 + 0.3 * Math.sin(st.clock * 7 + i)) * left, depth: DEPTH.over - 0.05 });
      }
      if (b.n >= BRAND.cap) st.ring(e.x, e.y + GY, e.radius + 8, EDGE[2], 0.45 * left, 1.4);
    }
  }
}
