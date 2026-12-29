import { ang, pre, GY, BODY } from './renPalette';
import type { GameState } from '../../../sim/GameState';
import type { AbilityEvent } from '../../../sim/abilityEvents';
import { REN } from '../../../content/heroKits';
import { REN_AUTO, REN_OD, REN_Q, REN_R, REN_V } from '../../../content/renCombat';
import { ASH_AUTO, ASH_E, ASH_Q, ASH_R, BRAND } from '../../../content/renEclipse';
import { DEPTH, ELL, hash } from './stage';
import { renShapes as S } from './renShapes';
import type { RenVfx, TeCtx } from './renVfx';

/** What each of Ren's abilities looks like when it happens. */
export class RenEvents {
  constructor(private readonly vfx: RenVfx) {}

  // ------------------------------------------------------------------ events: release, contact and resolution beats
  onEvent(e: AbilityEvent, s: GameState, c: TeCtx) {
    const st = this.vfx.st,
      red = c.reduced,
      n = e.n ?? 0,
      p = s.player,
      a = s.hx.act,
      hits = (n >> 8) & 63,
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y;
    const bodyY = c.feetY - 34 - c.lift,
      hand = c.hand ?? { x: c.feetX, y: bodyY };
    switch (e.kind) {
      // ---- Feral Pressure: Hammer Chain
      case 'auto_hit':
      case 'auto_finisher': {
        const fin = e.kind === 'auto_finisher',
          step = s.hx.strike.step,
          al = ang(s.hx.strike.x, s.hx.strike.y),
          hx = e.x,
          hy = e.y + BODY;
        if (step === 0)
          st.fx('b_cone', hand.x, hand.y, { w: 50, w1: 74, life: 0.14, rot: al, ox: 0.08, a: 0.9 }); // lead hand: a compact impact funnel
        else if (!fin)
          st.fx('b_arc', (hand.x + hx) / 2, (hand.y + hy) / 2, {
            w: 70,
            w1: 84,
            life: 0.15,
            rot: al + (step % 2 ? 0.55 : -0.55),
            flipX: true,
            a: 0.95,
          }); // crossing arc of compressed air
        if (hits > 0)
          st.fx('b_impact', hx, hy, { w: fin ? 64 : 34, w1: fin ? 96 : 50, life: fin ? 0.24 : 0.14, rot: al, a: 1 }); // the hit point flashes, not Ren's centre
        else st.fx('b_streak', hand.x, hand.y, { w: 40, w1: 56, life: 0.12, rot: al, ox: 0.9, a: 0.6 });
        if (fin && hits > 0) {
          // only the real finisher: the asymmetric pressure break and a crown of grit
          st.fx('b_arc', hx - Math.cos(al) * 14, hy, { w: 96, w1: 120, life: 0.2, rot: al + 0.3, flipX: true, a: 0.9 });
          st.fx('b_ring', e.x, e.y + GY, { w: 50, w1: 130, life: 0.3, ground: true, a: 0.8 });
          if (!red) {
            st.fx('b_debris', hx, hy - 4, { w: 60, w1: 90, life: 0.4, vy: -40, ay: 160, a: 0.95 });
            st.fx('b_dust', e.x, e.y + GY, { w: 70, w1: 120, life: 0.45, ground: true, sy: 0.7, add: false, a: 0.6 });
          }
          st.shake(0.0016, red);
        }
        break;
      }
      // ---- Crimson Break: the real beats build momentum, the last is the pressure front at the true reach
      case 'hero_q_beat': {
        const i = n >> 8,
          last = (n & 128) !== 0,
          hit = (n & 127) > 0,
          al = a ? ang(a.dirX, a.dirY) : ang(p.aimX, p.aimY),
          side = i % 2 ? 1 : -1,
          R = S.breakReach(p.qRadius, a?.form ?? 0);
        st.fx('b_streak', hand.x + Math.cos(al) * 8, hand.y + side * 4, {
          w: 44 + 7 * i,
          w1: 64 + 9 * i,
          life: 0.12,
          rot: al + side * 0.12,
          ox: 0.15,
          a: 0.95,
        });
        if (!last)
          st.fx('b_arc', e.x, e.y + BODY + side * 6, {
            w: 52 + 5 * i,
            w1: 66 + 6 * i,
            life: 0.13,
            rot: al + side * 0.7,
            flipX: true,
            a: 0.75,
          });
        if (hit && !last)
          st.fx('b_impact', e.x + Math.cos(al) * 8, e.y + BODY, { w: 26 + 3 * i, w1: 40 + 4 * i, life: 0.12, rot: al + i * 1.3, a: 0.95 });
        if (last) {
          st.fx('b_impact', hand.x + Math.cos(al) * 18, hand.y, { w: 40, w1: 70, life: 0.2, rot: al, a: 1 }); // the compressed fist glow
          st.fx('b_cone', p.x, p.y + BODY, { w: R * 0.6, w1: R * 1.05, life: 0.26, rot: al, ox: 0.04, a: 0.85 }); // the pressure front out to the real reach
          if (hit) {
            st.fx('b_ring', e.x, e.y + GY, { w: 40, w1: 110, life: 0.3, ground: true, a: 0.75 });
            this.vfx.director.request('heavy', red);
            st.shake(0.002, red);
          }
          if (!red && hit) st.fx('b_debris', e.x, e.y + BODY, { w: 50, w1: 80, life: 0.35, vy: -30, ay: 140, a: 0.9 });
        }
        break;
      }
      // ---- Meteor Rush: a sharp localized collision per real hop; a fallback rush only scuffs the ground
      case 'rush_start':
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 50, w1: 100, life: 0.35, ground: true, add: false, a: 0.5 });
        break;
      case 'rush_hop': {
        // each real hop launches toward its own landing: a crimson comet body and a ground scuff at take-off
        const h = a?.act === 'meteor_rush' ? a.hops[Math.min(a.hop, a.hops.length - 1)] : null,
          al = h ? ang(h.x - p.x, h.y - p.y) : a ? ang(a.dirX, a.dirY) : 0,
          L = h ? Math.hypot(h.x - p.x, h.y - p.y) : 60;
        st.fx('b_comet', hand.x, hand.y, {
          w: Math.max(70, Math.min(200, L + 50)),
          w1: Math.max(90, Math.min(230, L + 80)),
          life: 0.2,
          rot: al,
          ox: 0.15,
          vx: Math.cos(al) * L * 3,
          vy: Math.sin(al) * L * 3,
          a: 0.95,
          depth: DEPTH.under,
        });
        st.fx('b_streak', hand.x, hand.y, { w: 50, w1: 80, life: 0.12, rot: al, ox: 0.9, a: 0.85 });
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 30, w1: 70, life: 0.3, ground: true, add: false, a: 0.45 });
        break;
      }
      case 'rush_strike': {
        const h = a?.act === 'meteor_rush' ? a.hops[Math.min(a.hop, a.hops.length - 1)] : null,
          conf = !!h?.id,
          r = S.rushBlast(conf, p.form, s.mods.beamWidth),
          al = a ? ang(a.dirX, a.dirY) : 0;
        if (conf) {
          st.fx('b_impact', e.x, e.y + BODY, { w: r * 0.9, w1: r * 1.5, life: 0.2, rot: al, a: 1 });
          st.fx('b_cone', e.x - Math.cos(al) * r * 0.3, e.y + BODY, { w: r * 0.9, w1: r * 1.4, life: 0.2, rot: al, ox: 0.05, a: 0.85 }); // the collision punches through the foe along the rush
          st.fx('b_ring', e.x, e.y + GY, { w: r * 0.8, w1: r * 2.05, life: 0.28, ground: true, a: 0.85 });
          if (!red)
            for (let k = 0; k < 3; k++)
              st.fx('b_debris', e.x, e.y + BODY, {
                w: 26,
                w1: 12,
                life: 0.4,
                vx: Math.cos(al + (k - 1) * 0.8) * 120,
                vy: -60 - 40 * k,
                ay: 300,
                rot: k,
                a: 0.9,
              });
          if (hits > 0) st.shake(0.0024, red);
        } else {
          st.fx('b_dust', e.x, e.y + GY, { w: r * 1.2, w1: r * 2.2, life: 0.4, ground: true, add: false, a: 0.65 });
          st.fx('b_ring', e.x, e.y + GY, { w: r * 1.2, w1: r * 2.05, life: 0.3, ground: true, a: 0.4 });
        }
        break;
      }
      // ---- Bloodstar Impact
      case 'bloodstar_leap':
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 70, w1: 140, life: 0.4, ground: true, add: false, a: 0.55 });
        st.fx('b_ring', p.x, p.y + GY, { w: 40, w1: 120, life: 0.25, ground: true, a: 0.6 });
        break;
      case 'bloodstar_slam': {
        const R = S.bloodstarR(s.mods.sphereRadius);
        st.fx('b_crack', e.x, e.y + GY, { w: R * 2.0, w1: R * 2.08, life: 1.5, ground: true, add: false, a: 0.28, fadeIn: 0.02 }); // irregular fiery cracks reaching the real radius
        st.fx('b_crack', e.x, e.y + GY, { w: R * 2.0, w1: R * 2.08, life: 0.6, ground: true, a: 0.7, fadeIn: 0.02 });
        st.fx('b_impact', e.x, e.y + BODY - 6, { w: R * 0.45, w1: R * 0.9, life: 0.3, a: 1 }); // dense red-black centre, Ren stays readable above it
        st.fx('b_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.08, life: 0.42, ground: true, a: 0.95 }); // segmented shock front out to the radius
        if (!red) {
          for (let k = 0; k < (c.crowded ? 3 : 6); k++) {
            const an = (k / 6) * Math.PI * 2 + 0.4;
            st.fx('b_debris', e.x + Math.cos(an) * R * 0.3, e.y + BODY, {
              w: 34,
              w1: 16,
              life: 0.6,
              vx: Math.cos(an) * 160,
              vy: -120 - 60 * hash(k),
              ay: 380,
              rot: an,
              a: 0.95,
            });
          }
          st.fx('b_dust', e.x, e.y + GY, { w: R, w1: R * 2.3, life: 0.8, ground: true, add: false, a: 0.55 });
        }
        this.vfx.director.request('finisher', red);
        st.shake(0.0058, red);
        break;
      }
      case 'bloodstar_ring':
      case 'bloodstar_rebound': {
        // the separate later fronts, each at its own clock and its own real radius
        const r =
            S.ringRadius(s.hx.rings, e.x, e.y, e.kind === 'bloodstar_rebound' ? 'rebound' : 'ring') ??
            S.bloodstarR(s.mods.sphereRadius) * REN.r.ring,
          inner = e.kind === 'bloodstar_ring' ? r / REN.r.ring : r * 0.5;
        st.fx('b_ring', e.x, e.y + GY, { w: inner * 2, w1: r * 2.05, life: 0.38, ground: true, a: 0.9 });
        st.fx(`${pre(p.form)}ring`, e.x, e.y + GY, { w: inner * 2.1, w1: r * 2.1, life: 0.45, ground: true, a: 0.45 });
        if (hits > 0 && e.kind === 'bloodstar_rebound') {
          this.vfx.director.request('heavy', red);
          st.shake(0.0045, red);
        }
        break;
      }

      // ---- Crimson Fury
      case 'ren_auto': {
        const step = n & 3,
          fin = (n & 32) !== 0,
          al = ang(tx - e.x, ty - e.y),
          hx = tx,
          hy = ty + BODY,
          od = (n & REN_OD.bit) !== 0;
        if (step === 0)
          st.fx('f1_cone', hand.x, hand.y, { w: 50, w1: 78, life: 0.14, rot: al, ox: 0.08, a: 0.95 }); // jab: a pressure cone off the fist
        else if (step === 1)
          st.fx('f1_arc', c.feetX + Math.cos(al) * 20, c.feetY - 14 - c.lift, {
            w: 60,
            w1: 96,
            life: 0.17,
            rot: al + 0.35,
            flipX: true,
            vx: Math.cos(al) * 160,
            vy: Math.sin(al) * 80,
            a: 0.95,
          }); // kick: a crescent travelling with the foot
        else if (step === 2)
          st.fx('f1_arc', (hand.x + hx) / 2, (hand.y + hy) / 2, { w: 80, w1: 104, life: 0.18, rot: al - 1.1, flipX: true, a: 0.95 }); // hook: a curved flame drag
        else {
          st.fx('f1_plume', hx, ty + GY, { w: 40, w1: 64, life: 0.32, oy: 0.95, a: 0.95 });
          st.fx('f1_ring', p.x, p.y + GY, { w: 60, w1: REN_AUTO.finisherSweep * 2.05, life: 0.28, ground: true, a: 0.6 });
        } // uppercut: a rising plume and the real small sweep
        if (hits > 0) st.fx('f1_impact', hx, hy, { w: fin ? 56 : 32, w1: fin ? 92 : 48, life: fin ? 0.24 : 0.14, rot: al, a: 1 });
        if (fin && hits > 0) {
          if (!red) st.fx('f1_debris', hx, hy, { w: 50, w1: 80, life: 0.4, vy: -50, ay: 150 });
          st.shake(0.0014, red);
        }
        if (od && hits > 0 && !red) st.fx('f1_impact', hx, hy - 6, { w: 30, w1: 70, life: 0.2, rot: al + 2, a: 0.5 }); // Overdrive: a fox-flame echo only at the real strike
        break;
      }
      // ---- Infernal Cyclone
      case 'ren_q_start':
        st.fx('f1_crack', p.x, p.y + GY, { w: 60, w1: 120, life: 0.3, ground: true, add: false, a: 0.6 });
        break;
      case 'ren_q_tick': {
        const k = n & 3,
          tickR = REN_Q.tickR * (p.qRadius / REN.base.qRadius);
        st.fx('f1_arc', e.x, e.y + BODY - 4, {
          w: tickR * 1.7,
          w1: tickR * 2.0,
          life: 0.18,
          rot: k * (Math.PI / 2) + 0.4,
          sy: 0.55,
          a: 0.85,
        }); // a revolving band per real tick
        st.fx('f1_ring', e.x, e.y + GY, { w: tickR * 1.6, w1: tickR * 2.04, life: 0.16, ground: true, a: 0.5 });
        break;
      }
      case 'ren_q_release': {
        const R = REN_Q.releaseR * (p.qRadius / REN.base.qRadius);
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.4, ground: true, a: 1 }); // breaks outward along the true outer radius
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 0.9, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 0.9 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY - 10, { w: R * 0.5, w1: R * 1.0, life: 0.28, a: 0.9 });
        if (!red)
          for (let k = 0; k < (c.crowded ? 4 : 8); k++) {
            const an = (k / 8) * Math.PI * 2;
            st.fx('f1_debris', e.x, e.y + BODY, {
              w: 22,
              w1: 10,
              life: 0.45,
              vx: Math.cos(an) * R * 1.6,
              vy: Math.sin(an) * R * 0.9 - 30,
              a: 0.9,
            });
          }
        st.shake(0.003, red);
        break;
      }
      // ---- Scarlet Rampage: three branches, never a fake grab
      case 'ren_e_start':
        if (!red) st.fx('f1_crack', p.x, p.y + GY, { w: 40, w1: 90, life: 0.3, ground: true, add: false, a: 0.5 });
        break;
      case 'ren_e_grab': {
        // the claws close round the real seized foe
        const al = a ? ang(a.dirX, a.dirY) : 0;
        for (const sg of [-1, 1])
          st.fx('f1_arc', e.x - Math.cos(al) * 6, e.y + BODY + sg * 10, {
            w: 54,
            w1: 40,
            life: 0.16,
            rot: al + sg * 1.9,
            flipX: sg > 0,
            a: 0.95,
          });
        if (n & 1) st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.14, rot: al, a: 0.9 });
        break;
      }
      case 'ren_e_slam': {
        const R = S.rampageR('slam', s.mods.beamWidth);
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.0, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.0 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, a: 1 });
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.34, ground: true, a: 0.9 });
        if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: 70, w1: 110, life: 0.5, vy: -60, ay: 200, a: 0.9 });
        st.shake(0.0034, red);
        break;
      }
      case 'ren_e_hit': {
        const mode = n & 3,
          R = S.rampageR(mode === 1 ? 'shoulder' : 'miss', s.mods.beamWidth),
          al = a ? ang(a.dirX, a.dirY) : 0;
        if (mode === 1) {
          // boss / shield / part: a shoulder-mounted compression cap and a short splintering contact
          st.fx('f1_cone', e.x - Math.cos(al) * 30, e.y + BODY, { w: 44, w1: 70, life: 0.16, rot: al, ox: 0.1, a: 0.95 });
          st.fx('f1_impact', e.x - Math.cos(al) * 10, e.y + BODY, { w: 34, w1: 60, life: 0.16, rot: al, a: hits > 0 ? 1 : 0.6 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.26, ground: true, a: 0.6 });
        } else {
          // nothing to seize: a short wake and the real fallback impact, no victim drawn
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.26, ground: true, a: 0.55 });
          if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: 40, w1: 60, life: 0.35, vy: -30, ay: 150, a: 0.7 });
          if (hits > 0) st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.14, rot: al, a: 0.8 });
        }
        st.shake(0.0022, red);
        break;
      }
      // ---- Crimson Catastrophe
      case 'ren_r_mark':
        st.fx('f1_ring', e.x, e.y + GY, { w: 40, w1: REN_R.finalR * s.mods.sphereRadius * 2, life: 0.35, ground: true, a: 0.5 });
        break;
      case 'ren_r_hit': {
        const fin = ((n >> 5) & 1) === 1,
          R = (fin ? REN_R.finalR : REN_R.fistR) * s.mods.sphereRadius,
          side = (n >> 4) & 1;
        if (fin)
          for (const sg of [-1, 1])
            st.fx('f1_fist', e.x + sg * 22, e.y + BODY - 10, { w: 130, w1: 150, life: 0.22, oy: 0.86, flipX: sg > 0, a: 0.95 });
        else st.fx('f1_fist', e.x, e.y + BODY - 10, { w: 100, w1: 112, life: 0.18, oy: 0.86, flipX: side === 1, a: 0.95 });
        st.fx('f1_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.0,
          life: fin ? 1.3 : 0.8,
          ground: true,
          add: false,
          a: 0.28,
          fadeIn: 0.02,
        });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: (fin ? 1.3 : 0.8) * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * (fin ? 1.1 : 0.9), life: fin ? 0.3 : 0.22, a: 1 });
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: fin ? 0.45 : 0.3, ground: true, a: 0.9 });
        if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.9, life: 0.5, vy: -70, ay: 220, a: 0.85 });
        if (fin) this.vfx.director.request('finisher', red);
        st.shake(fin ? 0.005 : 0.002, red);
        break;
      }
      // ---- Crimson Nova Fist
      case 'ren_v_tier':
        st.fx('f1_ring', hand.x, hand.y, { w: 30, w1: 60 + 20 * (n & 3), life: 0.24, sy: 0.55, a: 0.8 });
        break;
      case 'ren_v_release':
        st.fx('f1_cone', hand.x, hand.y, { w: 50, w1: 100, life: 0.18, rot: ang(tx - e.x, ty - e.y), ox: 0.06, a: 0.95 });
        break;
      case 'ren_v_hit': {
        // the inward beat before the tier's own pulses
        const tier = n & 3;
        st.fx('f1_ring', e.x, e.y + GY, { w: 120 + 30 * tier, w1: 30, life: 0.12, ground: true, a: 0.95 });
        st.fx('f1_core', e.x, e.y + BODY, { w: 50 + 12 * tier, w1: 20, life: 0.12, a: 1 });
        this.vfx.director.request(tier >= 3 ? 'finisher' : 'heavy', red);
        break;
      }
      case 'ren_v_pulse': {
        const i = n & 31,
          tier = (n >> 5) & 7,
          R = S.novaPulseR(tier, i);
        if (tier <= 1) {
          // compact: one contained burst
          st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, a: 1 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.3, ground: true, a: 0.9 });
        } else if (tier === 2) {
          // the burst then two spiral pulses at their real clocks and radii
          if (i === 0) st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.55, w1: R * 1.0, life: 0.26, a: 1 });
          else st.fx('f1_vortex', e.x, e.y + GY, { w: R * 1.2, w1: R * 2.05, life: 0.3, ground: true, flipX: i === 2, a: 0.85 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.3, ground: true, a: 0.85 });
        } else if (i === 0) {
          // furnace eruption: core, plume, molten fissures to the eruption radius
          st.fx('f1_plume', e.x, e.y + GY, { w: R * 0.35, w1: R * 0.6, life: 0.45, oy: 0.95, a: 1 });
          st.fx('f1_impact', e.x, e.y + BODY - 8, { w: R * 0.6, w1: R * 1.2, life: 0.32, a: 1 });
          st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.95, w1: R * 2.02, life: 1.4, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
          st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.95, w1: R * 2.02, life: 1.4 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.36, ground: true, a: 1 });
          if (!red)
            for (let k = 0; k < (c.crowded ? 4 : 8); k++) {
              const an = (k / 8) * Math.PI * 2 + 0.2;
              st.fx('f1_debris', e.x, e.y + BODY, {
                w: 26,
                w1: 10,
                life: 0.7,
                vx: Math.cos(an) * 170,
                vy: -150 - 60 * hash(k + 3),
                ay: 360,
                a: 1,
              });
            }
          st.shake(0.0045, red);
        } else {
          // the later ring only strikes its band: drawn as a band between its true inner and outer edges
          const inner = REN_V.eruptR * 0.8;
          st.fx('f1_ring', e.x, e.y + GY, { w: inner * 2, w1: R * 2.05, life: 0.42, ground: true, a: 1 });
          st.fx('f1_vortex', e.x, e.y + GY, { w: inner * 2.1, w1: R * 2.1, life: 0.42, ground: true, a: 0.5 });
          st.shake(0.0028, red);
        }
        break;
      }
      case 'ren_v_block':
        st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 46, life: 0.16, a: 0.55 });
        break; // restrained: no eruption on a blocked hit
      case 'ren_v_miss':
        st.fx('f1_debris', e.x, e.y + BODY, { w: 36, w1: 20, life: 0.3, vy: -30, a: 0.6 });
        break;
      case 'ren_v_cancel':
        st.fx('f1_core', hand.x, hand.y, { w: 30, w1: 6, life: 0.2, a: 0.7 });
        break;

      // ---- Cinderfang Chain
      case 'ash_auto': {
        const beat = n & 3,
          fin = (n & 32) !== 0,
          al = ang(tx - e.x, ty - e.y),
          hx = tx,
          hy = ty + BODY;
        if (hits <= 0) {
          st.fx('f2_arc', hand.x, hand.y, { w: 40, w1: 56, life: 0.12, rot: al, flipX: true, add: false, a: 0.4 });
          break;
        }
        if (beat === 0)
          st.fx('f2_arc', hx, hy, { w: 76, w1: 96, life: 0.17, rot: al + 0.5, flipX: true, add: false, a: 0.95 }); // feral hook
        else if (beat === 1)
          st.fx('f2_arc', hx, ty + GY - 10, { w: 90, w1: 112, life: 0.17, rot: al - 0.2, sy: 0.55, flipX: true, add: false, a: 0.95 }); // low kick sweeping the ground
        else if (beat === 2)
          for (const sg of [-1, 1])
            st.fx('f2_claw', hx, hy, { w: 70, w1: 88, life: 0.18, rot: al + sg * 0.6, sy: sg, add: false, a: 0.95 }); // crossing claw
        else {
          st.fx('f2_arc', hx, hy - 10, {
            w: 90,
            w1: 120,
            life: 0.22,
            rot: -Math.PI / 2 + (Math.cos(al) < 0 ? -0.3 : 0.3),
            flipX: true,
            add: false,
            a: 0.95,
          });
          st.fx('f2_ring', p.x, p.y + GY, { w: 60, w1: ASH_AUTO.finisherSweep * 2.05, life: 0.3, ground: true, a: 0.6 });
        } // crushing uppercut
        st.fx('f2_impact', hx, hy, { w: fin ? 56 : 30, w1: fin ? 92 : 46, life: fin ? 0.24 : 0.14, rot: al, a: 1 });
        if (fin) {
          this.vfx.director.request('heavy', red);
          st.shake(0.0026, red);
        }
        break;
      }
      case 'ash_brand':
        st.fx('f2_brand', e.x, e.y - 30, { w: 12, w1: 26, life: 0.24, a: 0.95 });
        break;
      case 'ash_eruption': {
        // real brand consumption: compact copper fissures and ejected cinders, at the splash radius
        const stacks = n & 15;
        st.fx('f2_crack', e.x, e.y + GY, {
          w: BRAND.splashR * 1.4,
          w1: BRAND.splashR * 2.0,
          life: 0.8,
          ground: true,
          a: 0.95,
          fadeIn: 0.02,
        });
        st.fx('f2_impact', e.x, e.y + BODY, { w: 30 + 10 * stacks, w1: 50 + 14 * stacks, life: 0.22, a: 1 });
        if (!red) st.fx('f2_debris', e.x, e.y + BODY, { w: 40 + 10 * stacks, w1: 70, life: 0.5, vy: -70, ay: 160, a: 0.9 });
        break;
      }
      // ---- Eclipse Maul
      case 'ash_q_start':
        if (n & 1)
          st.fx('f2_tail', p.x, p.y + BODY, { w: 70, w1: 130, life: 0.24, rot: ang(tx - p.x, ty - p.y), ox: 0.04, add: false, a: 0.6 });
        break;
      case 'ash_q_hit': {
        const k = n & 15,
          last = (n & 16) !== 0,
          charged = (n & 32) !== 0,
          al = ang(tx, ty); // (tx, ty) is the unit aim vector for this event
        if (!charged) {
          st.fx('f2_tail', p.x, p.y + BODY, { w: 60, w1: 110, life: 0.22, rot: al, ox: 0.04, add: false, a: 0.5 });
          break;
        } // nothing ahead: only the real short lunge
        if (!last) {
          // a compressed smoky claw wake per real step
          st.fx('f2_claw', e.x, e.y + BODY, {
            w: 64,
            w1: 84,
            life: 0.14,
            rot: al + (k % 2 ? 0.45 : -0.45),
            sy: k % 2 ? -1 : 1,
            add: false,
            a: hits > 0 ? 0.95 : 0.4,
          });
          if (hits > 0) st.fx('f2_impact', e.x, e.y + BODY, { w: 26, w1: 40, life: 0.12, rot: al, a: 0.9 });
        } else {
          // the jaws converge on the true finisher area
          const R = ASH_Q.finalR * s.mods.beamWidth,
            fl = Math.cos(al) < 0;
          st.fx('f2_jawU', e.x - Math.cos(al) * 6, e.y + BODY - R * 0.35, {
            w: R * 1.0,
            w1: R * 0.9,
            life: 0.2,
            vy: R * 1.4,
            flipX: fl,
            add: false,
            a: 0.95,
          });
          st.fx('f2_jawL', e.x - Math.cos(al) * 6, e.y + BODY + R * 0.3, {
            w: R * 0.95,
            w1: R * 0.85,
            life: 0.2,
            vy: -R * 1.2,
            flipX: fl,
            add: false,
            a: 0.95,
          });
          st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, delay: 0.07, a: 1 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.32, delay: 0.07, ground: true, a: 0.9 });
          if (hits > 0) {
            this.vfx.director.request('heavy', red);
            st.shake(0.003, red);
          }
        }
        break;
      }
      // ---- Ninefold Rupture
      case 'ash_e_rupture': {
        const R = ASH_E.R * s.mods.beamWidth;
        for (let i = 0; i < ASH_E.tails; i++) {
          const an = (i / ASH_E.tails) * Math.PI * 2 + 0.6;
          st.fx('f2_tail', e.x + Math.cos(an) * R * 0.5, e.y + GY - 4 + Math.sin(an) * R * 0.5 * ELL, {
            w: 70,
            w1: 30,
            life: 0.14,
            rot: an + Math.PI,
            vx: -Math.cos(an) * R * 3,
            vy: -Math.sin(an) * R * ELL * 3,
            ox: 0.06,
            add: false,
            a: 0.9,
          });
        } // the tails compress into the crater
        st.fx('f2_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.02,
          life: 1.6,
          ground: true,
          add: false,
          a: 0.28,
          delay: 0.06,
          fadeIn: 0.02,
        });
        st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 0.7, ground: true, a: 0.8, delay: 0.06, fadeIn: 0.02 }); // the incandescent fissure lattice
        st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.4, w1: R * 0.85, life: 0.28, delay: 0.06, a: 1 });
        st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.4, delay: 0.06, ground: true, a: 0.9 });
        if (!red) st.fx('f2_debris', e.x, e.y + GY, { w: R * 0.8, w1: R * 1.6, life: 0.6, delay: 0.06, ground: true, add: false, a: 0.7 });
        if (hits > 0) {
          this.vfx.director.request('finisher', red);
          st.shake(0.0056, red);
        }
        break;
      }
      // ---- Ashen Cataclysm
      case 'ash_r_strike': {
        // the fox-shaped attack surges from the lane root to its true far end at the lane's half-width
        const sx = tx,
          sy = ty,
          al = ang(e.x - sx, e.y - sy),
          len = Math.hypot(e.x - sx, e.y - sy),
          hw = ASH_R.halfWidth * s.mods.sphereRadius,
          fl = Math.cos(al) < 0,
          life = 0.3;
        st.fx('f2_fox', sx, sy + BODY - 4, {
          w: hw * 3.4,
          w1: hw * 3.6,
          life,
          vx: (e.x - sx) / life,
          vy: (e.y - sy) / life,
          rot: fl ? al + Math.PI : al,
          flipX: fl,
          add: false,
          a: 0.95,
          fadeIn: 0.05,
        });
        st.fx('f2_fox', sx, sy + BODY - 4, {
          w: hw * 3.4,
          w1: hw * 3.6,
          life,
          vx: (e.x - sx) / life,
          vy: (e.y - sy) / life,
          rot: fl ? al + Math.PI : al,
          flipX: fl,
          a: 0.35,
          fadeIn: 0.05,
        });
        st.fx('f2_tail', sx, sy + BODY, {
          w: len,
          w1: len,
          sy: ((hw * 1.4) / Math.max(1, len)) * (this.vfx.st.width('f2_tail') / Math.max(1, this.vfx.st.height('f2_tail'))),
          life: 0.5,
          rot: al,
          ox: 0.02,
          add: false,
          a: 0.7,
        });
        if (hits > 0) {
          this.vfx.director.request('heavy', red);
          st.shake(0.0035, red);
        }
        break;
      }
      case 'ash_r_rupture': {
        // the closing rupture: the convergence collapses toward its centre with a hot copper edge, then dark residual ash
        const R = ASH_R.ruptureR * s.mods.sphereRadius;
        st.fx('f2_ring', e.x, e.y + GY, { w: R * 2.05, w1: R * 0.4, life: 0.2, ground: true, a: 1 });
        st.fx('f2_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.0,
          life: 1.8,
          ground: true,
          add: false,
          a: 0.28,
          delay: 0.16,
          fadeIn: 0.02,
        });
        st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.8 * 0.45, ground: true, a: 0.75, delay: 0.16, fadeIn: 0.02 });
        st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.45, w1: R * 0.95, life: 0.3, delay: 0.16, a: 1 });
        st.fx('f2_core', e.x, e.y + BODY - 10, { w: R * 0.5, w1: R * 0.1, life: 0.28, add: false, a: 0.95 });
        if (!red) st.fx('f2_debris', e.x, e.y + GY, { w: R * 0.9, w1: R * 1.7, life: 0.9, delay: 0.16, ground: true, add: false, a: 0.75 });
        this.vfx.director.request(hits > 0 ? 'finisher' : 'common', red);
        st.shake(hits > 0 ? 0.0066 : 0.001, red);
        break;
      }
      // ---- Eclipse Fang
      case 'ash_v_release':
        st.fx('f2_arc', hand.x, hand.y, { w: 50, w1: 90, life: 0.16, rot: ang(tx - e.x, ty - e.y), flipX: true, add: false, a: 0.9 });
        break;
      case 'ash_v_hit':
        st.fx('f2_arc', e.x, e.y + BODY, {
          w: 54 + 12 * (n & 3),
          w1: 70 + 14 * (n & 3),
          life: 0.14,
          rot: ang(tx, ty) + 0.35,
          flipX: true,
          add: false,
          a: 1,
        });
        st.shake(0.0018, red);
        break; // a short edge cut per real piercing hit
      case 'ash_v_pulse': {
        const i = n & 31,
          tier = (n >> 5) & 7,
          R = S.fangPulseR(tier, i),
          fl = (a?.dirX ?? 1) < 0;
        if (tier >= 3 && i < 2) {
          // the two jaw beats close on the real contact
          if (i === 0)
            st.fx('f2_jawU', e.x, e.y + BODY - R * 0.45, { w: R * 1.1, w1: R, life: 0.16, vy: R * 2, flipX: fl, add: false, a: 1 });
          else
            st.fx('f2_jawL', e.x, e.y + BODY + R * 0.4, {
              w: R * 1.05,
              w1: R * 0.95,
              life: 0.16,
              vy: -R * 1.8,
              flipX: fl,
              add: false,
              a: 1,
            });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.26, ground: true, a: 0.8 });
          this.vfx.director.request('heavy', red);
          st.shake(0.003, red);
        } else if (tier >= 3) {
          // the eruption of every mark inside
          st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 1.5, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
          st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 0.6, ground: true, a: 0.8, fadeIn: 0.02 });
          st.fx('f2_impact', e.x, e.y + BODY - 8, { w: R * 0.55, w1: R * 1.1, life: 0.32, a: 1 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.4, ground: true, a: 1 });
          if (!red) st.fx('f2_debris', e.x, e.y + BODY, { w: R * 0.6, w1: R * 1.1, life: 0.7, vy: -80, ay: 200, a: 0.9 });
          this.vfx.director.request('finisher', red);
          st.shake(0.005, red);
        } else {
          if (i === 0) st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.45, w1: R * 0.85, life: 0.24, a: 1 });
          else st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.6, w1: R * 2.0, life: 0.6, ground: true, a: 0.8, fadeIn: 0.02 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.3, ground: true, a: 0.85 });
          if (hits > 0 && i === 0) {
            this.vfx.director.request('heavy', red);
            st.shake(0.0032, red);
          }
        }
        break;
      }
      case 'ash_v_block':
        st.fx('f2_impact', e.x, e.y + BODY, { w: 28, w1: 42, life: 0.16, a: 0.5 });
        break;
      case 'ash_v_miss':
        st.fx('f2_debris', e.x, e.y + BODY, { w: 40, w1: 24, life: 0.3, vy: -30, add: false, a: 0.6 });
        break;
      case 'ash_v_cancel':
        st.fx('f2_claw', hand.x, hand.y, { w: 40, w1: 20, life: 0.18, add: false, a: 0.6 });
        break;
      default:
        break;
    }
  }
}
